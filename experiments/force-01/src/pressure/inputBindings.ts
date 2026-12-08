import { pressure } from './PressureSystem';

/**
 * Binds the simulated inputs (spacebar and pointer press-and-hold) to the
 * pressure system. Returns an unbind function.
 */
export function bindKeyboard(): () => void {
  const isTyping = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range' || t.tagName === 'TEXTAREA' || t.isContentEditable);

  const down = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || isTyping(e.target)) return;
    e.preventDefault();
    if (!e.repeat) pressure.beginHold('space');
  };
  const up = (e: KeyboardEvent) => {
    if (e.code !== 'Space') return;
    e.preventDefault();
    pressure.endHold('space');
  };
  const blur = () => {
    pressure.endHold('space');
    pressure.endHold('pointer');
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
  };
}

/** Pointer press-and-hold on a surface (mouse, pen or touch). */
export function bindPointerSurface(el: HTMLElement): () => void {
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    el.setPointerCapture?.(e.pointerId);
    pressure.beginHold('pointer');
  };
  const up = (e: PointerEvent) => {
    try { el.releasePointerCapture?.(e.pointerId); } catch { /* already released */ }
    pressure.endHold('pointer');
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('lostpointercapture', up);
  };
}
