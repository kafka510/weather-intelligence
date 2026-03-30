# Weather Intelligence Workspace

A standalone **Solar Weather Monitoring & Forecasting System** for APAC sites.

Built with **React 19 + TypeScript + Vite** (frontend) and **FastAPI** (backend).

---

## Project Structure

```
weather-intelligence/
├── frontend/                    ← React + Vite app
│   ├── src/
│   │   ├── App.tsx              ← Root (theme toggle)
│   │   ├── index.css            ← Light/dark CSS variables
│   │   ├── styles/ui-theme.css  ← Enterprise component classes
│   │   ├── lib/utils.ts         ← cn() helper
│   │   └── features/weather-intelligence/
│   │       ├── WeatherIntelligencePage.tsx   ← Main page
│   │       ├── types.ts                      ← TypeScript interfaces
│   │       ├── api.ts                        ← API layer (mock / real)
│   │       ├── mockData.ts                   ← Deterministic APAC mock data
│   │       ├── hooks/
│   │       │   ├── useWeatherData.ts         ← Data fetching
│   │       │   └── useWeatherFilters.ts      ← Filter state + derived view
│   │       └── components/
│   │           ├── WeatherMap.tsx            ← Leaflet + canvas animation
│   │           ├── WeatherLayerControl.tsx   ← Wind/Temp/Cloud toggles
│   │           ├── WeatherFilters.tsx        ← Left panel
│   │           ├── WeatherKpiCards.tsx       ← 4 KPI cards
│   │           ├── WeatherAlertsPanel.tsx    ← Alert list
│   │           └── ForecastSummary.tsx       ← 24/48/72h forecast
│   ├── package.json
│   ├── vite.config.ts           ← Proxies /api → localhost:8000
│   └── tsconfig.json
└── backend/                     ← FastAPI app
    ├── app/
    │   ├── main.py              ← Entry point + CORS
    │   └── weather_intelligence/
    │       ├── routes.py        ← All API endpoints
    │       ├── schemas.py       ← Pydantic models
    │       ├── mock_data.py     ← APAC grid + site data
    │       └── services/
    │           ├── alert_engine.py      ← Threshold logic
    │           ├── loss_calculator.py   ← Temp + irradiance loss
    │           └── weather_service.py  ← Weather data access layer
    ├── requirements.txt
    └── .env.example
```

---

## Quick Start

### 1 — Frontend

```bash
cd frontend
npm install
npm run dev
```

Opens at **http://localhost:5174**

> The frontend runs in **mock mode** by default — no backend needed.
> Edit `src/features/weather-intelligence/api.ts` and set `USE_MOCK = false`
> to proxy to the real FastAPI backend.

---

### 2 — Backend (optional — only needed when USE_MOCK = false)

```bash
cd backend

# Create virtual environment
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux

pip install -r requirements.txt

# Copy env file
copy .env.example .env

# Start server
uvicorn app.main:app --reload --port 8000
```

API docs: **http://localhost:8000/docs**

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/weather/dashboard` | Full dashboard payload |
| GET | `/api/weather/current` | Current weather (all sites) |
| GET | `/api/weather/current?site_id=JP-001` | Single site weather |
| GET | `/api/weather/forecast` | 72h forecasts (top 6 sites) |
| GET | `/api/weather/forecast?site_id=JP-001&range=48` | Custom forecast |
| GET | `/api/weather/alerts` | Active alerts sorted by severity |
| GET | `/api/weather/kpis` | Portfolio KPI summary |
| GET | `/api/weather/layers` | Wind + temp + cloud grid |
| GET | `/health` | Health check |

---

## Example Alert Response

```json
{
  "id": "JP-003-TEMP",
  "type": "high_temperature",
  "severity": "high",
  "site_id": "JP-003",
  "site_name": "Kyushu Energy Farm",
  "message": "Panel temperature 47.2°C exceeds threshold of 45°C. Estimated efficiency loss: 1.1%.",
  "value": 47.2,
  "threshold": 45.0,
  "unit": "°C",
  "timestamp": "2026-03-22T08:15:00+00:00"
}
```

## Alert Thresholds

| Alert Type | Condition | Severity |
|-----------|-----------|----------|
| High Temperature | temp > 45°C | High |
| High Temperature | temp > 50°C | Critical |
| High Wind | wind > 15 m/s | High |
| High Wind | wind > 20 m/s | Critical |
| Cloud Impact | cloud > 80% | Medium |
| Cloud Impact | cloud > 92% | High |
| Low Irradiance | irr < 200 W/m² (and cloud < 80%) | Medium |

## Loss Calculation Model

**Temperature Loss:**
```
loss_mwh = capacity_mw × 0.005 × max(0, temperature - 25)
```

**Irradiance Loss:**
```
loss_mwh = capacity_mw × max(0, cloud_cover - 20) / 100 × 0.80
```

---

## Map Features

| Layer | Visual | Data |
|-------|--------|------|
| **Wind** | Animated particles (blue→orange by speed) | Bilinear-interpolated vector grid (3° res) |
| **Temperature** | Radial gradient heatmap (blue→red) | Gridded surface temps |
| **Cloud Cover** | Semi-transparent grey blobs | Gridded cloud % |
| **Site Markers** | Color-coded pins (green=OK, amber=warn, red=alert) | Per-site popup with all metrics |

---

## Switching to a Real Weather API

1. Set `WEATHER_PROVIDER=openweather` in `backend/.env`
2. Add `WEATHER_API_KEY=<your key>` to `backend/.env`
3. Implement `get_current_weather()` in `backend/app/weather_intelligence/services/weather_service.py`
   to call `https://api.openweathermap.org/data/2.5/weather`
4. Set `USE_MOCK = false` in `frontend/src/features/weather-intelligence/api.ts`

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI Framework | React 19 + TypeScript |
| Build Tool | Vite 6 |
| Map | Leaflet 1.9 + custom Canvas overlay |
| Styling | Tailwind CSS + CSS custom properties |
| Icons | Lucide React |
| Backend | FastAPI + Pydantic v2 |
| Server | Uvicorn |
