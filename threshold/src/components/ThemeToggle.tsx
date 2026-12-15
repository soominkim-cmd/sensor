import { themeStore, setTheme } from '../store/theme';

/** Dark Technical ↔ Deep Cobalt Blueprint. Both themes share every component; only tokens change. */
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const theme = themeStore.use((s) => s.theme);
  const next = theme === 'dark' ? 'blueprint' : 'dark';
  return (
    <button
      type="button"
      className={`themetoggle${compact ? ' themetoggle--compact' : ''}`}
      onClick={() => setTheme(next)}
      aria-label={`Theme: ${theme === 'dark' ? 'Dark Technical' : 'Deep Cobalt Blueprint'}. Switch to ${next === 'dark' ? 'Dark Technical' : 'Deep Cobalt Blueprint'}.`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 1.75 A6.25 6.25 0 0 1 8 14.25 Z" fill="currentColor" />
      </svg>
      {!compact && <span>{theme === 'dark' ? 'Dark' : 'Blueprint'}</span>}
    </button>
  );
}
