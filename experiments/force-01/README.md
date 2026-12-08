# FORCE / 01 — Anatomy of Pressure

An experimental exhibition page. A normalized pressure value (0–1) drives an articulated robotic hand drawn as a live SVG wireframe.

## Run
    npm install
    npm run dev      # development
    npm run build    # single self-contained dist/index.html

## Architecture
- `src/pressure/` — **pressure input system**. `PressureSystem.value` is the single source of truth. Channels: hold (mouse/touch/space), manual (slider), external (`setPressure`). Effective value = max of channels.
- `src/kinematics/` — **hand kinematics**. `handModel.ts` (dimensions, 20 joint definitions, pressure → target angle), `rig.ts` (scene graph, hierarchical forward kinematics: world = parent · mount · joint rotation), `geometry.ts` (local wireframe geometry per rigid body), `math.ts`.
- `src/animation/` — **animation system**. Per-joint damped springs (stiffer for actuator-driven closing, softer and underdamped for elastic return), parent→child inertial coupling, overload vibration; `engine.ts` runs the single requestAnimationFrame loop.
- `src/render/` — SVG renderer (React owns structure, loop writes geometry), orthographic camera.
- `src/ui/` — panels and waveform.

## Connecting a physical sensor
    import { setPressure } from './src/pressure/PressureSystem';
    setPressure(reading / maxReading);   // or window.FORCE.setPressure(v) from anywhere

Pressure states: Idle 0–10% · Engage 10–40% · Grip 40–80% · Overload 80–100%.
