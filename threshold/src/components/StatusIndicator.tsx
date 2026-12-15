export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

const LABEL: Record<ConnectionState, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  connected: 'Connected',
  error: 'Connection error',
};

/**
 * Hardware connection status, always as text plus mark.
 * In Demo Mode it reads "Demo Mode" — never "Connected" — because no board is
 * involved. States differ by mark shape and text, never by hue.
 */
export function StatusIndicator({ state, mode }: { state: ConnectionState; mode?: 'live' | 'demo' }) {
  if (mode === 'demo') {
    return (
      <div className="status status--demo" role="status">
        <span className="status__dot" aria-hidden="true" />
        <span className="status__label">Demo Mode</span>
      </div>
    );
  }
  return (
    <div className={`status status--${state}`} role="status">
      <span className="status__dot" aria-hidden="true" />
      <span className="status__label">{LABEL[state]}</span>
      {mode === 'live' && <span className="status__mode status__mode--live">Live</span>}
    </div>
  );
}
