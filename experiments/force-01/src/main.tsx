import { createRoot } from 'react-dom/client';
import App from './App';
import { pressure, setPressure } from './pressure/PressureSystem';
import './styles.css';

/**
 * Public hardware hook. A physical sensor only needs this:
 *   window.FORCE.setPressure(v)   // v in [0, 1]
 */
declare global {
  interface Window {
    FORCE: { setPressure: (v: number) => void; readonly pressure: number; state: () => string };
  }
}
window.FORCE = {
  setPressure,
  get pressure() { return pressure.value; },
  state: () => pressure.state,
};

createRoot(document.getElementById('root')!).render(<App />);
