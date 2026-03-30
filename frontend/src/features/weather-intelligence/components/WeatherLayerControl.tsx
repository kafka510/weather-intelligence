/**
 * Map layer toggle buttons — Wind / Temperature / Cloud Cover.
 * Rendered inside the map header bar.
 */
import { Wind, Thermometer, Cloud } from 'lucide-react';
import type { WeatherLayer } from '../types';

interface Props {
  activeLayers: WeatherLayer[];
  onToggle:     (layer: WeatherLayer) => void;
}

const LAYERS: { key: WeatherLayer; label: string; icon: React.ReactNode; title: string }[] = [
  {
    key:   'wind',
    label: 'Wind',
    icon:  <Wind size={13} />,
    title: 'Animated wind particle field (speed in m/s)',
  },
  {
    key:   'temperature',
    label: 'Temperature',
    icon:  <Thermometer size={13} />,
    title: 'Surface temperature heatmap (°C)',
  },
  {
    key:   'cloud',
    label: 'Cloud Cover',
    icon:  <Cloud size={13} />,
    title: 'Cloud density overlay (%)',
  },
];

export function WeatherLayerControl({ activeLayers, onToggle }: Props) {
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {LAYERS.map(({ key, label, icon, title }) => {
        const active = activeLayers.includes(key);
        return (
          <button
            key={key}
            type="button"
            title={title}
            onClick={() => onToggle(key)}
            className={`layer-btn ${active ? `active-${key}` : ''}`}
            style={{ padding: '3px 7px', fontSize: 12.5, gap: 4 }}
          >
            {icon}
            {label}
          </button>
        );
      })}
    </div>
  );
}
