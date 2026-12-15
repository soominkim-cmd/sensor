import { useMemo } from 'react';
import { renderFrames, type Frame, type Role } from '../../robotics/h04Model3D';

const CLASS: Record<Role, [string, string]> = {
  sil: ['m3-sil', 'm3-sil-b'],
  str: ['m3-str', 'm3-str-b'],
  mesh: ['m3-mesh', 'm3-mesh-b'],
  wire: ['m3-wire', 'm3-wire-b'],
  axis: ['m3-axis', 'm3-axis'],
  cable: ['m3-cable', 'm3-cable-b'],
  pad: ['m3-pad', 'm3-pad-b'],
};
const ORDER: Role[] = ['axis', 'wire', 'mesh', 'cable', 'str', 'pad', 'sil'];

/** Precomputes every frame of the procedural turntable once. */
export function useH04Frames(count: number) {
  return useMemo(() => renderFrames(count), [count]);
}

export function H04LineFrame({ frame, viewBox, label }: { frame: Frame; viewBox: string; label: string }) {
  return (
    <svg className="m3" viewBox={viewBox} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      {ORDER.map((r) => (
        <path key={`b${r}`} d={frame.back[r]} className={CLASS[r][1]} />
      ))}
      {ORDER.map((r) => (
        <path key={`f${r}`} d={frame.front[r]} className={CLASS[r][0]} />
      ))}
    </svg>
  );
}
