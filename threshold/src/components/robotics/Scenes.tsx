import { useEffect, useState } from 'react';
import { Conveyor } from './H04';
import { AllegroHand as RobotMesh } from './AllegroHand';
import { Tomato } from '../graphics/Tomato';
import { GRIP_CENTRE, R, LAYOUT_MOUNT, type WorkLayout, type HandPose, type RegionId, type RobotPose } from '../../robotics/h04';
import type { P } from '../graphics/geom';

export function useWide() {
  const q = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/**
 * Grasp scene — work-line conveyor, specimen on the belt, and the H04 arm
 * entering from outside the right edge (desktop) or the top edge (mobile).
 * The base is never in frame.
 */
export function GraspScene({
  pose,
  tomato,
  contact,
  belt,
  title,
  layout,
}: {
  layout: WorkLayout;
  pose: RobotPose;
  tomato: { visible: boolean; centre: P; opacity: number };
  contact: RegionId[];
  belt: number;
  title: string;
}) {
  // desktop: arm from the right with more forearm; mobile: arm hangs from above — neither shows the base
  const vb = layout === 'side' ? '-60 110 820 600' : '-40 60 680 650';
  return (
    <svg className="scene tech" viewBox={vb} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet" data-specimen-x={Math.round(tomato.centre[0])}>
      <Conveyor offset={belt} />
      <RobotMesh
        pose={pose}
        contact={contact}
        mount={LAYOUT_MOUNT[layout]}
        showBase={false}
        hanging={layout === 'top'}
        between={
          tomato.visible && (
            <g opacity={tomato.opacity}>
              <Tomato cx={tomato.centre[0]} cy={tomato.centre[1]} r={R} />
            </g>
          )
        }
      />
    </svg>
  );
}

/** Compression scene — hand close-up; specimen sits between back and front fingers. */
export function CompressionScene({
  hand,
  contact,
  compress,
  crack,
  shatter,
  seed,
  forces,
  title,
  squash,
}: {
  squash?: number;
  hand: HandPose;
  contact: RegionId[];
  compress: number;
  crack: number;
  shatter: number;
  seed: number;
  forces: boolean;
  title: string;
}) {
  return (
    <svg className="scene tech" viewBox="-200 -60 440 440" role="img" aria-label={title}>
      <RobotMesh
        handOnly
        pose={{ wrist: [0, 0], handRot: 0, hand }}
        contact={contact}
        forces={forces}
        squash={squash ?? compress}
        between={<Tomato cx={GRIP_CENTRE[0]} cy={GRIP_CENTRE[1]} r={R} compress={compress} crack={crack} shatter={shatter} seed={seed} time={performance.now()} />}
      />
    </svg>
  );
}
