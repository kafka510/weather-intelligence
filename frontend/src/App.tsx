import { useState } from 'react';
import { WeatherIntelligencePage } from './features/weather-intelligence/WeatherIntelligencePage';

type Theme = 'light' | 'dark';

export default function App() {
  const [theme, setTheme] = useState<Theme>('light');

  const toggleTheme = () => {
    setTheme((t) => {
      const next = t === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  };

  return (
    <div data-theme={theme} style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <WeatherIntelligencePage theme={theme} onThemeToggle={toggleTheme} />
    </div>
  );
}
