import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle({ inHeader = false }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} mode`;

  useEffect(() => {
    const sync = (event) => {
      if (event.key === 'upskillr_theme' && ['light', 'dark'].includes(event.newValue)) {
        document.documentElement.dataset.theme = event.newValue;
        setTheme(event.newValue);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggle() {
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try { localStorage.setItem('upskillr_theme', next); } catch { /* Storage may be disabled. */ }
  }

  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <button type="button" aria-label={label} title={label} onClick={toggle}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
        inHeader ? 'text-header-text hover:bg-header-hover' : 'border border-ui-border bg-pg-surface text-ink hover:border-ui-border-strong'
      }`}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
