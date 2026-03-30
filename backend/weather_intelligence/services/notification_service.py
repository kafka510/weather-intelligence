"""
Notification service — sync version for Django.

Sends alerts via Email (smtplib), Slack (httpx), and WhatsApp (Twilio/httpx).
All methods are synchronous — called from the APScheduler background thread.

Configure in .env (see .env.example for all variables).
"""

from __future__ import annotations

import logging
import os
import smtplib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import httpx

from ..schemas import WeatherAlert

logger = logging.getLogger(__name__)

# ── Config from environment ───────────────────────────────────
EMAIL_ENABLED       = os.getenv("EMAIL_ENABLED", "false").lower() == "true"
EMAIL_FROM          = os.getenv("EMAIL_FROM", "")
EMAIL_TO            = [e.strip() for e in os.getenv("EMAIL_TO", "").split(",") if e.strip()]
EMAIL_SMTP_HOST     = os.getenv("EMAIL_SMTP_HOST", "smtp.gmail.com")
EMAIL_SMTP_PORT     = int(os.getenv("EMAIL_SMTP_PORT", "587"))
EMAIL_SMTP_USER     = os.getenv("EMAIL_SMTP_USER", "")
EMAIL_SMTP_PASSWORD = os.getenv("EMAIL_SMTP_PASS", "")

SLACK_ENABLED       = os.getenv("SLACK_ENABLED", "false").lower() == "true"
SLACK_WEBHOOK_URL   = os.getenv("SLACK_WEBHOOK_URL", "")

WHATSAPP_ENABLED    = os.getenv("WHATSAPP_ENABLED", "false").lower() == "true"
WA_ACCOUNT_SID      = os.getenv("WHATSAPP_ACCOUNT_SID", "")
WA_AUTH_TOKEN       = os.getenv("WHATSAPP_AUTH_TOKEN", "")
WA_FROM             = os.getenv("WHATSAPP_FROM", "")
WA_TO               = [n.strip() for n in os.getenv("WHATSAPP_TO", "").split(",") if n.strip()]

ALERT_COOLDOWN_MIN  = int(os.getenv("ALERT_COOLDOWN_MINUTES", "60"))

# ── Alert deduplication ────────────────────────────────────────
_sent_at: dict[str, datetime] = {}

_EMOJI      = {"critical": "🔴", "high": "🟠", "medium": "🟡", "low": "🟢"}
_TYPE_LABEL = {
    "high_temperature": "High Temperature",
    "high_wind":        "High Wind Speed",
    "cloud_impact":     "Cloud Impact",
    "low_irradiance":   "Low Irradiance",
    "typhoon":          "Typhoon / Hurricane",
    "windstorm":        "Severe Windstorm",
    "thunderstorm":     "Thunderstorm",
    "snowstorm":        "Heavy Snowstorm",
    "heavy_rain":       "Heavy Rainfall",
}


def _is_cooldown_active(alert_id: str) -> bool:
    last = _sent_at.get(alert_id)
    if not last:
        return False
    return (datetime.now(timezone.utc) - last).total_seconds() < ALERT_COOLDOWN_MIN * 60


def _mark_sent(alert_id: str) -> None:
    _sent_at[alert_id] = datetime.now(timezone.utc)


# ── Email ─────────────────────────────────────────────────────

def _build_email_html(alerts: list[WeatherAlert]) -> str:
    rows = ""
    for a in alerts:
        emoji = _EMOJI.get(a.severity, "⚪")
        rows += (
            f"<tr>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #eee'>{emoji} {a.severity.upper()}</td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #eee'><b>{a.site_name}</b></td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #eee'>{_TYPE_LABEL.get(a.type, a.type)}</td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #eee'>{a.value} {a.unit} &gt; {a.threshold}</td>"
            f"<td style='padding:8px 12px;border-bottom:1px solid #eee;font-size:12px;color:#666'>{a.message}</td>"
            f"</tr>"
        )
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return (
        f"<html><body style='font-family:Inter,Arial,sans-serif;font-size:14px'>"
        f"<div style='background:#0072ce;color:white;padding:16px 20px'>"
        f"<h2 style='margin:0'>⚡ Weather Intelligence Alert — {now_str}</h2>"
        f"<p style='margin:4px 0 0;font-size:12px'>{len(alerts)} active alert(s) — APAC solar</p>"
        f"</div>"
        f"<table style='width:100%;border-collapse:collapse;font-size:13px'>"
        f"<thead><tr style='background:#f4f6f9'>"
        f"<th style='padding:8px 12px'>Severity</th><th>Site</th><th>Type</th><th>Value</th><th>Detail</th>"
        f"</tr></thead><tbody>{rows}</tbody></table>"
        f"<p style='font-size:12px;color:#8596aa'>Peak Energy Weather Intelligence</p>"
        f"</body></html>"
    )


def _send_email(alerts: list[WeatherAlert]) -> None:
    if not EMAIL_ENABLED or not EMAIL_TO:
        return
    try:
        msg = MIMEMultipart("alternative")
        critical = any(a.severity == "critical" for a in alerts)
        msg["Subject"] = f"{'🔴 CRITICAL ' if critical else '⚠ '}Weather Alert — {len(alerts)} alert(s) | APAC Solar"
        msg["From"]    = EMAIL_FROM
        msg["To"]      = ", ".join(EMAIL_TO)
        plain = "\n".join(f"[{a.severity.upper()}] {a.site_name}: {a.message}" for a in alerts)
        msg.attach(MIMEText(plain, "plain"))
        msg.attach(MIMEText(_build_email_html(alerts), "html"))

        with smtplib.SMTP(EMAIL_SMTP_HOST, EMAIL_SMTP_PORT) as server:
            server.ehlo()
            server.starttls()
            server.login(EMAIL_SMTP_USER, EMAIL_SMTP_PASSWORD)
            server.sendmail(EMAIL_FROM, EMAIL_TO, msg.as_string())

        logger.info("[notify] Email sent → %s", EMAIL_TO)
    except Exception as exc:
        logger.error("[notify] Email failed: %s", exc)


# ── Slack ─────────────────────────────────────────────────────

def _send_slack(alerts: list[WeatherAlert]) -> None:
    if not SLACK_ENABLED or not SLACK_WEBHOOK_URL:
        return
    blocks: list[dict] = [
        {"type": "header", "text": {"type": "plain_text",
         "text": f"⚡ Weather Alert — {len(alerts)} alert(s)", "emoji": True}}
    ]
    for a in alerts:
        emoji = _EMOJI.get(a.severity, "⚪")
        blocks.append({
            "type": "section",
            "fields": [
                {"type": "mrkdwn", "text": f"*Site:* {a.site_name}"},
                {"type": "mrkdwn", "text": f"*Severity:* {emoji} {a.severity.upper()}"},
                {"type": "mrkdwn", "text": f"*Type:* {_TYPE_LABEL.get(a.type, a.type)}"},
                {"type": "mrkdwn", "text": f"*Value:* {a.value} {a.unit} > {a.threshold}"},
            ],
        })
        blocks.append({"type": "context", "elements": [{"type": "mrkdwn", "text": a.message}]})
        blocks.append({"type": "divider"})
    try:
        with httpx.Client(timeout=10) as client:
            resp = client.post(SLACK_WEBHOOK_URL, json={"blocks": blocks})
            resp.raise_for_status()
        logger.info("[notify] Slack message sent")
    except Exception as exc:
        logger.error("[notify] Slack failed: %s", exc)


# ── WhatsApp (Twilio) ─────────────────────────────────────────

def _send_whatsapp(alerts: list[WeatherAlert]) -> None:
    if not WHATSAPP_ENABLED or not WA_TO:
        return
    lines = [f"⚡ *Weather Alert — {len(alerts)} active*\n"]
    for a in alerts:
        emoji = _EMOJI.get(a.severity, "⚪")
        lines += [
            f"{emoji} *{a.site_name}* [{a.severity.upper()}]",
            f"  {_TYPE_LABEL.get(a.type, a.type)}: {a.value} {a.unit}",
            f"  {a.message}\n",
        ]
    body = "\n".join(lines)
    twilio_url = f"https://api.twilio.com/2010-04-01/Accounts/{WA_ACCOUNT_SID}/Messages.json"
    try:
        with httpx.Client(timeout=15) as client:
            for to_num in WA_TO:
                resp = client.post(
                    twilio_url,
                    data={"From": WA_FROM, "To": to_num, "Body": body},
                    auth=(WA_ACCOUNT_SID, WA_AUTH_TOKEN),
                )
                resp.raise_for_status()
                logger.info("[notify] WhatsApp sent → %s", to_num)
    except Exception as exc:
        logger.error("[notify] WhatsApp failed: %s", exc)


# ── Main dispatch ─────────────────────────────────────────────

def dispatch_alerts(alerts: list[WeatherAlert]) -> None:
    """
    Dispatch new alerts across all configured channels (sync).
    Deduplication: same alert suppressed for ALERT_COOLDOWN_MIN minutes.
    All three channels fire concurrently via ThreadPoolExecutor.
    """
    new_alerts = [a for a in alerts if not _is_cooldown_active(a.id)]
    if not new_alerts:
        logger.debug("[notify] All %d alerts in cooldown — skipping", len(alerts))
        return

    logger.info("[notify] Sending %d new alert(s)", len(new_alerts))
    for a in new_alerts:
        _mark_sent(a.id)

    # Fire all channels concurrently from a background thread (already in scheduler thread)
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [
            pool.submit(_send_email,    new_alerts),
            pool.submit(_send_slack,    new_alerts),
            pool.submit(_send_whatsapp, new_alerts),
        ]
        for f in futures:
            try:
                f.result()
            except Exception as exc:
                logger.error("[notify] Channel error: %s", exc)
