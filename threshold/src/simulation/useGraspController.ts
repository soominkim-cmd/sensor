import { useEffect, useRef, useState } from 'react';
import { useFrame, prefersReducedMotion } from './useFrame';
import { KEY_POSES, lerpPose, handToScene, GRIP_CENTRE, LINE, jointFlexion, type RobotPose, type RegionId, type WorkLayout } from '../robotics/h04';
import type { P } from '../components/graphics/geom';
import { SAMPLE_INTERVAL_MS } from '../config/hardwareConfig';
import { GRASP_TIMING } from '../config/simulationConfig';
import { hardware, hw, isLiveInput } from '../store/hardwareStore';
import { exp } from '../store/experimentStore';
import { relativeInput } from '../hardware/signalProcessing';
import { GRASP_CONTACT_FULL, GRASP_CONTACT_TIPS } from './contactModel';

/**
 * Grasp work cell — state machine.
 *
 *   IDLE → INCOMING → POSITIONING → APPROACHING → PRE_SHAPING → GRASPING
 *        → LIFTING → HOLDING → TRANSFERRING → COMPLETED → RETURNING → IDLE
 *
 * The specimen rides the belt in from outside the left edge and the belt stops
 * at the pickup zone. After a stable hold the hand carries it up and out of the
 * frame to the next station, then returns. Removing the real specimen before
 * the lift aborts the run: the hand releases and the belt carries the specimen
 * out. After a completed run, the real specimen must be removed once before a
 * new run can start (it is still on the OFFLOAD platform).
 */
export type GraspState =
  | 'IDLE'
  | 'INCOMING'
  | 'POSITIONING'
  | 'APPROACHING'
  | 'PRE_SHAPING'
  | 'GRASPING'
  | 'LIFTING'
  | 'HOLDING'
  | 'TRANSFERRING'
  | 'COMPLETED'
  | 'RETURNING'
  | 'RELEASING'
  | 'ERROR';

export const GRASP_STATUS_LABEL: Record<GraspState, string> = {
  IDLE: 'Awaiting Specimen',
  INCOMING: 'Incoming',
  POSITIONING: 'Positioning',
  APPROACHING: 'Approaching',
  PRE_SHAPING: 'Pre-shaping',
  GRASPING: 'Grasping',
  LIFTING: 'Lifting',
  HOLDING: 'Lifting',
  TRANSFERRING: 'Transferring',
  COMPLETED: 'Completed',
  RETURNING: 'Returning',
  RELEASING: 'Releasing',
  ERROR: 'Input Unavailable',
};

/** The specimen must read as absent this long (ms) during a run before it counts as removed. */
const REMOVAL_HOLD_MS = 1500;

export const GRASP_STEPS = ['Incoming', 'Positioning', 'Grasp', 'Lift', 'Transfer'];

/** Current step index for Incoming → Positioning → Grasp → Lift → Transfer (5 = all complete). */
export const progressIndex = (s: GraspState) =>
  ({
    IDLE: -1,
    ERROR: -1,
    RELEASING: -1,
    INCOMING: 0,
    POSITIONING: 1,
    APPROACHING: 1,
    PRE_SHAPING: 1,
    GRASPING: 2,
    LIFTING: 3,
    HOLDING: 3,
    TRANSFERRING: 4,
    COMPLETED: 5,
    RETURNING: 5,
  })[s];

const T = GRASP_TIMING;

/** Belt speeds (scene units per second). */
const BELT_IDLE = 14;
const BELT_CRUISE = 240;
const BELT_CARRY = 150;
const ACCEL_S = 0.5;
const DECEL_S = 1.0;

/** Trapezoidal belt move: accelerate, cruise, decelerate to a stop exactly at the pickup zone. */
function beltProfile(distance: number, v0: number) {
  const dA = ((v0 + BELT_CRUISE) / 2) * ACCEL_S;
  const dD = (BELT_CRUISE / 2) * DECEL_S;
  const cruise = Math.max(0, (distance - dA - dD) / BELT_CRUISE);
  const total = ACCEL_S + cruise + DECEL_S;
  const at = (t: number) => {
    if (t <= ACCEL_S) return v0 * t + ((BELT_CRUISE - v0) / (2 * ACCEL_S)) * t * t;
    if (t <= ACCEL_S + cruise) return dA + BELT_CRUISE * (t - ACCEL_S);
    const u = Math.min(DECEL_S, t - ACCEL_S - cruise);
    return dA + BELT_CRUISE * cruise + BELT_CRUISE * u - (BELT_CRUISE / (2 * DECEL_S)) * u * u;
  };
  const scale = distance / at(total);
  return { total, at: (t: number) => at(Math.min(t, total)) * scale };
}

interface Segment {
  from: RobotPose;
  to: RobotPose;
  start: number;
  dur: number;
  done: () => void;
}

export interface GraspView {
  state: GraspState;
  pose: RobotPose;
  tomato: { visible: boolean; centre: P; opacity: number };
  contact: RegionId[];
  experimentId: number | null;
  elapsed: number;
  belt: number;
  /** A completed run is waiting for the real specimen to be removed. */
  awaitingRemoval: boolean;
}

export function useGraspController(layout: WorkLayout = 'side'): GraspView {
  const L = useRef<WorkLayout>(layout);
  const st = useRef<GraspState>('IDLE');
  const pose = useRef<RobotPose>(KEY_POSES.idle(layout));
  /** Specimen set down off-frame at the next station (stays where the hand left it). */
  const parked = useRef<P | null>(null);
  const absentSince = useRef<number | null>(null);
  const seg = useRef<Segment | null>(null);
  const attached = useRef(false);
  const onBelt = useRef(false);
  const tomatoX = useRef(LINE.entryX);
  const tomatoOpacity = useRef(0);
  const belt = useRef(0);
  const beltSpeed = useRef(BELT_IDLE);
  const incoming = useRef<{ start: number; profile: ReturnType<typeof beltProfile>; done: () => void } | null>(null);
  const carrying = useRef(false);
  const contact = useRef<RegionId[]>([]);
  const expId = useRef<number | null>(null);
  const awaitingRemoval = useRef(false);
  const startedAt = useRef(0);
  const lastSample = useRef(0);
  const [view, setView] = useState<GraspView>(() => ({
    state: 'IDLE',
    pose: pose.current,
    tomato: { visible: false, centre: [LINE.entryX, LINE.work[1]], opacity: 0 },
    contact: [],
    experimentId: null,
    elapsed: 0,
    belt: 0,
    awaitingRemoval: false,
  }));

  const go = (to: RobotPose, dur: number, done: () => void) => {
    seg.current = { from: pose.current, to, start: performance.now(), dur, done };
  };
  const hold = (dur: number, done: () => void) => go(pose.current, dur, done);
  const event = (type: string) => {
    const s = hardware.get();
    if (expId.current !== null && s.raw !== null) exp.event(expId.current, type, relativeInput(s.raw, hw.calibration.emptyPlatformBaseline, hw.calibration), st.current);
  };
  const setState = (s: GraspState) => {
    st.current = s;
  };
  const finish = (result: 'Grasp Sequence Completed' | 'Interrupted') => {
    if (expId.current !== null) exp.end(expId.current, result);
    expId.current = null;
  };

  const returnHome = (then?: () => void) => {
    setState('RETURNING');
    contact.current = [];
    go(KEY_POSES.return(L.current), T.return1, () =>
      go(KEY_POSES.idle(L.current), T.return2, () => {
        seg.current = null;
        setState('IDLE');
        then?.();
      }),
    );
  };

  /** Specimen left on the belt is carried out of the frame. */
  const carryOut = () => {
    incoming.current = null;
    attached.current = false;
    onBelt.current = true;
    carrying.current = true;
  };

  const abort = () => {
    setState('RELEASING');
    event('Specimen Removed');
    const open = () => {
      attached.current = false;
      contact.current = [];
      go(KEY_POSES.release(), T.release, () => {
        carryOut();
        finish('Interrupted');
        returnHome();
      });
    };
    if (attached.current) go(KEY_POSES.enveloping(), T.lower, open); // set it back on the belt first
    else if (contact.current.length) open();
    else {
      carryOut();
      finish('Interrupted');
      returnHome();
    }
  };

  const beginRun = () => {
    const s = hardware.get();
    startedAt.current = performance.now();
    expId.current = exp.start('grasp', s.mode, hw.calibration.emptyPlatformBaseline);
    event('Detected');
    // 1. Incoming — the specimen enters from outside the left edge on the belt
    setState('INCOMING');
    carrying.current = false;
    attached.current = false;
    onBelt.current = true;
    parked.current = null;
    tomatoX.current = LINE.entryX;
    tomatoOpacity.current = 1;
    const profile = beltProfile(LINE.work[0] - LINE.entryX, prefersReducedMotion() ? 0 : beltSpeed.current);
    incoming.current = {
      start: performance.now(),
      profile,
      done: () => {
        incoming.current = null;
        tomatoX.current = LINE.work[0];
        event('Specimen at Pickup Zone');
        // 2. Positioning — the hand enters from the right and aligns above the pickup zone
        setState('POSITIONING');
        go(KEY_POSES.approach(L.current), T.positioning, () => {
          // 3. Approach
          setState('APPROACHING');
          go(KEY_POSES.hover(), T.approach, () => {
            // 4. Pre-shape
            setState('PRE_SHAPING');
            go(KEY_POSES.preGrasp(), T.preShape, () => {
              // 5. Grasp
              setState('GRASPING');
              go(KEY_POSES.contact(), T.contact, () => {
                contact.current = GRASP_CONTACT_TIPS;
                event('Contact');
                go(KEY_POSES.enveloping(), T.envelop, () => {
                  contact.current = GRASP_CONTACT_FULL;
                  attached.current = true;
                  onBelt.current = false;
                  // 6. Lift — off the belt, then a short hold to confirm a stable grasp
                  setState('LIFTING');
                  go(KEY_POSES.lift(), T.lift, () => {
                    setState('HOLDING');
                    hold(T.hold, () => {
                      event('Stable Grasp');
                      // 7. Transfer — up and out of the frame to the next station
                      setState('TRANSFERRING');
                      go(KEY_POSES.transferMid(L.current), T.transfer1, () =>
                        go(KEY_POSES.transferOut(L.current), T.transfer2, () => {
                          // the hand and specimen are now fully outside the frame:
                          // open the hand and leave the specimen at the next station
                          parked.current = handToScene(pose.current, GRIP_CENTRE);
                          attached.current = false;
                          contact.current = [];
                          event('Transferred');
                          go(KEY_POSES.stow(L.current), T.release, () => {
                            // 8. Completed
                            setState('COMPLETED');
                            finish('Grasp Sequence Completed');
                            awaitingRemoval.current = true;
                            hold(T.completed, () => returnHome()); // 9. Return
                          });
                        }),
                      );
                    });
                  });
                });
              });
            });
          });
        });
      },
    };
  };

  useEffect(
    () => () => {
      if (expId.current !== null) exp.end(expId.current, 'Interrupted');
    },
    [],
  );

  useFrame((now, dt) => {
    if (L.current !== layout) {
      L.current = layout;
      if (st.current === 'IDLE' && !seg.current) pose.current = KEY_POSES.idle(layout);
    }
    const hs = hardware.get();
    const valid = isLiveInput(hs);
    const present = valid && hs.present;
    const s = st.current;
    if (!present) awaitingRemoval.current = false;

    if (!valid) {
      if (expId.current !== null) {
        event('Connection Lost');
        finish('Interrupted');
      }
      if (s !== 'ERROR') {
        if (onBelt.current || attached.current) carryOut();
        if (!['IDLE', 'RETURNING'].includes(s)) returnHome();
        st.current = 'ERROR';
      }
    } else if (s === 'ERROR') {
      st.current = seg.current ? 'RETURNING' : 'IDLE';
    } else if (s === 'IDLE' && present && !awaitingRemoval.current && !carrying.current) {
      beginRun();
    } else if (!present && ['INCOMING', 'POSITIONING', 'APPROACHING', 'PRE_SHAPING', 'GRASPING'].includes(s)) {
      // a real sensor dips for a moment while the tomato settles: only a sustained absence is a removal
      if (absentSince.current === null) absentSince.current = now;
      else if (now - absentSince.current >= REMOVAL_HOLD_MS) {
        absentSince.current = null;
        abort();
      }
    }
    if (present) absentSince.current = null;
    // once lifted, the run continues to the next station even if the real specimen is removed

    // robot motion
    const g = seg.current;
    if (g) {
      const t = Math.min(1, (now - g.start) / g.dur);
      pose.current = lerpPose(g.from, g.to, t);
      if (t >= 1) {
        seg.current = null;
        g.done();
      }
    }

    // conveyor — the belt and a specimen resting on it always move together
    const reduce = prefersReducedMotion();
    if (incoming.current) {
      const inc = incoming.current;
      const t = (now - inc.start) / 1000;
      const x = LINE.entryX + inc.profile.at(t);
      belt.current += x - tomatoX.current;
      beltSpeed.current = dt > 0 ? (x - tomatoX.current) / dt : beltSpeed.current;
      tomatoX.current = x;
      if (t >= inc.profile.total) inc.done();
    } else if (carrying.current) {
      beltSpeed.current += (BELT_CARRY - beltSpeed.current) * Math.min(1, dt * 4);
      belt.current += beltSpeed.current * dt;
      tomatoX.current += beltSpeed.current * dt;
      if (tomatoX.current >= LINE.exitX) {
        carrying.current = false;
        onBelt.current = false;
      }
    } else {
      // stopped while a specimen waits at the pickup zone; slow idle travel otherwise
      const target = onBelt.current || reduce ? 0 : BELT_IDLE;
      beltSpeed.current += (target - beltSpeed.current) * Math.min(1, dt * 3);
      belt.current += beltSpeed.current * dt;
    }

    // no fading: a specimen only leaves the view by moving out of the frame
    const opacity = tomatoOpacity.current;
    // a specimen handed over to the next station is out of the frame: never drawn
    const visible = (onBelt.current || attached.current) && opacity > 0.01;
    const centre: P = attached.current ? handToScene(pose.current, GRIP_CENTRE) : parked.current ?? [tomatoX.current, LINE.work[1]];

    if (expId.current !== null && hs.raw !== null && now - lastSample.current >= SAMPLE_INTERVAL_MS) {
      lastSample.current = now;
      exp.sample(expId.current, {
        rawValue: Math.round(hs.raw * 10) / 10,
        normalizedValue: Math.round((hs.normalized ?? 0) * 10) / 10,
        baseline: hw.calibration.emptyPlatformBaseline,
        relativeInput: Math.round(relativeInput(hs.raw, hw.calibration.emptyPlatformBaseline, hw.calibration) * 10) / 10,
        simulatedJointAngles: jointFlexion(pose.current.hand),
        simulatedContactRegions: contact.current,
      });
    }

    setView({
      state: st.current,
      pose: pose.current,
      tomato: { visible, centre, opacity },
      contact: contact.current,
      experimentId: expId.current,
      elapsed: expId.current !== null ? now - startedAt.current : 0,
      belt: belt.current,
      awaitingRemoval: awaitingRemoval.current,
    });
  });

  return view;
}
