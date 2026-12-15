import type { LightState } from '../types/hardware';

const STATE_TEXT: Record<LightState, string> = {
  off: 'Off',
  turningOn: 'Turning On',
  on: 'On',
  turningOff: 'Turning Off',
  failed: 'Command Failed',
};

interface LightToggleProps {
  state: LightState;
  onToggle?: () => void;
  disabled?: boolean;
  /** Demo Mode: the light is virtual. */
  virtual?: boolean;
  note?: string;
  compact?: boolean;
}

/**
 * Station Light — controls the real OFFLOAD light.
 * The ring fills only on a confirmed "On" from the hardware, never on send.
 */
export function LightToggle({ state, onToggle, disabled, virtual, note, compact }: LightToggleProps) {
  const busy = state === 'turningOn' || state === 'turningOff';
  return (
    <div className={`lighttoggle${disabled ? ' is-disabled' : ''}${compact ? ' lighttoggle--compact' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={state === 'on'}
        aria-busy={busy}
        disabled={disabled || busy}
        className={`lighttoggle__switch is-${state}`}
        onClick={onToggle}
      >
        <span className="lighttoggle__ring" aria-hidden="true">
          <span className="lighttoggle__core" />
        </span>
        <span className="lighttoggle__text">
          <span className="lighttoggle__label">
            Station Light{virtual && <span className="lighttoggle__virtual"> Virtual</span>}
          </span>
          <span className="lighttoggle__state" aria-live="polite">
            {STATE_TEXT[state]}
          </span>
        </span>
      </button>
      {note && <p className="lighttoggle__note">{note}</p>}
    </div>
  );
}
