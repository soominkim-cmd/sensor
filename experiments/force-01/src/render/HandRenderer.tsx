/**
 * HAND RENDERER — React owns the SVG structure (one <g> per rigid body,
 * one <path> per line layer); the animation loop writes geometry into those
 * elements directly each frame, so React never re-renders at 60 fps.
 */
import { useEffect, useRef } from 'react';
import { engine } from '../animation/engine';
import { ACTUATORS, ACT_BODY, LAYERS, Layer, Poly, ROD_REST_END } from '../kinematics/geometry';
import { FINGERS, JOINTS, THUMB, jointIndex } from '../kinematics/handModel';
import { Mat, apply, smoothstep, toDeg } from '../kinematics/math';
import { pressure } from '../pressure/PressureSystem';
import { Camera, VIEW } from './camera';

const ANNOTATED = ['W', 'T.cmc', 'T.ip', 'I.mcp', 'I.pip', 'M.dip', 'R.pip', 'L.mcp', 'L.dip'];
const NAMES: Record<string, string> = { W: 'Wrist', T: 'Thumb', I: 'Index', M: 'Middle', R: 'Ring', L: 'Little' };
const JOINT_CODES: Record<string, string> = { wrist: 'RC', abd: 'ABD', opp: 'OPP', cmc: 'CMC', mcp: 'MCP', pip: 'PIP', dip: 'DIP', ip: 'IP' };

const f1 = (v: number, d = 1) => { const t = Math.abs(v).toFixed(d); return (v < 0 && +t !== 0 ? '−' : '') + t; };

export function HandRenderer() {
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRefs = useRef(new Map<string, SVGPathElement>());
  const groupRefs = useRef(new Map<string, SVGGElement>());
  const misc = useRef(new Map<string, SVGElement>());
  const reg = (key: string) => (el: SVGElement | null) => { if (el) misc.current.set(key, el); };

  useEffect(() => {
    const svg = svgRef.current!;
    const cam = new Camera();
    const rig = engine.rig;
    const sim = engine.sim;
    const P = [0, 0, 0];
    const W3: [number, number, number] = [0, 0, 0];
    let wob = 0, wobT = 0;

    const pt = (m: Mat, x: number, y: number, z: number) => {
      apply(m, x, y, z, W3);
      cam.project(W3[0], W3[1], W3[2], P);
      if (wob > 0) {
        P[0] += wob * Math.sin(wobT * 47 + P[1] * 0.09);
        P[1] += wob * 0.7 * Math.cos(wobT * 41 + P[0] * 0.07);
      }
      return P;
    };
    const polyD = (m: Mat, polys: Poly[]) => {
      let d = '';
      for (const p of polys) {
        const a = p.pts;
        for (let i = 0; i < a.length; i += 3) {
          const s = pt(m, a[i], a[i + 1], a[i + 2]);
          d += (i === 0 ? 'M' : 'L') + s[0].toFixed(1) + ' ' + s[1].toFixed(1);
        }
        if (p.closed) d += 'Z';
      }
      return d;
    };
    const lineD = (pts: number[][]) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');

    const onMove = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      cam.px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      cam.py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    };
    window.addEventListener('pointermove', onMove);

    const unsub = engine.subscribe((now, dt) => {
      cam.update(dt, now);
      const p = pressure.value;
      const o = sim.overload;
      wob = o * o * 1.8;
      wobT = now;
      svg.dataset.state = pressure.state;
      svg.style.setProperty('--stress', (smoothstep(0.45, 1, p) * 0.75).toFixed(3));

      // rigid bodies
      let ghost = '';
      for (const n of rig.nodes) {
        for (const layer of LAYERS) {
          const el = layerRefs.current.get(n.id + ':' + layer);
          if (!el) continue;
          const d = n.geo[layer].length ? polyD(n.world, n.geo[layer]) : '';
          el.setAttribute('d', d);
          if (layer === 'struct' && o > 0.02) ghost += d;
        }
        const g = groupRefs.current.get(n.id);
        if (g) {
          apply(n.world, 0, 8, 0, W3);
          cam.project(W3[0], W3[1], W3[2], P);
          const op = Math.max(0.42, Math.min(1, 0.78 + P[2] / 140));
          g.setAttribute('opacity', op.toFixed(2));
        }
      }
      const gh = misc.current.get('ghost')!;
      gh.setAttribute('d', ghost);
      gh.setAttribute('transform', `translate(${(o * 4 * Math.sin(now * 23)).toFixed(2)} ${(o * 3 * Math.cos(now * 19)).toFixed(2)})`);
      gh.setAttribute('opacity', (o * 0.38).toFixed(3));

      // angle arcs for every flexion joint
      let arcs = '', rays = '';
      for (const n of rig.nodes) {
        if (n.axis !== 'x' || n.joint < 0) continue;
        const j = JOINTS[n.joint];
        const a = sim.angles[n.joint];
        const sgn = n.sign;
        const R = j.kind === 'wrist' ? 30 : 13;
        const xo = j.kind === 'wrist' ? 33 : (j.finger === 'T' ? THUMB.width : FINGERS.find((f) => f.key === j.finger)!.width) / 2 + 3.5;
        const steps = Math.max(2, Math.ceil(Math.abs(a) / 0.12));
        const pts: number[][] = [];
        for (let i = 0; i <= steps; i++) {
          const t = (a * i) / steps;
          const s = pt(n.preWorld, -xo, R * Math.cos(t), R * Math.sin(sgn * t));
          pts.push([s[0], s[1]]);
        }
        arcs += lineD(pts);
        if (ANNOTATED.includes(j.id)) {
          const c = pt(n.preWorld, -xo, 0, 0).slice();
          const r0 = pt(n.preWorld, -xo, R * 1.7, 0).slice();
          rays += lineD([c, r0]);
          const r1 = pt(n.world, -xo, R * 1.7, 0).slice();
          rays += lineD([c, r1]);
        }
      }
      misc.current.get('arcs')!.setAttribute('d', arcs);
      misc.current.get('rays')!.setAttribute('d', rays);

      // tendons, elastic returns and actuators
      let tendons = '', returns = '', rods = '';
      const root = rig.nodes[0].world;
      const wrist = rig.node('wrist').world;
      const fr = sim.fingers;
      ACTUATORS.forEach((act, ai) => {
        const resp = fr.find((f) => f.key === act.finger)!;
        const rodEnd = Math.max(ACT_BODY.y1 + 6, ROD_REST_END - resp.excursion * 0.9);
        const head = pt(root, act.x, rodEnd, act.z).slice();
        const bodyTop = pt(root, act.x, ACT_BODY.y1, act.z).slice();
        const r = 1.6;
        rods += lineD([pt(root, act.x - r, ACT_BODY.y1, act.z).slice(), pt(root, act.x - r, rodEnd, act.z).slice()]);
        rods += lineD([pt(root, act.x + r, ACT_BODY.y1, act.z).slice(), pt(root, act.x + r, rodEnd, act.z).slice()]);
        rods += lineD([pt(root, act.x - 3.4, rodEnd, act.z).slice(), pt(root, act.x + 3.4, rodEnd, act.z).slice()]);
        void bodyTop;

        const path: number[][] = [head, pt(root, act.x * 0.9, -14, act.z * 0.4 - 6).slice(), pt(wrist, act.x * 0.6, 6, -9).slice()];
        if (act.finger === 'T') {
          const opp = rig.node('T.opp');
          path.push(pt(opp.preWorld, 4, -2, -6).slice());
          for (const id of ['T.cmc', 'T.mcp', 'T.ip']) {
            const n = rig.node(id);
            path.push(pt(n.preWorld, 0, 0, -THUMB.thickness / 2 - 2).slice());
            path.push(pt(n.world, 0, id === 'T.ip' ? THUMB.lengths[2] * 0.55 : THUMB.lengths[id === 'T.cmc' ? 0 : 1] * 0.5, -THUMB.thickness / 2 - 1).slice());
          }
        } else {
          const f = FINGERS.find((ff) => ff.key === act.finger)!;
          path.push(pt(wrist, f.base[0] * 0.8, 55, -8).slice());
          const ids = ['mcp', 'pip', 'dip'];
          ids.forEach((k, i) => {
            const n = rig.node(`${f.key}.${k}`);
            const T = f.thickness * (1 - i * 0.05);
            path.push(pt(n.preWorld, 0, 0, -T / 2 - 2.2).slice());
            path.push(pt(n.world, 0, f.lengths[i] * (i === 2 ? 0.55 : 0.5), -T / 2 - 1).slice());
          });
          // dorsal elastic return
          const ret: number[][] = [pt(wrist, f.base[0] * 0.85, 64, 12).slice()];
          ids.forEach((k, i) => {
            const n = rig.node(`${f.key}.${k}`);
            const T = f.thickness * (1 - i * 0.05);
            ret.push(pt(n.preWorld, 0, 0, T / 2 + 1.8).slice());
            ret.push(pt(n.world, 0, f.lengths[i] * 0.45, T / 2 + 1.2).slice());
          });
          returns += lineD(ret);
        }
        tendons += lineD(path);
        const tEl = misc.current.get('tendon' + ai) as SVGPathElement;
        tEl.setAttribute('d', lineD(path));
        tEl.style.strokeDashoffset = (-resp.excursion * 1.6).toFixed(1);
        tEl.style.strokeWidth = (0.7 + resp.tension / 90).toFixed(2);
      });
      void tendons;
      misc.current.get('returns')!.setAttribute('d', returns);
      misc.current.get('rods')!.setAttribute('d', rods);

      // callouts with collision-free label stacking
      const items = ANNOTATED.map((id) => {
        const ji = jointIndex(id);
        const node = rig.nodes.find((n) => n.joint === ji)!;
        apply(node.preWorld, 0, 0, 0, W3);
        const world = [W3[0], W3[1], W3[2]];
        const s = cam.project(W3[0], W3[1], W3[2], [0, 0, 0]);
        return { id, ji, world, s, side: s[0] < VIEW.cx - 40 || id === 'W' ? -1 : 1, y: s[1] };
      });
      for (const side of [-1, 1]) {
        const col = items.filter((i) => i.side === side).sort((a, b) => a.s[1] - b.s[1]);
        const gap = 66;
        col.forEach((it, k) => { it.y = Math.max(it.s[1], k ? col[k - 1].y + gap : 90); });
        for (let k = col.length - 1; k >= 0; k--) {
          const lim = k === col.length - 1 ? 880 : col[k + 1].y - gap;
          col[k].y = Math.min(col[k].y, lim);
        }
      }
      const jx = o * 2.2 * Math.sin(now * 37), jy = o * 1.6 * Math.cos(now * 29);
      for (const it of items) {
        const g = misc.current.get('cl:' + it.id) as SVGGElement;
        const lx = it.side < 0 ? 24 : 976;
        const elbow = it.side < 0 ? 236 : 764;
        g.setAttribute('class', 'callout ' + (it.side < 0 ? 'l' : 'r'));
        g.setAttribute('transform', `translate(${(lx + jx * (1 + it.ji % 3)).toFixed(1)} ${(it.y + jy).toFixed(1)})`);
        const lead = misc.current.get('ld:' + it.id)!;
        lead.setAttribute('d', `M${(it.side < 0 ? lx + 196 : lx - 196)} ${it.y.toFixed(1)}L${elbow} ${it.y.toFixed(1)}L${it.s[0].toFixed(1)} ${it.s[1].toFixed(1)}`);
        const dot = misc.current.get('dt:' + it.id)!;
        dot.setAttribute('cx', it.s[0].toFixed(1));
        dot.setAttribute('cy', it.s[1].toFixed(1));
        const j = JOINTS[it.ji];
        const t1 = misc.current.get('t1:' + it.id)!;
        const t2 = misc.current.get('t2:' + it.id)!;
        t1.textContent = `x ${f1(it.world[0])}  y ${f1(it.world[1])}  z ${f1(it.world[2])}`;
        t2.textContent = `θ ${f1(toDeg(sim.angles[it.ji]))}°   ω ${f1(toDeg(sim.springs[it.ji].v), 0)}°/s`;
        void j;
      }

      // axis gizmo
      const g0 = [70, 930];
      let gz = '';
      for (const [k, v] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]] as const) {
        const d = cam.dir(v[0], v[1], v[2], [0, 0, 0]);
        const e = [g0[0] + d[0] * 34, g0[1] + d[1] * 34];
        gz += `M${g0[0]} ${g0[1]}L${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
        const lab = misc.current.get('gz:' + k)!;
        lab.setAttribute('x', (g0[0] + d[0] * 46).toFixed(1));
        lab.setAttribute('y', (g0[1] + d[1] * 46 + 4).toFixed(1));
      }
      misc.current.get('gizmo')!.setAttribute('d', gz);
    });

    return () => { unsub(); window.removeEventListener('pointermove', onMove); };
  }, []);

  const rig = engine.rig;
  return (
    <svg ref={svgRef} className="hand" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid meet" aria-label="Articulated robotic hand, wireframe">
      <g className="hand-ghost"><path ref={reg('ghost')} className="ghost" /></g>

      <g className="internals">
        <path ref={reg('rods')} className="l-rod" />
        <path ref={reg('returns')} className="l-return" />
        {ACTUATORS.map((_, i) => <path key={i} ref={reg('tendon' + i)} className="l-tendon" />)}
      </g>

      {rig.nodes.map((n) => (
        <g key={n.id} ref={(el) => { if (el) groupRefs.current.set(n.id, el); }} data-node={n.id}>
          {LAYERS.map((l: Layer) => (
            <path key={l} className={'l-' + l} ref={(el) => { if (el) layerRefs.current.set(n.id + ':' + l, el); }} />
          ))}
        </g>
      ))}

      <path ref={reg('arcs')} className="l-arc" />
      <path ref={reg('rays')} className="l-ray" />

      <g className="callouts">
        {ANNOTATED.map((id) => {
          const j = JOINTS[jointIndex(id)];
          const right = !(id === 'W' || id.startsWith('T') || id.startsWith('I'));
          return (
            <g key={id}>
              <path ref={reg('ld:' + id)} className="leader" />
              <circle ref={reg('dt:' + id)} r="2.6" className="leader-dot" />
              <g ref={reg('cl:' + id)} className={'callout ' + (right ? 'r' : 'l')}>
                <text className="c-h" y="-14">{`${j.finger === 'W' ? 'W' : j.finger}·${JOINT_CODES[j.kind]}`}<tspan className="c-n" dx="8">{NAMES[j.finger]} {j.label.toLowerCase()}</tspan></text>
                <text ref={reg('t1:' + id)} className="c-m" y="3" />
                <text ref={reg('t2:' + id)} className="c-m" y="18" />
              </g>
            </g>
          );
        })}
      </g>

      <g className="gizmo-g">
        <path ref={reg('gizmo')} className="gizmo" />
        {['x', 'y', 'z'].map((k) => <text key={k} ref={reg('gz:' + k)} className="gz-l" textAnchor="middle">{k}</text>)}
      </g>
      <g className="scalebar" transform="translate(800 945)">
        <path d={`M0 0H${(50 * VIEW.scale).toFixed(1)}M0 -5V5M${(25 * VIEW.scale).toFixed(1)} -3V3M${(50 * VIEW.scale).toFixed(1)} -5V5`} />
        <text x="0" y="20">0</text>
        <text x={(50 * VIEW.scale).toFixed(1)} y="20" textAnchor="end">50 mm</text>
      </g>
    </svg>
  );
}
