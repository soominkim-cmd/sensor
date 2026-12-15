/**
 * H04 360° viewer source.
 *
 * Today: `procedural` — a 24-frame line model generated from the H04 geometry.
 *
 * To use a rendered sequence: export N frames (12–36, evenly spaced, same camera,
 * same framing, rotating counter-clockwise seen from above, frame 0 = right side
 * view) into public/assets/h04-360/ as h04-360-00.webp … h04-360-23.webp, then set
 *
 *   source: { type: 'images', pattern: 'assets/h04-360/h04-360-{nn}.webp', count: 24, ratio: '4 / 3' }
 *
 * `{nn}` is replaced by the zero-padded frame index ({n} = unpadded).
 * Optional `markers` place the numbered structure points per frame (x, y in %).
 */
export type TurntableSource =
  | { type: 'procedural'; count: number }
  | {
      type: 'images';
      pattern: string;
      count: number;
      ratio: string;
      markers?: Record<string, { x: number; y: number }[]>;
    };

export const H04_TURNTABLE: { source: TurntableSource; startFrame: number } = {
  source: { type: 'procedural', count: 24 },
  startFrame: 3,
};

export const frameUrl = (pattern: string, i: number) =>
  pattern.replace('{nn}', String(i).padStart(2, '0')).replace('{n}', String(i));
