/**
 * Builds the viewer scene (the scene format, README-MODELL.md section 6) from a house file.
 *
 * Port of build() in tools/model/build_scene_lite.py. The Python version stays the
 * reference: modelBuild.test.ts builds tools/model/testdata/haus-ist.json here and compares the
 * result with the committed ist.json, which Python produced.
 */
import { pyRound } from './pyRound';
import { triangulate } from './mesh';
import { alongX, slideLeaves, type HouseSource, type SourceStair, type SourceWall } from './source';
import type { BuiltPrim, BuiltScene, Confidence, Layer, PrimKind } from './types';
import { box, prism, solidInter, solidSub, solidUnion, volume, type Solid } from './solid';

const RAD = Math.PI / 180;
/** face width of a window or glass door frame, its depth around the pane, the post between two leaves */
const FRAME_W = 70;
const FRAME_D = 80;
const POST_W = 90;

export interface BuildOptions {
  version: string;
  note: string;
  /** ISO date written into meta.generatedAt */
  generatedAt: string;
}

/** Heights the scene is built from - derived from params, as haus_model.py derives them. */
export function houseLevels(src: HouseSource) {
  const p = src.params;
  const zKG = -p.storey;
  const zOG = p.storey;
  const tanRoof = () => Math.tan(p.roofPitch * RAD);
  const roofZUnder = (y: number) => {
    const eave = zOG + p.kniestock;
    const d = Math.min(y, p.houseD - y) - p.tOut;
    return eave + tanRoof() * d;
  };
  const g = src.garage;
  const garageRoofZ = (y: number) => {
    const t = (y - g.y[0]) / (g.y[1] - g.y[0]);
    return g.z0 + g.hFront + (g.hBack - g.hFront) * t;
  };
  /** floor level of each storey, for sills */
  const floorZ: Record<string, number> = { KG: zKG, EG: 0, OG: zOG, GAR: g.z0 };
  return { zKG, zOG, tanRoof, roofZUnder, garageRoofZ, floorZ };
}

export function buildScene(src: HouseSource, options: BuildOptions): BuiltScene {
  const p = src.params;
  const { zKG, zOG, tanRoof, roofZUnder: zu, garageRoofZ } = houseLevels(src);
  const ridge = p.houseD / 2;
  const ov = p.roofOverhang;
  const dzT = p.roofT / Math.cos(p.roofPitch * RAD);
  const g = src.gaube;
  const gtop = g ? zOG + g.wallH : 0;

  // everything below the rafters, plus the dormer volume - the OG walls are cut to it
  const underRoof: Solid = [
    ...prism(-ov - 1, p.houseW + 1, -ov - 1, ridge, zOG - 500, zOG - 500, zu(-ov - 1), zu(ridge)),
    ...prism(-ov - 1, p.houseW + 1, ridge, p.houseD + ov + 1, zOG - 500, zOG - 500, zu(ridge), zu(p.houseD + ov + 1)),
  ];
  let underRoofG = underRoof;
  if (g) underRoofG = solidUnion(underRoof, box(g.x0, -1, zOG - 500, g.x1, g.depth, gtop + 50));
  let clipOuter = underRoofG;

  // Dachstuhl: rafters, middle purlins, posts, roof skin and shed dormers. Everything in u,
  // the distance inwards from the inner face of the eave wall - north and south alike.
  const rf = src.roofFrame;
  const tr = tanRoof();
  const zK = zOG + p.kniestock; // rafter underside at the inner face of the eave wall
  const uR = ridge - p.tOut;
  const uE = -(p.tOut + ov);
  const zr = (u: number) => zK + tr * u;
  const band = (side: 'N' | 'S', x0: number, x1: number, ua: number, ub: number,
    loA: number, loB: number, hiA: number, hiB: number): Solid => {
    if (side === 'N') {
      const yIn = p.houseD - p.tOut;
      return prism(x0, x1, yIn - ub, yIn - ua, loB, loA, hiB, hiA);
    }
    return prism(x0, x1, p.tOut + ua, p.tOut + ub, loA, loB, hiA, hiB);
  };
  interface Dormer {
    side: 'N' | 'S'; i0: number; i1: number; x0: number; x1: number; tg: number; hrg: number;
    hsg: number; zW: number; uA: number; uB: number; uK: number; frontT: number; overhang: number;
    windows: [number, number][]; sillH: number; plateH: number; glass: boolean; tag: Confidence;
  }
  const dormers: Dormer[] = [];
  let hr = 0; let hs = 0; let rb = 0; let spX: number[] = []; let zC = 0; let zPt = 0; let zHigh = 0;
  /** the purlins with everything above them, which the inner walls stop under */
  let purlinCut: Solid = [];
  let uSeat = 0; let uPn = 0; let uPi = 0; let uEb = 0;
  // ties: top and underside, where the sloped end leaves the underside and the top
  let zTt = 0; let zTb = 0; let uTb = 0; let uTt = 0; let zCeil = 0;
  if (rf) {
    hr = rf.rafterH / Math.cos(p.roofPitch * RAD);
    hs = dzT - hr;
    rb = rf.rafterB;
    const step = (p.houseW - 2 * p.tOut - rb) / (rf.rafters - 1);
    spX = Array.from({ length: rf.rafters }, (_, i) => p.tOut + i * step);
    zC = zK + hr;
    zPt = p.ogCeil + 200; // top of the purlin = top of the Spitzboden ceiling
    uSeat = (zPt - zK) / tr;
    uPn = uSeat - 70; // outer face of the purlin, birdsmouth 7 cm long
    uPi = uPn + rf.purlinB;
    uEb = uE + rf.rafterH * Math.sin(p.roofPitch * RAD); // square-cut rafter head
    const ti = rf.ties;
    if (ti) {
      zTt = zPt - rf.purlinH + ti.notch;
      zTb = zTt - ti.h;
      const dp = ti.play / Math.cos(p.roofPitch * RAD); // play square to the slope, measured plumb
      uTb = (zTb + dp - hr - zK) / tr;
      uTt = (zTt + dp - hr - zK) / tr;
      zCeil = zTb - ti.lining;
    }
    for (const d of src.dormers ?? []) {
      const i0 = d.rafters[0] - 1;
      const i1 = d.rafters[1] - 1;
      const tg = Math.tan(d.pitch * RAD);
      const hrg = rf.rafterH / Math.cos(d.pitch * RAD);
      const hsg = (p.roofT - rf.rafterH) / Math.cos(d.pitch * RAD);
      const uA = (d.frontH - tg * d.frontT) / (tr - tg);
      dormers.push({
        side: d.side, i0, i1, x0: spX[i0], x1: spX[i1] + rb, tg, hrg, hsg, zW: zC + d.frontH,
        uA, uB: uA + hrg / (tr - tg), uK: (d.frontH - tg * d.frontT + hrg + hsg - hs) / (tr - tg),
        frontT: d.frontT, overhang: d.overhang, windows: d.windows, sillH: d.sillH, plateH: d.plateH,
        glass: d.glass, tag: d.tag,
      });
    }
    clipOuter = [
      ...prism(-ov - 1, p.houseW + 1, -ov - 1, ridge, zOG - 500, zOG - 500, zu(-ov - 1) + hr, zu(ridge) + hr),
      ...prism(-ov - 1, p.houseW + 1, ridge, p.houseD + ov + 1, zOG - 500, zOG - 500, zu(ridge) + hr, zu(p.houseD + ov + 1) + hr),
    ];
    // inner walls end under the Spitzboden ceiling, which spans between the purlins, and
    // under the purlins themselves - with ties under them and their lining instead
    zHigh = zr(uR) + dzT + 1000;
    if (!ti) {
      underRoofG = solidSub(underRoofG, box(-ov - 1, p.tOut + uPi, p.ogCeil, p.houseW + ov + 1,
        p.houseD - p.tOut - uPi, zHigh));
    }
    for (const side of ['S', 'N'] as const) {
      const cut = band(side, -ov - 1, p.houseW + ov + 1, uPn, uPi, zPt - rf.purlinH, zPt - rf.purlinH, zHigh, zHigh);
      purlinCut = [...purlinCut, ...cut];
      underRoofG = solidSub(underRoofG, cut);
    }
    for (const d of dormers) {
      // between the cheeks, behind the front and in front of the purlin only - walls must
      // not grow into a cheek, the front or the purlin
      const uEnd = Math.min(d.uA, uPn);
      underRoofG = solidUnion(underRoofG, band(d.side, d.x0 + rb, d.x1 - rb, d.frontT, uEnd, zOG - 500, zOG - 500,
        d.zW, d.zW + d.tg * (uEnd - d.frontT)));
    }
    if (ti) underRoofG = solidSub(underRoofG, box(-ov - 1, p.tOut + uTb, zCeil, p.houseW + ov + 1, p.houseD - p.tOut - uTb, zHigh));
  }
  /** chimney heads from the OG up to `above` over the top of the ridge, as full columns */
  const flues = (src.chimneys ?? []).map((c) => box(c.x0, c.y0, zOG, c.x1, c.y1, zu(ridge) + dzT + c.above));
  const withoutFlues = (s: Solid) => flues.reduce((acc, f) => solidSub(acc, f), s);
  /** the trimmers as ranges of u on their side, between the inner faces of the full rafters */
  const trims = (rf?.trimmers ?? []).map((w) => {
    const side: 'N' | 'S' = w.y[0] >= ridge ? 'N' : 'S';
    const yIn = p.houseD - p.tOut;
    const [ua, ub] = side === 'N' ? [yIn - w.y[1], yIn - w.y[0]] : [w.y[0] - p.tOut, w.y[1] - p.tOut];
    return { side, i0: w.rafters[0] - 1, i1: w.rafters[1] - 1, ua, ub, y0: w.y[0], y1: w.y[1],
      xa: spX[w.rafters[0] - 1] + rb, xb: spX[w.rafters[1] - 1] };
  });
  /** underside of the dormer rafters */
  const zd = (d: Dormer, u: number) => d.zW + d.tg * (u - d.frontT);

  const parts: BuiltPrim[] = [];

  const add = (layer: Layer, name: string, kind: PrimKind, tag: Confidence, solid: Solid, tragend = false) => {
    if (solid.length === 0 || volume(solid) < 1e3) return;
    const { v, t } = triangulate(solid);
    const xs = v.filter((_, i) => i % 3 === 0);
    const ys = v.filter((_, i) => i % 3 === 1);
    const zs = v.filter((_, i) => i % 3 === 2);
    parts.push({
      layer, name, kind, tag, tragend, v, t,
      bb: [pyRound(Math.min(...xs)), pyRound(Math.min(...ys)), pyRound(Math.min(...zs)),
        pyRound(Math.max(...xs)), pyRound(Math.max(...ys)), pyRound(Math.max(...zs))],
    });
  };

  /** openings as offset a from the wall start and width, as the Python scripts see them */
  const openingsOf = (w: SourceWall) => {
    const start = alongX(w) ? w.x0 : w.y0;
    return (w.openings ?? []).map((o) => ({ ...o, a: o.from - start, width: o.to - o.from }));
  };

  const wallSolid = (w: SourceWall, z0: number, z1: number): Solid => {
    let s = box(w.x0, w.y0, z0, w.x1, w.y1, z1);
    const along = alongX(w);
    for (const o of openingsOf(w)) {
      const h = o.kind !== 'passage' ? o.height : (z1 - z0 - o.sill) + 10;
      const a = o.a;
      const cut = along
        ? box(w.x0 + a, w.y0 - 10, z0 + o.sill, w.x0 + a + o.width, w.y1 + 10, z0 + o.sill + h)
        : box(w.x0 - 10, w.y0 + a, z0 + o.sill, w.x1 + 10, w.y0 + a + o.width, z0 + o.sill + h);
      s = solidSub(s, cut);
    }
    return s;
  };

  /**
   * a deep window frame lining the hole: four boards from `in` beyond the inner face to
   * `out` beyond the outer one (outer = away from the middle of the house), the pane near
   * its outer end, reaching halfway into the boards
   */
  const frameBox = (w: SourceWall, o: ReturnType<typeof openingsOf>[number], z0: number, name: string) => {
    const f = o.frame!;
    const t = f.t;
    const along = alongX(w);
    const [c0, c1] = along ? [w.y0, w.y1] : [w.x0, w.x1];
    let d0: number;
    let d1: number;
    let g0: number;
    if ((c0 + c1) / 2 < (along ? p.houseD : p.houseW) / 2) {
      [d0, d1] = [c0 - f.out, c1 + f.in];
      g0 = d0 + 20;
    } else {
      [d0, d1] = [c0 - f.in, c1 + f.out];
      g0 = d1 - 60;
    }
    const a0 = (along ? w.x0 : w.y0) + o.a;
    const a1 = a0 + o.width;
    const zs = z0 + o.sill;
    const zh = z0 + o.sill + o.height;
    const piece = (p0: number, p1: number, q0: number, q1: number, zA: number, zB: number) =>
      (along ? box(p0, q0, zA, p1, q1, zB) : box(q0, p0, zA, q1, p1, zB));
    let boards = solidUnion(piece(a0, a1, d0, d1, zs, zs + t), piece(a0, a1, d0, d1, zh - t, zh));
    boards = solidUnion(boards, piece(a0, a0 + t, d0, d1, zs + t, zh - t));
    boards = solidUnion(boards, piece(a1 - t, a1, d0, d1, zs + t, zh - t));
    const glass = piece(a0 + t / 2, a1 - t / 2, g0, g0 + 40, zs + t / 2, zh - t / 2);
    return [
      [`Fensterrahmen ${o.width}×${o.height}`, 'frame', o.tag, boards],
      [name, 'glass', o.tag, glass],
    ] as [string, PrimKind, Confidence, Solid][];
  };

  /**
   * a frame FRAME_W wide around a glazed area a0..a1 × z0..z1 and FRAME_D deep around the
   * pane, a post POST_W wide between each two of `wings` leaves, and the panes between them,
   * 40 thick; `piece` places a range along the opening, a depth range and a height range
   */
  const glazedParts = (piece: (p0: number, p1: number, q0: number, q1: number, zA: number, zB: number) => Solid,
    a0: number, a1: number, z0: number, z1: number, mid: number, wings: number) => {
    const [d0, d1] = [mid - FRAME_D / 2, mid + FRAME_D / 2];
    let frame = solidUnion(piece(a0, a1, d0, d1, z0, z0 + FRAME_W), piece(a0, a1, d0, d1, z1 - FRAME_W, z1));
    frame = solidUnion(frame, piece(a0, a0 + FRAME_W, d0, d1, z0 + FRAME_W, z1 - FRAME_W));
    frame = solidUnion(frame, piece(a1 - FRAME_W, a1, d0, d1, z0 + FRAME_W, z1 - FRAME_W));
    const edges = [a0 + FRAME_W];
    for (let k = 1; k < wings; k += 1) {
      const c = a0 + ((a1 - a0) * k) / wings;
      frame = solidUnion(frame, piece(c - POST_W / 2, c + POST_W / 2, d0, d1, z0 + FRAME_W, z1 - FRAME_W));
      edges.push(c - POST_W / 2, c + POST_W / 2);
    }
    edges.push(a1 - FRAME_W);
    let glass: Solid = [];
    for (let k = 0; k < edges.length; k += 2) {
      glass = [...glass, ...piece(edges[k], edges[k + 1], mid - 20, mid + 20, z0 + FRAME_W, z1 - FRAME_W)];
    }
    return { frame, glass };
  };

  /** a window or glass door in the middle of its wall: frame, posts between the leaves, panes */
  const glazed = (w: SourceWall, o: ReturnType<typeof openingsOf>[number], z0: number, name: string) => {
    const along = alongX(w);
    const mid = along ? (w.y0 + w.y1) / 2 : (w.x0 + w.x1) / 2;
    const a0 = (along ? w.x0 : w.y0) + o.a;
    const piece = (p0: number, p1: number, q0: number, q1: number, zA: number, zB: number) =>
      (along ? box(p0, q0, zA, p1, q1, zB) : box(q0, p0, zA, q1, p1, zB));
    const { frame, glass } = glazedParts(piece, a0, a0 + o.width, z0 + o.sill, z0 + o.sill + o.height, mid, o.wings ?? 1);
    const frameName = `${o.kind === 'window' ? 'Fensterrahmen' : 'Türrahmen'} ${o.width}×${o.height}`;
    return [
      [frameName, 'frame', o.tag, frame],
      [name, 'glass', o.tag, glass],
    ] as [string, PrimKind, Confidence, Solid][];
  };

  /**
   * a sliding door: each leaf 40 thick on the `face` side of the wall, half open and 50
   * wider than its part of the hole on the side it opens to, and its rail over the hole
   * from the closed to the fully open leaf
   */
  const slideParts = (w: SourceWall, o: ReturnType<typeof openingsOf>[number], z0: number) => {
    const sl = o.slide!;
    const along = alongX(w);
    const [c0, c1] = along ? [w.y0, w.y1] : [w.x0, w.x1];
    const [q0, q1, r0, r1] = sl.face === 'N' || sl.face === 'E'
      ? [c1 + 10, c1 + 50, c1, c1 + 60]
      : [c0 - 50, c0 - 10, c0 - 60, c0];
    const zs = z0 + o.sill;
    const zh = z0 + o.sill + o.height;
    const piece = (p0: number, p1: number, qa: number, qb: number, zA: number, zB: number) =>
      (along ? box(p0, qa, zA, p1, qb, zB) : box(qa, p0, zA, qb, p1, zB));
    const out: [string, PrimKind, Confidence, Solid][] = [];
    for (const [a0, a1, d] of slideLeaves(o)) {
      const width = a1 - a0;
      const [l0, l1, s0, s1, half] = d > 0
        ? [a0, a1 + 50, a0, a1 + 50 + width, width / 2]
        : [a0 - 50, a1, a0 - 50 - width, a1, -width / 2];
      out.push([`Schiebetür ${width}×${o.height}`, 'door', o.tag, piece(l0 + half, l1 + half, q0, q1, zs, zh)]);
      out.push(['Laufschiene', 'door', o.tag, piece(s0, s1, r0, r1, zh, zh + 50)]);
    }
    return out;
  };

  /** window and door leaves as thin sheets, for display */
  const panels = (w: SourceWall, z0: number) => {
    const along = alongX(w);
    const out: [string, PrimKind, Confidence, Solid][] = [];
    for (const o of openingsOf(w)) {
      if (o.kind === 'passage' || o.leaf === false) continue;
      const kind: PrimKind = o.kind === 'window' ? 'glass' : 'door';
      const name = `${kind === 'glass' ? 'Fenster' : 'Tür'} ${o.width}×${o.height}`;
      const a = o.a;
      if (o.frame) {
        out.push(...frameBox(w, o, z0, name));
        continue;
      }
      if (o.slide) {
        out.push(...slideParts(w, o, z0));
        continue;
      }
      if (o.kind === 'window' || o.glass) {
        out.push(...glazed(w, o, z0, o.kind === 'window' ? name : `Glastür ${o.width}×${o.height}`));
        continue;
      }
      let s: Solid;
      if (along) {
        const ym = (w.y0 + w.y1) / 2;
        s = box(w.x0 + a, ym - 20, z0 + o.sill, w.x0 + a + o.width, ym + 20, z0 + o.sill + o.height);
      } else {
        const xm = (w.x0 + w.x1) / 2;
        s = box(xm - 20, w.y0 + a, z0 + o.sill, xm + 20, w.y0 + a + o.width, z0 + o.sill + o.height);
      }
      out.push([name, kind, o.tag, s]);
    }
    return out;
  };

  const thickness = (w: SourceWall) => Math.min(w.x1 - w.x0, w.y1 - w.y0);
  /** order for overlap removal: outer walls first, then 240, then light walls */
  const byPriority = (walls: SourceWall[]) => {
    const rank = (w: SourceWall) => (w.name.startsWith('Außenwand') ? 0 : thickness(w) >= 240 ? 1 : 2);
    return [...walls].sort((a, b) => rank(a) - rank(b) || thickness(b) - thickness(a));
  };

  /**
   * the part of an inner OG wall along a room open to the roof (roofFrame.openCeiling), as a
   * column: it goes up to the rafters instead of ending under the Spitzboden floor
   */
  const openWallTop = (w: SourceWall): Solid => {
    let out: Solid = [];
    if (w.floor !== 'OG' || w.name.startsWith('Außenwand')) return out;
    const t = thickness(w) + 1;
    for (const r of rf?.openCeiling ?? []) {
      const x0 = Math.max(w.x0, r[0] - t);
      const x1 = Math.min(w.x1, r[2] + t);
      const y0 = Math.max(w.y0, r[1] - t);
      const y1 = Math.min(w.y1, r[3] + t);
      if (x0 < x1 && y0 < y1) out = solidUnion(out, box(x0, y0, zOG - 500, x1, y1, zHigh));
    }
    return out;
  };

  const buildFloorWalls = (floor: 'KG' | 'EG' | 'OG', z0: number, z1: number, clip: Solid | null = null,
    clipOut: Solid | null = null) => {
    const done: Solid[] = [];
    for (const w of byPriority(src.walls.filter((x) => x.floor === floor))) {
      let s = wallSolid(w, z0, w.h !== undefined ? Math.min(z1, z0 + w.h) : z1);
      if (clip !== null) {
        let c = w.name.startsWith('Außenwand') ? (clipOut ?? clip) : clip;
        const up = openWallTop(w);
        if (up.length > 0) c = solidUnion(c, solidSub(solidInter(up, underRoof), purlinCut));
        s = solidInter(s, c);
      }
      for (const d of done) s = solidSub(s, d); // remove overlaps at crossings
      const tragend = w.tragend ?? (thickness(w) >= 240 && !w.name.startsWith('Kamin'));
      add(floor, w.name, 'wall', w.tag, s, tragend);
      done.push(s);
      for (const [name, kind, tag, panel] of panels(w, z0)) add(floor, name, kind, tag, panel);
    }
  };

  const slab = (z0: number, opening?: [number, number, number, number]) => {
    let s = box(0, 0, z0, p.houseW, p.houseD, z0 + p.slab);
    if (opening) s = solidSub(s, box(opening[0], opening[1], z0 - 10, opening[2], opening[3], z0 + p.slab + 10));
    return s;
  };

  const stairSolid = (s: SourceStair, floor: 'KG' | 'EG') => {
    const [dx, dy] = ({ '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] } as const)[s.direction];
    let out: Solid = [];
    for (let i = 0; i < s.steps; i += 1) {
      const zt = s.z0 + (i + 1) * s.rise;
      const zb = floor === 'KG' ? zKG : s.z0 + Math.max(i - 1, 0) * s.rise;
      let b: Solid;
      if (dx) {
        const x = s.x0 + (dx > 0 ? i * s.run : -(i + 1) * s.run);
        b = box(x, s.y0, zb, x + s.run, s.y0 + s.width, zt);
      } else {
        const y = s.y0 + (dy > 0 ? i * s.run : -(i + 1) * s.run);
        b = box(s.x0, y, zb, s.x0 + s.width, y + s.run, zt);
      }
      out = solidUnion(out, b);
    }
    return out;
  };

  // ------------------------------------------------------------------ KG / EG
  add('KG', 'Bodenplatte KG', 'slab', 'A', box(0, 0, zKG - 200, p.houseW, p.houseD, zKG));
  buildFloorWalls('KG', zKG, -p.slab);
  add('EG', 'Stahlbetondecke über KG (14 cm)', 'slab', 'A', slab(-p.slab, src.slabOpenings.EG));
  buildFloorWalls('EG', 0, zOG - p.slab);
  for (const lp of src.loggiaParapets) {
    add('EG', 'Loggia Brüstung', 'wall', lp.tag, box(lp.x0, lp.y0, 0, lp.x1, lp.y1, lp.h));
  }
  // slab pieces outside the rectangle 0..houseW / 0..houseD (loggia projection)
  for (const e of src.slabExtras) {
    add(e.floor as Layer, e.name, 'slab', e.tag, box(e.x0, e.y0, e.z0, e.x1, e.y1, e.z0 + p.slab));
  }
  /**
   * An open flight: loose tread boards, one rod per step on one side, a sloped handrail on
   * one side. Everything in (u along the flight, v across it from its left edge seen
   * walking up), then mapped to x/y.
   */
  const openStair = (s: SourceStair, floor: 'KG' | 'EG') => {
    const o = s.open!;
    const [dx, dy] = ({ '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] } as const)[s.direction];
    // the flight's footprint: u from 0 at the bottom, v from 0 at its left edge
    const rect = (u0: number, u1: number, v0: number, v1: number): [number, number, number, number] => {
      if (dx) {
        const [xa, xb] = dx > 0 ? [s.x0 + u0, s.x0 + u1] : [s.x0 - u1, s.x0 - u0];
        const [ya, yb] = dx > 0 ? [s.y0 + s.width - v1, s.y0 + s.width - v0] : [s.y0 + v0, s.y0 + v1];
        return [xa, ya, xb, yb];
      }
      const [ya, yb] = dy > 0 ? [s.y0 + u0, s.y0 + u1] : [s.y0 - u1, s.y0 - u0];
      const [xa, xb] = dy > 0 ? [s.x0 + v0, s.x0 + v1] : [s.x0 + s.width - v1, s.x0 + s.width - v0];
      return [xa, ya, xb, yb];
    };
    const vSpan = (side: 'left' | 'right', inset: number, size: number): [number, number] =>
      side === 'left' ? [inset, inset + size] : [s.width - inset - size, s.width - inset];
    const out: [string, PrimKind, Solid][] = [];
    const nosing = o.nosing ?? 0;
    let treads: Solid = [];
    for (let i = 0; i < s.steps; i += 1) {
      const zt = s.z0 + (i + 1) * s.rise;
      const [xa, ya, xb, yb] = rect(i * s.run - nosing, (i + 1) * s.run, 0, s.width);
      treads = solidUnion(treads, box(xa, ya, zt - o.tread, xb, yb, zt));
    }
    out.push([s.name, 'stair', treads]);
    if (o.rods) {
      const r = o.rods;
      const bottom = floor === 'KG' ? zKG : s.z0;
      const upper = floor === 'KG' ? src.slabOpenings.EG : src.slabOpenings.OG;
      const ceiling = (floor === 'KG' ? 0 : zOG) - p.slab;
      let rods: Solid = [];
      const [v0, v1] = vSpan(r.side, r.inset, r.size);
      // rod i stands where board i overlaps board i - 1 and ends under board i - 1
      for (let i = 0; i <= s.steps; i += 1) {
        const um = i * s.run - nosing / 2;
        const [xa, ya, xb, yb] = rect(um - r.size / 2, um + r.size / 2, v0, v1);
        const inWell = upper !== undefined && xa >= upper[0] && xb <= upper[2] && ya >= upper[1] && yb <= upper[3];
        const zb = i === 0 ? bottom : s.z0 + i * s.rise - o.tread;
        rods = solidUnion(rods, box(xa, ya, zb, xb, yb, inWell ? r.top : Math.min(r.top, ceiling)));
      }
      out.push([`${s.name} Stangen`, 'rail', rods]);
    }
    if (o.handrail) {
      const h = o.handrail;
      const [v0, v1] = vSpan(h.side, h.gap, h.b);
      const ua = (h.from ?? 0) * s.run;
      const ub = Math.min(h.to ?? s.steps - 1, s.steps - 1) * s.run;
      // top of the rail: h above the line through the nosings (front edge of each tread)
      const zTop = (u: number) => s.z0 + s.rise + (u * s.rise) / s.run + h.h;
      let rail: Solid = [];
      if (dy) {
        const [xa, ya, xb, yb] = rect(ua, ub, v0, v1);
        // prism slopes along y: values at y = ya and y = yb
        const [za, zb] = dy > 0 ? [zTop(ua), zTop(ub)] : [zTop(ub), zTop(ua)];
        rail = prism(xa, xb, ya, yb, za - h.t, zb - h.t, za, zb);
      } else {
        // along x the prism cannot slope: one level piece per step
        for (let u = ua; u < ub - 1e-6; u += s.run) {
          const u1 = Math.min(u + s.run, ub);
          const [xa, ya, xb, yb] = rect(u, u1, v0, v1);
          const zm = zTop((u + u1) / 2);
          rail = solidUnion(rail, box(xa, ya, zm - h.t, xb, yb, zm));
        }
      }
      out.push([`${s.name} Handlauf`, 'rail', rail]);
    }
    return out;
  };

  for (const s of src.stairs) {
    const floor = s.z0 < 0 ? 'KG' : 'EG';
    if (s.open) {
      for (const [name, kind, solid] of openStair(s, floor)) add(floor, name, kind, s.tag, solid);
    } else add(floor, s.name, 'stair', s.tag, stairSolid(s, floor));
  }
  for (const l of src.landings) {
    add('KG', l.name, 'stair', l.tag, box(l.x0, l.y0, l.z - 150, l.x1, l.y1, l.z));
  }

  // ------------------------------------------------------------------ OG
  add('OG', 'Stahlbetondecke über EG (14 cm)', 'slab', 'A', slab(zOG - p.slab, src.slabOpenings.OG));
  buildFloorWalls('OG', zOG, zu(ridge) + 100, underRoofG, clipOuter);
  const bk = src.balkon;
  add('OG', 'Balkon Platte', 'slab', bk.tag, box(bk.x0, bk.y0, zOG - 160, bk.x1, bk.y1, zOG));
  let rail = box(bk.x0, bk.y0, zOG, bk.x0 + 60, bk.y1, zOG + 1000);
  rail = solidUnion(rail, box(bk.x0, bk.y0, zOG, bk.x1, bk.y0 + 60, zOG + 1000));
  rail = solidUnion(rail, box(bk.x0, bk.y1 - 60, zOG, bk.x1, bk.y1, zOG + 1000));
  add('OG', 'Balkon Geländer', 'rail', bk.tag, rail);

  // ------------------------------------------------------------------ Dach + Gaube
  let oldCut: Solid = [];
  const [chW, chE] = g?.cheek ?? [120, 120];
  if (g) oldCut = box(g.x0 + chW, -ov - 1, zOG, g.x1 - chE, g.depth - 50, gtop);
  if (!rf) {
    const roof: Solid = [
      ...prism(0, p.houseW, -ov, ridge, zu(-ov), zu(ridge), zu(-ov) + dzT, zu(ridge) + dzT),
      ...prism(0, p.houseW, ridge, p.houseD + ov, zu(ridge), zu(p.houseD + ov), zu(ridge) + dzT, zu(p.houseD + ov) + dzT),
    ];
    add('DACH', 'Satteldach 36° (Kunstschiefer)', 'roof', 'A', withoutFlues(solidSub(roof, oldCut)));
  } else {
    const zTop = zr(uR) + dzT + 1000;
    let skin: Solid = [];
    const rafters: Record<'N' | 'S', Solid> = { N: [], S: [] };
    for (const side of ['S', 'N'] as const) {
      skin = solidUnion(skin, band(side, 0, p.houseW, uE, uR, zr(uE) + hr, zr(uR) + hr, zr(uE) + dzT, zr(uR) + dzT));
      spX.forEach((x, i) => {
        const x1 = x + rb;
        const inner = dormers.some((d) => d.side === side && d.i0 < i && i < d.i1);
        let sol = band(side, x, x1, uE, uEb, zr(uE) + hr, zr(uEb), zr(uE) + hr, zr(uEb) + hr);
        let uLo = uEb;
        if (inner) {
          // trimmed: below the stub through the wall, cut flat at rafter top inside;
          // above from 50 cm in front of the purlin up to the ridge
          const uS = hr / tr;
          sol = solidUnion(sol, band(side, x, x1, uEb, 0, zr(uEb), zr(0), zr(uEb) + hr, zC));
          sol = solidUnion(sol, band(side, x, x1, 0, uS, zr(0), zr(uS), zC, zC));
          uLo = rf.ties ? Math.min(uPn - 500, uTb - 100) : uPn - 500;
        }
        sol = solidUnion(sol, band(side, x, x1, uLo, uPn, zr(uLo), zr(uPn), zr(uLo) + hr, zr(uPn) + hr));
        sol = solidUnion(sol, band(side, x, x1, uPn, uSeat, zPt, zPt, zr(uPn) + hr, zr(uSeat) + hr));
        sol = solidUnion(sol, band(side, x, x1, uSeat, uR, zr(uSeat), zr(uR), zr(uSeat) + hr, zr(uR) + hr));
        for (const w of trims) {
          if (w.side === side && w.i0 < i && i < w.i1) {
            sol = solidSub(sol, band(side, x - 1, x1 + 1, w.ua - rb, w.ub + rb, zOG, zOG, zTop, zTop));
          }
        }
        rafters[side] = solidUnion(rafters[side], sol);
      });
    }
    for (const d of dormers) skin = solidSub(skin, band(d.side, d.x0, d.x1, 0, d.uK, zOG, zOG, zTop, zTop));
    skin = withoutFlues(solidSub(skin, oldCut));
    add('DACH', 'Dachhaut 36° (Lattung + Kunstschiefer)', 'roof', 'A', skin);
    const purlins: Solid = [];
    for (const [side, name] of [['S', 'Süd'], ['N', 'Nord']] as const) {
      add('STUHL', `Sparren ${name}`, 'roof', rf.tag, solidSub(rafters[side], oldCut), true);
      const purlin = band(side, 50, p.houseW - 50, uPn, uPi, zPt - rf.purlinH, zPt - rf.purlinH, zPt, zPt);
      purlins.push(...purlin);
      add('STUHL', `Mittelpfette ${name}`, 'roof', rf.tag, purlin, true);
      const uM = (uPn + uPi) / 2;
      const pb = rf.postB / 2;
      for (const x of rf.posts) {
        add('STUHL', 'Stütze', 'wall', rf.tag,
          band(side, x - pb, x + pb, uM - pb, uM + pb, zOG, zOG, zPt - rf.purlinH, zPt - rf.purlinH), true);
      }
    }
    for (const w of trims) {
      let hd: Solid = [];
      for (const [u0, u1] of [[w.ua - rb, w.ua], [w.ub, w.ub + rb]]) {
        hd = solidUnion(hd, band(w.side, w.xa, w.xb, u0, u1, zr(u0), zr(u1), zr(u0) + hr, zr(u1) + hr));
      }
      add('STUHL', 'Wechsel Sparren', 'roof', rf.tag, hd, true);
    }
    const ti = rf.ties;
    if (ti) {
      // both ends cut at the roof pitch, `play` below the rafter top; notched onto the purlins
      const zEnd = (u: number) => zr(u) + hr - ti.play / Math.cos(p.roofPitch * RAD);
      let ties: Solid = [];
      spX.forEach((x, i) => {
        const boards: [number, number][] = [];
        if (i > 0) boards.push([x - ti.b, x]); // the gable rafters have their outer side in the wall
        if (i < spX.length - 1) boards.push([x + rb, x + rb + ti.b]);
        for (const [a, b] of boards) {
          let t: Solid = [];
          for (const side of ['S', 'N'] as const) {
            t = solidUnion(t, band(side, a, b, uTb, uTt, zTb, zTb, zEnd(uTb), zTt));
            t = solidUnion(t, band(side, a, b, uTt, uR, zTb, zTb, zTt, zTt));
          }
          for (const w of trims) {
            if (w.i0 < i && i < w.i1) t = solidSub(t, box(a - 1, w.y0 - rb, zTb - 1, b + 1, w.y1 + rb, zTt + 1));
          }
          ties = [...ties, ...solidSub(t, purlins)];
        }
      });
      add('STUHL', 'Zangen', 'roof', rf.tag, ties, true);
      for (const w of trims) {
        add('STUHL', 'Wechsel Zangen', 'roof', rf.tag, [
          ...box(w.xa + ti.b, w.y0 - rb, zTb, w.xb - ti.b, w.y0, zTt),
          ...box(w.xa + ti.b, w.y1, zTb, w.xb - ti.b, w.y1 + rb, zTt)], true);
      }
    }
    for (const d of dormers) {
      const { side, x0, x1, frontT: tf } = d;
      const label = `Gaube ${side === 'N' ? 'Nord' : 'Süd'}`;
      // the boundary rafters run on under the front
      let front = solidSub(band(side, x0, x1, 0, tf, zC, zC, d.zW, d.zW), rafters[side]);
      if (d.windows.length > 0) {
        const total = d.windows.reduce((sum, [wd]) => sum + wd, 0)
          + d.windows.slice(0, -1).reduce((sum, [, gap]) => sum + gap, 0);
        let cx = x0 + rb + (x1 - x0 - 2 * rb - total) / 2;
        // timber frame: sill on the rafter stubs, plate under the dormer rafters; the openings
        // between them leave the posts standing
        const zLo = zC + d.sillH;
        const zHi = d.zW - d.plateH;
        for (const [wd, gap] of d.windows) {
          front = solidSub(front, band(side, cx, cx + wd, -10, tf + 10, zLo, zLo, zHi, zHi));
          if (d.glass) {
            const piece = (p0: number, p1: number, q0: number, q1: number, zA: number, zB: number) =>
              band(side, p0, p1, q0, q1, zA, zA, zB, zB);
            const { frame, glass } = glazedParts(piece, cx, cx + wd, zLo, zHi, tf / 2, 1);
            add('DACH', `Gaubenfensterrahmen ${wd}`, 'frame', d.tag, frame);
            add('DACH', `Gaubenfenster ${wd}`, 'glass', d.tag, glass);
          }
          cx += wd + gap;
        }
      }
      add('DACH', `${label} Front`, 'wall', d.tag, front);
      for (const [nm, x] of [['West', x0], ['Ost', x1 - rb]] as const) {
        add('DACH', `${label} Wange ${nm}`, 'wall', d.tag,
          band(side, x, x + rb, tf, d.uA, zr(tf) + hr, zr(d.uA) + hr, zd(d, tf), zd(d, d.uA)));
      }
      const ug = -d.overhang;
      const { uA: ua, uB: ub, hrg, hsg } = d;
      let ds: Solid = [];
      for (let i = d.i0; i <= d.i1; i += 1) {
        const x = spX[i];
        const xe = spX[i] + rb;
        let sol = band(side, x, xe, ug, 0, zd(d, ug), zd(d, 0), zd(d, ug) + hrg, zd(d, 0) + hrg);
        sol = solidUnion(sol, band(side, x, xe, 0, tf, d.zW, d.zW, zd(d, 0) + hrg, zd(d, tf) + hrg));
        sol = solidUnion(sol, band(side, x, xe, tf, ua, zd(d, tf), zd(d, ua), zd(d, tf) + hrg, zd(d, ua) + hrg));
        sol = solidUnion(sol, band(side, x, xe, ua, ub, zr(ua) + hr, zr(ub) + hr, zd(d, ua) + hrg, zd(d, ub) + hrg));
        ds = solidUnion(ds, sol);
      }
      add('STUHL', `${label} Sparren`, 'roof', d.tag, ds, true);
      const uk = d.uK;
      add('DACH', `${label} Dachhaut`, 'roof', d.tag,
        band(side, x0, x1, ug, uk, zd(d, ug) + hrg, zd(d, uk) + hrg, zd(d, ug) + hrg + hsg, zd(d, uk) + hrg + hsg));
    }
  }
  if (g) {
    let front = box(g.x0, 0, zOG, g.x1, 365, gtop);
    let cx = g.x0 + chW;
    for (const [wd, gap] of g.windows) {
      front = solidSub(front, box(cx, -10, zOG + 900, cx + wd, 400, zOG + 2000));
      const piece = (p0: number, p1: number, q0: number, q1: number, zA: number, zB: number) => box(p0, q0, zA, p1, q1, zB);
      const { frame, glass } = glazedParts(piece, cx, cx + wd, zOG + 900, zOG + 2000, 180, 1);
      add('DACH', `Gaubenfensterrahmen ${wd}`, 'frame', g.tag, frame);
      add('DACH', `Gaubenfenster ${wd}`, 'glass', g.tag, glass);
      cx += wd + gap;
    }
    add('DACH', 'Gaube Frontwand', 'wall', g.tag, solidSub(front, underRoof));
    for (const [name, x, t] of [['Gaube Wange West', g.x0, chW], ['Gaube Wange Ost', g.x1 - chE, chE]] as const) {
      add('DACH', name, 'wall', g.tag,
        prism(x, x + t, 0, g.depth, zOG + p.kniestock, zu(g.depth), gtop + 50, gtop + 50));
    }
    add('DACH', 'Gaubendach', 'roof', 'C', box(g.x0 - 200, -300, gtop + 50, g.x1 + 200, g.depth + 200, gtop + 250));
  }
  /** the Spitzboden floor left out over the rooms open to the roof */
  const openRects = rf?.openCeiling ?? [];
  const withoutOpen = (s: Solid, z0: number, z1: number) =>
    openRects.reduce((acc, r) => solidSub(acc, box(r[0], r[1], z0 - 1, r[2], r[3], z1 + 1)), s);
  if (rf?.ties) {
    // boards on the ties between the purlins, insulation between the ties, the lining under
    // them from slope to slope; the trimmers leave their opening
    const ti = rf.ties;
    const y0 = p.tOut + uPi;
    const y1 = p.houseD - p.tOut - uPi;
    let deck = box(p.tOut, y0, zTt, p.houseW - p.tOut, y1, zTt + ti.deck);
    for (const w of trims) deck = solidSub(deck, box(w.xa + ti.b, w.y0, zTt - 1, w.xb - ti.b, w.y1, zTt + ti.deck + 1));
    add('DG', 'Spitzboden Bretter', 'slab', rf.tag, withoutFlues(withoutOpen(deck, zTt, zTt + ti.deck)));
    if (ti.insulation) {
      let ins = box(p.tOut, y0, zTb, p.houseW - p.tOut, y1, zTt);
      for (const x of spX) ins = solidSub(ins, box(x - ti.b, y0 - 1, zTb - 1, x + rb + ti.b, y1 + 1, zTt + 1));
      for (const w of trims) ins = solidSub(ins, box(w.xa + ti.b, w.y0 - rb, zTb - 1, w.xb - ti.b, w.y1 + rb, zTt + 1));
      add('DG', 'Dämmung zwischen den Zangen', 'slab', rf.tag, withoutFlues(withoutOpen(ins, zTb, zTt)));
    }
    if (ti.lining > 0) {
      const uF = (zCeil - zK) / tr; // where the ceiling meets the underside of the rafters
      let lining = box(p.tOut, p.tOut + uF, zCeil, p.houseW - p.tOut, p.houseD - p.tOut - uF, zTb);
      for (const w of trims) lining = solidSub(lining, box(w.xa + ti.b, w.y0, zCeil - 1, w.xb - ti.b, w.y1, zTb + 1));
      add('DG', 'Gipskarton unter den Zangen', 'slab', rf.tag, withoutFlues(withoutOpen(lining, zCeil, zTb)));
    }
  } else if (rf) {
    // between the purlins
    add('DG', 'Holzbalkendecke Spitzboden', 'slab', 'B', withoutFlues(withoutOpen(
      box(p.tOut, p.tOut + uPi, p.ogCeil, p.houseW - p.tOut, p.houseD - p.tOut - uPi, p.ogCeil + 200),
      p.ogCeil, p.ogCeil + 200)));
  } else {
    const ys = p.tOut + (p.ogCeil - (zOG + p.kniestock)) / tanRoof() + 100;
    add('DG', 'Holzbalkendecke Spitzboden', 'slab', 'B',
      withoutFlues(box(p.tOut, ys, p.ogCeil, p.houseW - p.tOut, p.houseD - ys, p.ogCeil + 200)));
  }
  if (rf && (rf.cladding ?? 0) > 0) {
    // plasterboard under the rafters, insulation between them: from the eave wall up to the
    // purlins, over the open rooms on to the ridge - 200 mm beyond their edges, over the walls
    // around them; dormers, trimmers, purlins and chimneys stay free
    const ct = rf.cladding ?? 0;
    const zTop = zr(uR) + dzT + 1000;
    const yIn = p.houseD - p.tOut;
    const sheet = (side: 'N' | 'S', x0: number, x1: number, ua: number, ub: number) =>
      band(side, x0, x1, ua, ub, zr(ua) - ct, zr(ub) - ct, zr(ua), zr(ub));
    let clad: Solid = [];
    for (const side of ['S', 'N'] as const) {
      clad = solidUnion(clad, sheet(side, p.tOut, p.houseW - p.tOut, 0, uPn));
      for (const r of openRects) {
        const [ra, rz] = side === 'S' ? [r[1] - p.tOut, r[3] - p.tOut] : [yIn - r[3], yIn - r[1]];
        const ua = Math.max(0, ra - 200);
        const ub = Math.min(uR, rz + 200);
        if (ua < ub) {
          clad = solidUnion(clad, sheet(side, Math.max(p.tOut, r[0] - 200), Math.min(p.houseW - p.tOut, r[2] + 200), ua, ub));
        }
      }
    }
    // in a dormer: under its rafters from the front to where the trimmed rafters start again,
    // there a plumb face down to the sheet under the main rafters. The rafter stubs under the
    // front (cut level with zC, ending where their underside reaches it) stay boxed in by the
    // sheet below and a board on top; the boundary rafters get a board on their inner face.
    const uLo = rf.ties ? Math.min(uPn - 500, uTb - 100) : uPn - 500;
    const uS = hr / tr;
    for (const d of dormers) {
      const [xa, xb] = [d.x0 + rb, d.x1 - rb];
      const u1 = Math.min(uLo, d.uA);
      const tf = d.frontT;
      clad = solidSub(clad, band(d.side, xa, xb, uS, u1, zOG, zOG, zTop, zTop));
      clad = solidUnion(clad, band(d.side, xa, xb, tf, uS, zC, zC, zC + ct, zC + ct));
      clad = solidUnion(clad, band(d.side, xa, xb, tf, u1, zd(d, tf) - ct, zd(d, u1) - ct, zd(d, tf), zd(d, u1)));
      // plumb board in front of the rafter ends at u1, not in their plane
      clad = solidUnion(clad, band(d.side, xa, xb, u1 - ct, u1, zr(u1 - ct) - ct, zr(u1) - ct, zd(d, u1) - ct, zd(d, u1) - ct));
      for (const [s0, s1] of [[xa, xa + ct], [xb - ct, xb]]) {
        clad = solidUnion(clad, band(d.side, s0, s1, tf, u1, zr(tf) - ct, zr(u1) - ct, zr(tf) + hr, zr(u1) + hr));
      }
    }
    for (const w of trims) clad = solidSub(clad, band(w.side, w.xa, w.xb, w.ua, w.ub, zOG, zOG, zTop, zTop));
    add('DG', 'Gipskarton unter den Sparren', 'slab', rf.tag, withoutFlues(solidSub(clad, purlinCut)));
  }
  // the heads start where the OG walls end - the chimney below them is walls
  (src.chimneys ?? []).forEach((c, i) => add('DACH', c.name, 'wall', c.tag, solidSub(flues[i], underRoofG)));

  // ------------------------------------------------------------------ Garage
  const gar = src.garage;
  const done: Solid[] = [];
  for (const w of byPriority(src.walls.filter((x) => x.floor === 'GAR'))) {
    let s = wallSolid(w, gar.z0, garageRoofZ((w.y0 + w.y1) / 2));
    for (const d of done) s = solidSub(s, d);
    add('GAR', w.name, 'wall', w.tag, s, w.tragend ?? true);
    done.push(s);
    for (const [name, kind, tag, panel] of panels(w, gar.z0)) add('GAR', name, kind, tag, panel);
  }
  const gy0 = gar.y[0] - 300;
  const gy1 = gar.y[1] + 300;
  add('GAR', 'Garagendach (4 %, Lagenpappe)', 'roof', 'B',
    prism(gar.x[0] - 300, 0, gy0, gy1, garageRoofZ(gy0), garageRoofZ(gy1), garageRoofZ(gy0) + 220, garageRoofZ(gy1) + 220));
  add('GAR', 'Garagenboden', 'slab', 'B', box(gar.x[0], gar.y[0], gar.z0 - 160, gar.x[1], gar.y[1], gar.z0));
  add('GAR', 'Vordach Garagen (8000×2500)', 'roof', 'A',
    box(gar.x[0], gar.y[0] - 2500, gar.z0 + gar.hFront, gar.x[0] + 8000, gar.y[0], gar.z0 + gar.hFront + 200));

  return {
    prims: parts,
    meta: {
      variant: src.variant,
      version: options.version,
      generatedAt: options.generatedAt,
      note: options.note,
      house_w: p.houseW,
      house_d: p.houseD,
      ridge: zu(ridge),
      source: 'app',
    },
  };
}
