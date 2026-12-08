import { useEffect, useRef } from 'react';
import { engine } from '../animation/engine';
import { HISTORY_SECONDS, pressure } from '../pressure/PressureSystem';

/** Real-time pressure waveform (canvas, redrawn every frame). */
export function Waveform() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let W = 0, H = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue('--ink').trim() || '#ddd';
    const ink3 = css.getPropertyValue('--ink3').trim() || '#555';
    const sig = css.getPropertyValue('--signal').trim() || '#d55';

    const unsub = engine.subscribe(() => {
      if (!W) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const padL = 44, padR = 8, padT = 10, padB = 22;
      const w = W - padL - padR, h = H - padT - padB;
      const y = (v: number) => padT + h * (1 - v);
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.lineWidth = 1;

      // band thresholds
      for (const t of [0, 0.1, 0.4, 0.8, 1]) {
        ctx.strokeStyle = ink3;
        ctx.globalAlpha = t === 0 || t === 1 ? 0.6 : 0.45;
        ctx.setLineDash(t === 0 || t === 1 ? [] : [2, 4]);
        ctx.beginPath(); ctx.moveTo(padL, Math.round(y(t)) + 0.5); ctx.lineTo(padL + w, Math.round(y(t)) + 0.5); ctx.stroke();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = ink3;
        ctx.fillText(t.toFixed(1), 6, y(t) + 3);
      }
      ctx.setLineDash([]);
      // overload zone
      ctx.globalAlpha = 0.07; ctx.fillStyle = sig;
      ctx.fillRect(padL, y(1), w, y(0.8) - y(1));
      // time ticks
      ctx.globalAlpha = 0.8; ctx.fillStyle = ink3;
      for (let s = 0; s <= HISTORY_SECONDS; s += 2) {
        const x = padL + w * (1 - s / HISTORY_SECONDS);
        ctx.fillRect(Math.round(x), padT + h, 1, 4);
        ctx.fillText(s === 0 ? 'now' : `−${s}s`, x - (s === 0 ? 18 : 10), H - 6);
      }

      const draw = (buf: Float32Array, color: string, alpha: number, dash: number[], lw: number) => {
        const n = buf.length;
        ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.setLineDash(dash); ctx.lineWidth = lw;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const v = buf[(pressure.historyHead + i) % n];
          const x = padL + (w * i) / (n - 1);
          if (i) ctx.lineTo(x, y(v)); else ctx.moveTo(x, y(v));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      draw(pressure.response, ink, 0.45, [3, 3], 1);
      draw(pressure.history, ink, 1, [], 1.25);

      // live cursor
      const v = pressure.value;
      ctx.globalAlpha = 1; ctx.fillStyle = v >= 0.8 ? sig : ink;
      ctx.beginPath(); ctx.arc(padL + w, y(v), 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    });
    return () => { unsub(); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="wave" aria-label="Pressure waveform over the last 12 seconds" />;
}
