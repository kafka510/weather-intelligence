/**
 * Collapsible filter panel — fits in 128 px.
 * Each section (Date / Country / Portfolio / Site) is an accordion.
 * Click the section header to expand / collapse.
 */
import { useState } from 'react';
import { ChevronRight, RotateCcw } from 'lucide-react';
import type { FilterOptions, WeatherFilterState } from '../types';

interface Props {
  options:     FilterOptions | null;
  filters:     WeatherFilterState;
  onCountry:   (v: string[]) => void;
  onPortfolio: (v: string[]) => void;
  onSite:      (v: string[]) => void;
  onDateRange: (start: string, end: string) => void;
  onReset:     () => void;
}

// ── Accordion section ─────────────────────────────────────────
function Section({
  label,
  badge,
  open,
  onToggle,
  children,
}: {
  label:    string;
  badge?:   number;
  open:     boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ borderBottom: '1px solid var(--border-color)' }}>
      <button
        onClick={onToggle}
        style={{
          width:          '100%',
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
          padding:        '5px 0',
          background:     'none',
          border:         'none',
          cursor:         'pointer',
          color:          'var(--text-secondary)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <ChevronRight
            size={10}
            style={{
              transition: 'transform 0.18s',
              transform:  open ? 'rotate(90deg)' : 'rotate(0deg)',
              flexShrink: 0,
              color:      'var(--text-tertiary)',
            }}
          />
          <span style={{ fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {label}
          </span>
        </span>
        {badge != null && badge > 0 && (
          <span
            style={{
              fontSize:     11,
              fontWeight:   700,
              background:   'var(--accent-primary)',
              color:        '#fff',
              borderRadius: 10,
              padding:      '0 5px',
              lineHeight:   '14px',
            }}
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div style={{ paddingBottom: 6, paddingLeft: 2 }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ── Check list ────────────────────────────────────────────────
function CheckList({
  items,
  selected,
  onToggle,
}: {
  items:    { key: string; label: string }[];
  selected: string[];
  onToggle: (key: string) => void;
}) {
  if (!items.length) return <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)', margin: 0 }}>None available</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {items.map(({ key, label }) => (
        <label
          key={key}
          title={label}
          style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
        >
          <input
            type="checkbox"
            checked={selected.includes(key)}
            onChange={() => onToggle(key)}
            style={{ width: 11, height: 11, accentColor: 'var(--accent-primary)', flexShrink: 0 }}
          />
          <span
            style={{
              fontSize:     12.5,
              color:        selected.includes(key) ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight:   selected.includes(key) ? 600 : 400,
              whiteSpace:   'nowrap',
              overflow:     'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export function WeatherFilters({
  options, filters,
  onCountry, onPortfolio, onSite, onDateRange, onReset,
}: Props) {
  // Which sections are open
  const [open, setOpen] = useState({ date: false, country: true, portfolio: false, site: false });
  const toggle = (k: keyof typeof open) => setOpen((s) => ({ ...s, [k]: !s[k] }));

  const hasActive = filters.countries.length > 0 || filters.portfolios.length > 0 || filters.sites.length > 0;

  const availablePortfolios = options
    ? [...new Set(
        options.sites
          .filter((s) => !filters.countries.length || filters.countries.includes(s.country))
          .map((s) => s.portfolio),
      )].sort()
    : [];

  const availableSites = options
    ? options.sites
        .filter((s) => !filters.countries.length  || filters.countries.includes(s.country))
        .filter((s) => !filters.portfolios.length || filters.portfolios.includes(s.portfolio))
    : [];

  const toggleItem = (current: string[], key: string) =>
    current.includes(key) ? current.filter((x) => x !== key) : [...current, key];

  return (
    <div
      style={{
        background:    'var(--bg-secondary)',
        border:        '1px solid var(--border-color)',
        borderRadius:  8,
        padding:       '6px 8px',
        display:       'flex',
        flexDirection: 'column',
        gap:           0,
        maxHeight:     'calc(100vh - 60px)',
        overflowY:     'auto',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Filters</span>
        {hasActive && (
          <button
            onClick={onReset}
            title="Reset all filters"
            style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-primary)', fontSize: 11, padding: 0 }}
          >
            <RotateCcw size={9} /> Reset
          </button>
        )}
      </div>

      {/* ── Date Range ── */}
      <Section label="Date" open={open.date} onToggle={() => toggle('date')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {(['start', 'end'] as const).map((which) => (
            <div key={which}>
              <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 2 }}>
                {which === 'start' ? 'From' : 'To'}
              </div>
              <input
                type="date"
                value={which === 'start' ? filters.dateRange.start : filters.dateRange.end}
                onChange={(e) =>
                  which === 'start'
                    ? onDateRange(e.target.value, filters.dateRange.end)
                    : onDateRange(filters.dateRange.start, e.target.value)
                }
                style={{
                  width:        '100%',
                  fontSize:     11,
                  padding:      '2px 3px',
                  background:   'var(--bg-tertiary)',
                  border:       '1px solid var(--border-color)',
                  borderRadius: 3,
                  color:        'var(--text-primary)',
                  boxSizing:    'border-box',
                }}
              />
            </div>
          ))}
        </div>
      </Section>

      {/* ── Country ── */}
      <Section
        label="Country"
        badge={filters.countries.length}
        open={open.country}
        onToggle={() => toggle('country')}
      >
        {options ? (
          <CheckList
            items={options.countries.map((c) => ({ key: c, label: c }))}
            selected={filters.countries}
            onToggle={(k) => onCountry(toggleItem(filters.countries, k))}
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 11, borderRadius: 3 }} />
            ))}
          </div>
        )}
      </Section>

      {/* ── Portfolio ── */}
      <Section
        label="Portfolio"
        badge={filters.portfolios.length}
        open={open.portfolio}
        onToggle={() => toggle('portfolio')}
      >
        <CheckList
          items={availablePortfolios.map((p) => ({ key: p, label: p }))}
          selected={filters.portfolios}
          onToggle={(k) => onPortfolio(toggleItem(filters.portfolios, k))}
        />
      </Section>

      {/* ── Site ── */}
      <Section
        label={`Asset${availableSites.length ? ` (${availableSites.length})` : ''}`}
        badge={filters.sites.length}
        open={open.site}
        onToggle={() => toggle('site')}
      >
        <CheckList
          items={availableSites.map((s) => ({ key: s.site_id, label: s.site_id }))}
          selected={filters.sites}
          onToggle={(k) => onSite(toggleItem(filters.sites, k))}
        />
      </Section>
    </div>
  );
}
