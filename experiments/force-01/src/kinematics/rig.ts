/**
 * HAND RIG — a small scene graph with hierarchical forward kinematics.
 * Each node owns a fixed mounting transform (`pre`) and, optionally, one
 * revolute joint. world = parent.world · pre · R(axis, angle).
 * Moving a parent therefore carries every child with it; no global scaling
 * or rotation of the whole hand is ever applied.
 */
import { FINGERS, JOINTS, THUMB, jointIndex } from './handModel';
import { Geo, emptyGeo, forearm, jointCylinder, palm, phalanx, thumbMount, wristHub } from './geometry';
import { Mat, chain, deg, identity, mul, rotX, rotY, rotZ, translation } from './math';

export interface RigNode {
  id: string;
  parent: number;
  pre: Mat;
  axis: 'x' | 'y' | 'z' | null;
  /** sign applied to the joint angle (−1 on X curls toward the palm) */
  sign: number;
  joint: number; // index into JOINTS, −1 if rigid
  geo: Geo;
  world: Mat;
  /** world transform before this node's own joint rotation (for angle arcs) */
  preWorld: Mat;
  finger: string;
}

export class HandRig {
  nodes: RigNode[] = [];
  private byId = new Map<string, number>();

  constructor() {
    const add = (n: Omit<RigNode, 'world' | 'preWorld'>) => {
      this.byId.set(n.id, this.nodes.length);
      this.nodes.push({ ...n, world: identity(), preWorld: identity() });
      return this.nodes.length - 1;
    };

    const root = add({ id: 'forearm', parent: -1, pre: identity(), axis: null, sign: 1, joint: -1, geo: forearm(), finger: 'W' });
    const wrist = add({ id: 'wrist', parent: root, pre: identity(), axis: 'x', sign: 1, joint: jointIndex('W'), geo: wristHub(), finger: 'W' });
    const palmNode = add({
      id: 'palm', parent: wrist, pre: identity(), axis: null, sign: 1, joint: -1,
      geo: palm(FINGERS.map((f) => f.base), THUMB.base), finger: 'W',
    });

    // thumb ray
    const opp = add({ id: 'T.opp', parent: palmNode, pre: chain(translation(...THUMB.base), rotZ(deg(14))), axis: 'y', sign: -1, joint: jointIndex('T.opp'), geo: thumbMount(), finger: 'T' });
    const [t0, t1, t2] = THUMB.lengths;
    const tw = THUMB.width, tt = THUMB.thickness;
    const cmcGeo = phalanx({ length: t0, width: tw, thickness: tt, tip: false, jointR: 8, childHalf: tw / 2 - 1.5 });
    jointCylinder(cmcGeo, 8, tw / 2 - 0.5);
    const cmc = add({ id: 'T.cmc', parent: opp, pre: chain(translation(0, 6, 0), rotZ(deg(THUMB.mountZ - 14)), rotY(deg(THUMB.mountY))), axis: 'x', sign: -1, joint: jointIndex('T.cmc'), geo: cmcGeo, finger: 'T' });
    const mcpGeo = phalanx({ length: t1, width: tw * 0.94, thickness: tt * 0.94, tip: false, jointR: 7.2, childHalf: tw * 0.45 - 1.5 });
    jointCylinder(mcpGeo, 7.2, tw * 0.47 - 1);
    const tm = add({ id: 'T.mcp', parent: cmc, pre: translation(0, t0, 0), axis: 'x', sign: -1, joint: jointIndex('T.mcp'), geo: mcpGeo, finger: 'T' });
    const ipGeo = phalanx({ length: t2, width: tw * 0.88, thickness: tt * 0.9, tip: true, jointR: 6.4 });
    jointCylinder(ipGeo, 6.4, tw * 0.44 - 1);
    add({ id: 'T.ip', parent: tm, pre: translation(0, t1, 0), axis: 'x', sign: -1, joint: jointIndex('T.ip'), geo: ipGeo, finger: 'T' });

    // fingers
    for (const f of FINGERS) {
      const abd = add({ id: `${f.key}.abd`, parent: palmNode, pre: translation(...f.base), axis: 'z', sign: 1, joint: jointIndex(`${f.key}.abd`), geo: emptyGeo(), finger: f.key });
      const [l1, l2, l3] = f.lengths;
      const W = f.width, T = f.thickness;
      const r1 = T * 0.47, r2 = T * 0.42, r3 = T * 0.38;
      const g1 = phalanx({ length: l1, width: W, thickness: T, tip: false, jointR: r1, childHalf: W * 0.46 - 1.6 });
      jointCylinder(g1, r1, W / 2 - 0.4);
      const g2 = phalanx({ length: l2, width: W * 0.94, thickness: T * 0.94, tip: false, jointR: r2, childHalf: W * 0.44 - 1.6 });
      jointCylinder(g2, r2, W * 0.46 - 1.6);
      const g3 = phalanx({ length: l3, width: W * 0.88, thickness: T * 0.9, tip: true, jointR: r3 });
      jointCylinder(g3, r3, W * 0.44 - 1.6);
      const mcp = add({ id: `${f.key}.mcp`, parent: abd, pre: identity(), axis: 'x', sign: -1, joint: jointIndex(`${f.key}.mcp`), geo: g1, finger: f.key });
      const pip = add({ id: `${f.key}.pip`, parent: mcp, pre: translation(0, l1, 0), axis: 'x', sign: -1, joint: jointIndex(`${f.key}.pip`), geo: g2, finger: f.key });
      add({ id: `${f.key}.dip`, parent: pip, pre: translation(0, l2, 0), axis: 'x', sign: -1, joint: jointIndex(`${f.key}.dip`), geo: g3, finger: f.key });
    }
  }

  node(id: string) {
    return this.nodes[this.byId.get(id)!];
  }

  /** Forward kinematics. `angles` is indexed like JOINTS (radians). */
  solve(angles: ArrayLike<number>) {
    for (const n of this.nodes) {
      const parentWorld = n.parent >= 0 ? this.nodes[n.parent].world : identity();
      mul(parentWorld, n.pre, n.preWorld);
      if (n.axis && n.joint >= 0) {
        const a = angles[n.joint] * n.sign;
        const r = n.axis === 'x' ? rotX(a) : n.axis === 'y' ? rotY(a) : rotZ(a);
        mul(n.preWorld, r, n.world);
      } else {
        n.world.set(n.preWorld);
      }
    }
  }
}

export { JOINTS };
