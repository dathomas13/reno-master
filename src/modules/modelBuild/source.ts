/**
 * The house file - format reno-haus/1, the one source of the 3D model.
 *
 * Documented for humans and other tools in tools/model/ANLEITUNG-EXTERN.md. The Python
 * scripts read the same file (tools/model/hausdatei.py). parseSource turns text into a
 * checked document or into a list of German messages that name the exact place
 * ("Wand eg-flur-bad (walls[12]), Öffnung 2: …"), because the person reading them edited
 * the file by hand or through another AI and has to find the spot.
 */

export const SOURCE_FORMAT = 'reno-haus/1';

/** Bestand, the current state of the works, Plan */
export type HouseVariant = 'ist' | 'aktuell' | 'soll';
export const HOUSE_VARIANTS: HouseVariant[] = ['ist', 'aktuell', 'soll'];

export type Floor = 'KG' | 'EG' | 'OG' | 'GAR';
export type Tag = 'A' | 'B' | 'C';
export type OpeningKind = 'window' | 'door' | 'passage';
export type Compass = 'N' | 'S' | 'W' | 'E';

export const FLOORS: Floor[] = ['KG', 'EG', 'OG', 'GAR'];

export interface SourceOpening {
  kind: OpeningKind;
  /** absolute coordinate along the wall: x for an east-west wall, y for a north-south one */
  from: number;
  to: number;
  /** above the floor of the storey */
  sill: number;
  height: number;
  tag: Tag;
  /**
   * window only: a deep frame lining the hole (a window seat) - boards t thick, reaching
   * out beyond the outer wall face and in beyond the inner one (outer = away from the
   * middle of the house); the pane sits near its outer end
   */
  frame?: { t: number; out: number; in: number };
  /**
   * door only: a sliding door instead of a hinged one - the leaf runs on the `face` side of
   * the wall and opens towards `open` (W/E along an east-west wall, S/N along a north-south
   * one; `face` the other pair). With `split` (absolute, like from/to) two leaves meet there
   * instead: the one before it opens towards the start of the wall, the one after it
   * towards the end, and `open` is left out.
   */
  slide?: { open?: Compass; face: Compass; split?: number };
  /** door only: false for a hole without a leaf (a breakthrough with a lintel) */
  leaf?: boolean;
  /** door only: a glazed leaf in a frame, like a window (a balcony or terrace door) */
  glass?: boolean;
  /** window or glass door: the number of leaves side by side, with a post between them */
  wings?: number;
  note?: string;
}

export interface SourceWall {
  id: string;
  floor: Floor;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  tag: Tag;
  /** optional override; otherwise a wall of 240 mm or more counts as load bearing */
  tragend?: boolean;
  /** optional height above the floor, for low walls (light well, outside stairs); at most the storey */
  h?: number;
  note?: string;
  openings?: SourceOpening[];
}

export interface SourceStair {
  name: string;
  x0: number;
  y0: number;
  width: number;
  steps: number;
  rise: number;
  run: number;
  z0: number;
  direction: '+x' | '-x' | '+y' | '-y';
  tag: Tag;
  /** optional: open flight of loose boards instead of solid steps (ANLEITUNG-EXTERN.md) */
  open?: SourceOpenStair;
}

/** Sides are seen walking up the flight. */
export type StairSide = 'left' | 'right';

export interface SourceOpenStair {
  /** board thickness of each tread */
  tread: number;
  /** how far each board reaches under the one above (default 0) - the rods pass through both there */
  nosing?: number;
  /**
   * hanging rods, one at each overlap of two boards: from the ceiling (in the stairwell up to top)
   * down through the upper board onto the lower one; the first one reaches the floor
   */
  rods?: { side: StairSide; size: number; inset: number; top: number };
  /** sloped handrail, h above the nosing line, from step `from` to step `to` (0-based) */
  handrail?: { side: StairSide; h: number; b: number; t: number; gap: number; from?: number; to?: number };
}

export interface SourceLanding { name: string; x0: number; y0: number; x1: number; y1: number; z: number; tag: Tag }
export interface SourceSlabExtra {
  floor: Floor; name: string; x0: number; y0: number; x1: number; y1: number; z0: number; tag: Tag;
}
export interface SourceParapet { x0: number; y0: number; x1: number; y1: number; h: number; tag: Tag }

export interface SourceRoom {
  id: string;
  name: string;
  floor: Floor;
  rects: [number, number, number, number][];
  note?: string;
}

export interface HouseParams {
  houseW: number;
  houseD: number;
  tOut: number;
  slab: number;
  storey: number;
  kniestock: number;
  roofPitch: number;
  roofOverhang: number;
  roofT: number;
  ogCeil: number;
  yVor: number;
}

export interface HouseSource {
  format: typeof SOURCE_FORMAT;
  variant: HouseVariant;
  version: string;
  note: string;
  info?: string[];
  params: HouseParams;
  walls: SourceWall[];
  stairs: SourceStair[];
  landings: SourceLanding[];
  slabOpenings: Partial<Record<'EG' | 'OG', [number, number, number, number]>>;
  slabExtras: SourceSlabExtra[];
  loggiaParapets: SourceParapet[];
  /** the old flat dormer on the south side - absent once a roof frame carries dormers */
  gaube?: {
    x0: number; x1: number; depth: number; wallH: number;
    windows: [number, number][]; cheek: [number, number]; tag: Tag;
  };
  /**
   * optional timber roof frame: `rafters` rafters `rafterB` × `rafterH`, evenly between the
   * gable walls, a middle purlin per side whose top is the top of the Spitzboden ceiling,
   * posts under the purlins at the given x.
   *
   * `ties`: a pair of boards `b` × `h` on both sides of every rafter from rafter to rafter
   * under the purlins, notched `notch` deep onto their underside, the ends cut at the roof
   * pitch `play` below the rafter top; the Spitzboden floor is then boards `deck` thick on
   * the ties instead of the ceiling slab, optionally with insulation between the ties and a
   * `lining` (plasterboard, 0 = none) under them.
   *
   * `trimmers`: openings in the roof over plan y `y[0]`…`y[1]` (on one side of the ridge)
   * between rafters `rafters[0]` and `rafters[1]` (counted from 1) - the rafters in
   * between are cut and carried by a header on either side, and so are the ties
   *
   * `cladding`: plasterboard this thick under the rafters (insulation between them), from the
   * eave wall up to the purlins, so the rafters are hidden from the OG; 0 = none.
   *
   * `openCeiling`: plan rectangles [x0, y0, x1, y1] (inner faces of a room) without the
   * Spitzboden floor - the room is open up to the roof, the cladding runs on to the ridge
   * there and the inner walls around it go up to the roof
   */
  roofFrame?: {
    rafters: number; rafterB: number; rafterH: number; purlinB: number; purlinH: number;
    posts: number[]; postB: number; tag: Tag;
    ties?: { b: number; h: number; notch: number; play: number; deck: number; insulation: boolean; lining: number };
    trimmers?: { rafters: [number, number]; y: [number, number] }[];
    cladding?: number;
    openCeiling?: [number, number, number, number][];
  };
  /**
   * shed dormers over rafters `rafters[0]`…`rafters[1]` (counted from 1, from the west),
   * front `frontT` thick right behind the eave wall, `frontH` clear height above the rafter
   * top there, roof at `pitch` degrees resting on the main rafters, `overhang` beyond the
   * front; the front is a timber frame - sill `sillH` on the rafter stubs, plate `plateH`
   * under the dormer rafters - and its openings [width, post after] are centred, glazed
   * unless `glass` is false
   */
  dormers?: {
    side: 'N' | 'S'; rafters: [number, number]; frontH: number; frontT: number; pitch: number;
    overhang: number; windows: [number, number][]; sillH: number; plateH: number; glass: boolean; tag: Tag;
  }[];
  /**
   * chimney heads: the part of a chimney above the OG, from where the OG walls end up
   * through the Spitzboden and the roof skin to `above` mm over the top of the ridge. The
   * chimney below is drawn as walls on each floor (name "Kamin …"); the rafters and ties
   * it passes are opened with a trimmer
   */
  chimneys?: { name: string; x0: number; y0: number; x1: number; y1: number; above: number; tag: Tag }[];
  balkon: { x0: number; x1: number; y0: number; y1: number; tag: Tag };
  garage: { x: [number, number]; y: [number, number]; z0: number; hFront: number; hBack: number };
  rooms: SourceRoom[];
  /**
   * Soll only: every Ist room id -> the Soll room id it becomes (merges point several
   * old ids at one new one). Read forward only, see src/data/roomNaming.ts.
   */
  roomMap?: Record<string, string>;
}

export type ParseResult =
  /** raw: the file as read, with keys and extra fields untouched - what gets stored again */
  | { ok: true; source: HouseSource; raw: Record<string, unknown> }
  | { ok: false; errors: string[] };

const PARAM_KEYS: (keyof HouseParams)[] = [
  'houseW', 'houseD', 'tOut', 'slab', 'storey', 'kniestock', 'roofPitch', 'roofOverhang', 'roofT',
  'ogCeil', 'yVor',
];

/** A wall runs along its longer side; a square one counts as east-west. */
/**
 * the leaves of a sliding door as [start, end, direction] along the wall, in absolute
 * coordinates: one leaf opening towards `open`, or two meeting at `split` - the one before
 * it opening towards the start of the wall (-1), the one after it towards the end (+1)
 */
export function slideLeaves(o: SourceOpening): [number, number, number][] {
  const sl = o.slide!;
  if (sl.split !== undefined) return [[o.from, sl.split, -1], [sl.split, o.to, 1]];
  return [[o.from, o.to, sl.open === 'E' || sl.open === 'N' ? 1 : -1]];
}

export function alongX(w: { x0: number; y0: number; x1: number; y1: number }): boolean {
  return (w.x1 - w.x0) >= (w.y1 - w.y0);
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Reads and checks a house file.
 *
 * Only the structure is checked here - numbers where numbers belong, known floors and
 * kinds, x0 < x1. Whether the house makes sense (openings inside their wall, rooms not cut
 * by a wall) is checkSource's job in checks.ts, which runs on the parsed document.
 */
export function parseSource(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    return { ok: false, errors: [`Die Datei ist kein gültiges JSON. ${detail}`.trim()] };
  }
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Die Datei enthält kein JSON-Objekt.'] };
  if (raw.format !== SOURCE_FORMAT) {
    return {
      ok: false,
      errors: [`Das ist keine Hausdatei (format ist ${JSON.stringify(raw.format)}, erwartet "${SOURCE_FORMAT}").`],
    };
  }
  if (!HOUSE_VARIANTS.includes(raw.variant as HouseVariant)) errors.push('variant muss "ist", "aktuell" oder "soll" sein.');
  if (typeof raw.version !== 'string') errors.push('version fehlt.');

  const num = (v: unknown, where: string): number => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      errors.push(`${where}: Zahl erwartet, gefunden ${JSON.stringify(v)}.`);
      return 0;
    }
    return v;
  };
  const tag = (v: unknown, where: string): Tag => {
    if (v === undefined) return 'C';
    if (v !== 'A' && v !== 'B' && v !== 'C') errors.push(`${where}: tag muss A, B oder C sein.`);
    return v as Tag;
  };
  const floor = (v: unknown, where: string): Floor => {
    if (!FLOORS.includes(v as Floor)) errors.push(`${where}: floor muss KG, EG, OG oder GAR sein.`);
    return v as Floor;
  };
  const list = (v: unknown, where: string): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      errors.push(`${where}: Liste erwartet.`);
      return [];
    }
    return v;
  };
  const rect = (v: unknown, where: string): [number, number, number, number] => {
    if (!Array.isArray(v) || v.length !== 4) {
      errors.push(`${where}: [x0, y0, x1, y1] erwartet.`);
      return [0, 0, 0, 0];
    }
    const r = v.map((x, i) => num(x, `${where}[${i}]`)) as [number, number, number, number];
    if (!(r[0] < r[2] && r[1] < r[3])) errors.push(`${where}: es muss x0 < x1 und y0 < y1 gelten.`);
    return r;
  };

  const paramsRaw = isObj(raw.params) ? raw.params : (errors.push('params fehlt.'), {});
  const params = {} as HouseParams;
  for (const key of PARAM_KEYS) params[key] = num(paramsRaw[key], `params.${key}`);

  const wallIds = new Set<string>();
  const wallNames = new Set<string>();
  const walls: SourceWall[] = list(raw.walls, 'walls').map((entry, i) => {
    const w = isObj(entry) ? entry : {};
    const label = `Wand ${typeof w.id === 'string' ? w.id : ''} (walls[${i}])`.replace('  ', ' ');
    if (typeof w.id !== 'string' || !w.id) errors.push(`walls[${i}]: id fehlt.`);
    else if (wallIds.has(w.id)) errors.push(`${label}: id kommt doppelt vor.`);
    wallIds.add(String(w.id));
    if (typeof w.name !== 'string' || !w.name) errors.push(`${label}: name fehlt.`);
    const wall: SourceWall = {
      id: String(w.id ?? ''),
      floor: floor(w.floor, label),
      name: String(w.name ?? ''),
      x0: num(w.x0, `${label}.x0`),
      y0: num(w.y0, `${label}.y0`),
      x1: num(w.x1, `${label}.x1`),
      y1: num(w.y1, `${label}.y1`),
      tag: tag(w.tag, label),
    };
    // openings are matched to their wall by floor and name in the Python scripts
    const nameKey = `${wall.floor}|${wall.name}`;
    if (wallNames.has(nameKey)) errors.push(`${label}: Name „${wall.name}“ gibt es im ${wall.floor} schon.`);
    wallNames.add(nameKey);
    if (!(wall.x0 < wall.x1 && wall.y0 < wall.y1)) errors.push(`${label}: es muss x0 < x1 und y0 < y1 gelten.`);
    if (w.tragend !== undefined) {
      if (typeof w.tragend !== 'boolean') errors.push(`${label}: tragend muss true oder false sein.`);
      else wall.tragend = w.tragend;
    }
    if (w.h !== undefined) {
      wall.h = num(w.h, `${label}.h`);
      if (!(wall.h > 0)) errors.push(`${label}: h muss größer als 0 sein.`);
    }
    if (typeof w.note === 'string') wall.note = w.note;
    const openings = list(w.openings, `${label}.openings`).map((item, k) => {
      const o = isObj(item) ? item : {};
      const where = `${label}, Öffnung ${k + 1}`;
      if (o.kind !== 'window' && o.kind !== 'door' && o.kind !== 'passage') {
        errors.push(`${where}: kind muss window, door oder passage sein.`);
      }
      const opening: SourceOpening = {
        kind: o.kind as OpeningKind,
        from: num(o.from, `${where}.from`),
        to: num(o.to, `${where}.to`),
        sill: o.sill === undefined ? 0 : num(o.sill, `${where}.sill`),
        height: o.kind === 'passage' && o.height === undefined ? 0 : num(o.height, `${where}.height`),
        tag: tag(o.tag, where),
      };
      if (o.frame !== undefined) {
        const f = isObj(o.frame) ? o.frame : {};
        if (!isObj(o.frame)) errors.push(`${where}.frame: Objekt mit t, out und in erwartet.`);
        opening.frame = {
          t: num(f.t, `${where}.frame.t`),
          out: f.out === undefined ? 0 : num(f.out, `${where}.frame.out`),
          in: f.in === undefined ? 0 : num(f.in, `${where}.frame.in`),
        };
      }
      if (o.slide !== undefined) {
        const sl = isObj(o.slide) ? o.slide : {};
        if (!isObj(o.slide)) errors.push(`${where}.slide: Objekt mit open und face erwartet.`);
        const compass = (v: unknown, key: string): Compass => {
          if (v !== 'N' && v !== 'S' && v !== 'W' && v !== 'E') errors.push(`${where}.slide.${key}: N, S, W oder E erwartet.`);
          return v as Compass;
        };
        if (sl.split !== undefined) {
          if (sl.open !== undefined) errors.push(`${where}.slide: entweder open oder split, nicht beides.`);
          opening.slide = { face: compass(sl.face, 'face'), split: num(sl.split, `${where}.slide.split`) };
        } else {
          opening.slide = { open: compass(sl.open, 'open'), face: compass(sl.face, 'face') };
        }
      }
      if (o.leaf !== undefined) {
        if (typeof o.leaf !== 'boolean') errors.push(`${where}.leaf: true oder false erwartet.`);
        else opening.leaf = o.leaf;
      }
      if (o.glass !== undefined) {
        if (typeof o.glass !== 'boolean') errors.push(`${where}.glass: true oder false erwartet.`);
        else opening.glass = o.glass;
      }
      if (o.wings !== undefined) {
        const wings = num(o.wings, `${where}.wings`);
        if (!Number.isInteger(wings) || wings < 1 || wings > 6) errors.push(`${where}.wings: ganze Zahl von 1 bis 6 erwartet.`);
        opening.wings = wings;
      }
      if (typeof o.note === 'string') opening.note = o.note;
      return opening;
    });
    if (openings.length > 0) wall.openings = openings;
    return wall;
  });

  const direction = (v: unknown, where: string) => {
    if (v !== '+x' && v !== '-x' && v !== '+y' && v !== '-y') errors.push(`${where}: direction muss +x, -x, +y oder -y sein.`);
    return v as SourceStair['direction'];
  };
  const side = (v: unknown, where: string): StairSide => {
    if (v !== 'left' && v !== 'right') errors.push(`${where}: left oder right erwartet.`);
    return v as StairSide;
  };
  const openStair = (v: unknown, where: string): SourceOpenStair => {
    const o = isObj(v) ? v : (errors.push(`${where}: Objekt erwartet.`), {} as Obj);
    const out: SourceOpenStair = { tread: num(o.tread, `${where}.tread`) };
    if (o.nosing !== undefined) out.nosing = num(o.nosing, `${where}.nosing`);
    if (o.rods !== undefined) {
      const r = isObj(o.rods) ? o.rods : (errors.push(`${where}.rods: Objekt erwartet.`), {} as Obj);
      out.rods = {
        side: side(r.side, `${where}.rods.side`), size: num(r.size, `${where}.rods.size`),
        inset: num(r.inset, `${where}.rods.inset`), top: num(r.top, `${where}.rods.top`),
      };
    }
    if (o.handrail !== undefined) {
      const h = isObj(o.handrail) ? o.handrail : (errors.push(`${where}.handrail: Objekt erwartet.`), {} as Obj);
      out.handrail = {
        side: side(h.side, `${where}.handrail.side`), h: num(h.h, `${where}.handrail.h`),
        b: num(h.b, `${where}.handrail.b`), t: num(h.t, `${where}.handrail.t`), gap: num(h.gap, `${where}.handrail.gap`),
      };
      if (h.from !== undefined) out.handrail.from = num(h.from, `${where}.handrail.from`);
      if (h.to !== undefined) out.handrail.to = num(h.to, `${where}.handrail.to`);
    }
    return out;
  };
  const stairs: SourceStair[] = list(raw.stairs, 'stairs').map((entry, i) => {
    const s = isObj(entry) ? entry : {};
    const where = `stairs[${i}]`;
    const steps = num(s.steps, `${where}.steps`);
    if (!Number.isInteger(steps) || steps < 1) errors.push(`${where}.steps: ganze Zahl ab 1 erwartet.`);
    return {
      name: String(s.name ?? `Treppe ${i + 1}`),
      x0: num(s.x0, `${where}.x0`), y0: num(s.y0, `${where}.y0`), width: num(s.width, `${where}.width`),
      steps, rise: num(s.rise, `${where}.rise`), run: num(s.run, `${where}.run`), z0: num(s.z0, `${where}.z0`),
      direction: direction(s.direction, where), tag: tag(s.tag, where),
      ...(s.open !== undefined ? { open: openStair(s.open, `${where}.open`) } : {}),
    };
  });
  const landings: SourceLanding[] = list(raw.landings, 'landings').map((entry, i) => {
    const s = isObj(entry) ? entry : {};
    const where = `landings[${i}]`;
    return {
      name: String(s.name ?? 'Podest'), x0: num(s.x0, `${where}.x0`), y0: num(s.y0, `${where}.y0`),
      x1: num(s.x1, `${where}.x1`), y1: num(s.y1, `${where}.y1`), z: num(s.z, `${where}.z`), tag: tag(s.tag, where),
    };
  });
  const slabOpenings: HouseSource['slabOpenings'] = {};
  if (raw.slabOpenings !== undefined) {
    if (!isObj(raw.slabOpenings)) errors.push('slabOpenings: Objekt erwartet.');
    else {
      for (const [key, value] of Object.entries(raw.slabOpenings)) {
        if (key !== 'EG' && key !== 'OG') errors.push(`slabOpenings.${key}: nur EG und OG möglich.`);
        else slabOpenings[key] = rect(value, `slabOpenings.${key}`);
      }
    }
  }
  const slabExtras: SourceSlabExtra[] = list(raw.slabExtras, 'slabExtras').map((entry, i) => {
    const s = isObj(entry) ? entry : {};
    const where = `slabExtras[${i}]`;
    return {
      floor: floor(s.floor, where), name: String(s.name ?? 'Deckenstück'),
      x0: num(s.x0, `${where}.x0`), y0: num(s.y0, `${where}.y0`), x1: num(s.x1, `${where}.x1`),
      y1: num(s.y1, `${where}.y1`), z0: num(s.z0, `${where}.z0`), tag: tag(s.tag, where),
    };
  });
  const loggiaParapets: SourceParapet[] = list(raw.loggiaParapets, 'loggiaParapets').map((entry, i) => {
    const s = isObj(entry) ? entry : {};
    const where = `loggiaParapets[${i}]`;
    return {
      x0: num(s.x0, `${where}.x0`), y0: num(s.y0, `${where}.y0`), x1: num(s.x1, `${where}.x1`),
      y1: num(s.y1, `${where}.y1`), h: num(s.h, `${where}.h`), tag: tag(s.tag, where),
    };
  });

  const pair = (v: unknown, where: string): [number, number] => {
    if (!Array.isArray(v) || v.length !== 2) {
      errors.push(`${where}: [a, b] erwartet.`);
      return [0, 0];
    }
    return [num(v[0], `${where}[0]`), num(v[1], `${where}[1]`)];
  };
  let gaube: HouseSource['gaube'];
  if (raw.gaube !== undefined) {
    const g = isObj(raw.gaube) ? raw.gaube : (errors.push('gaube: Objekt erwartet.'), {});
    gaube = {
      x0: num(g.x0, 'gaube.x0'), x1: num(g.x1, 'gaube.x1'), depth: num(g.depth, 'gaube.depth'),
      wallH: num(g.wallH, 'gaube.wallH'),
      windows: list(g.windows, 'gaube.windows').map((w, i) => pair(w, `gaube.windows[${i}]`)),
      cheek: g.cheek === undefined ? [120, 120] : pair(g.cheek, 'gaube.cheek'),
      tag: tag(g.tag, 'gaube'),
    };
  }
  let roofFrame: HouseSource['roofFrame'];
  if (raw.roofFrame !== undefined) {
    const f = isObj(raw.roofFrame) ? raw.roofFrame : (errors.push('roofFrame: Objekt erwartet.'), {});
    roofFrame = {
      rafters: num(f.rafters, 'roofFrame.rafters'), rafterB: num(f.rafterB, 'roofFrame.rafterB'),
      rafterH: num(f.rafterH, 'roofFrame.rafterH'), purlinB: num(f.purlinB, 'roofFrame.purlinB'),
      purlinH: num(f.purlinH, 'roofFrame.purlinH'),
      posts: list(f.posts, 'roofFrame.posts').map((x, i) => num(x, `roofFrame.posts[${i}]`)),
      postB: f.postB === undefined ? 140 : num(f.postB, 'roofFrame.postB'),
      tag: f.tag === undefined ? 'B' : tag(f.tag, 'roofFrame'),
    };
    if (f.ties !== undefined) {
      const t = isObj(f.ties) ? f.ties : (errors.push('roofFrame.ties: Objekt erwartet.'), {});
      const opt = (v: unknown, fallback: number, where: string) => (v === undefined ? fallback : num(v, where));
      if (t.insulation !== undefined && typeof t.insulation !== 'boolean') {
        errors.push('roofFrame.ties.insulation: true oder false erwartet.');
      }
      roofFrame.ties = {
        b: opt(t.b, 50, 'roofFrame.ties.b'), h: opt(t.h, 160, 'roofFrame.ties.h'),
        notch: opt(t.notch, 40, 'roofFrame.ties.notch'), play: opt(t.play, 20, 'roofFrame.ties.play'),
        deck: opt(t.deck, 24, 'roofFrame.ties.deck'), insulation: t.insulation === true,
        lining: opt(t.lining, 0, 'roofFrame.ties.lining'),
      };
    }
    if (f.trimmers !== undefined) {
      roofFrame.trimmers = list(f.trimmers, 'roofFrame.trimmers').map((entry, i) => {
        const t = isObj(entry) ? entry : {};
        const where = `roofFrame.trimmers[${i}]`;
        return { rafters: pair(t.rafters, `${where}.rafters`), y: pair(t.y, `${where}.y`) };
      });
    }
    if (f.cladding !== undefined) roofFrame.cladding = num(f.cladding, 'roofFrame.cladding');
    if (f.openCeiling !== undefined) {
      roofFrame.openCeiling = list(f.openCeiling, 'roofFrame.openCeiling')
        .map((r, i) => rect(r, `roofFrame.openCeiling[${i}]`));
    }
  }
  const dormers: NonNullable<HouseSource['dormers']> = list(raw.dormers, 'dormers').map((entry, i) => {
    const d = isObj(entry) ? entry : {};
    const where = `dormers[${i}]`;
    if (d.side !== 'N' && d.side !== 'S') errors.push(`${where}.side: "N" oder "S" erwartet.`);
    if (d.glass !== undefined && typeof d.glass !== 'boolean') errors.push(`${where}.glass: true oder false erwartet.`);
    return {
      side: d.side as 'N' | 'S', rafters: pair(d.rafters, `${where}.rafters`),
      frontH: num(d.frontH, `${where}.frontH`),
      frontT: d.frontT === undefined ? 200 : num(d.frontT, `${where}.frontT`),
      pitch: num(d.pitch, `${where}.pitch`),
      overhang: d.overhang === undefined ? 0 : num(d.overhang, `${where}.overhang`),
      windows: list(d.windows, `${where}.windows`).map((w, k) => pair(w, `${where}.windows[${k}]`)),
      sillH: d.sillH === undefined ? 120 : num(d.sillH, `${where}.sillH`),
      plateH: d.plateH === undefined ? 120 : num(d.plateH, `${where}.plateH`),
      glass: d.glass === undefined ? true : d.glass === true,
      tag: tag(d.tag, where),
    };
  });
  const chimneys: NonNullable<HouseSource['chimneys']> = list(raw.chimneys, 'chimneys').map((entry, i) => {
    const c = isObj(entry) ? entry : {};
    const where = `chimneys[${i}]`;
    const chimney = {
      name: String(c.name ?? 'Kaminkopf'),
      x0: num(c.x0, `${where}.x0`), y0: num(c.y0, `${where}.y0`), x1: num(c.x1, `${where}.x1`),
      y1: num(c.y1, `${where}.y1`), above: num(c.above, `${where}.above`), tag: tag(c.tag, where),
    };
    if (!(chimney.x0 < chimney.x1 && chimney.y0 < chimney.y1)) errors.push(`${where}: es muss x0 < x1 und y0 < y1 gelten.`);
    return chimney;
  });
  const b = isObj(raw.balkon) ? raw.balkon : (errors.push('balkon fehlt.'), {});
  const balkon: HouseSource['balkon'] = {
    x0: num(b.x0, 'balkon.x0'), x1: num(b.x1, 'balkon.x1'), y0: num(b.y0, 'balkon.y0'),
    y1: num(b.y1, 'balkon.y1'), tag: tag(b.tag, 'balkon'),
  };
  const gr = isObj(raw.garage) ? raw.garage : (errors.push('garage fehlt.'), {});
  const garage: HouseSource['garage'] = {
    x: pair(gr.x, 'garage.x'), y: pair(gr.y, 'garage.y'), z0: num(gr.z0, 'garage.z0'),
    hFront: num(gr.hFront, 'garage.hFront'), hBack: num(gr.hBack, 'garage.hBack'),
  };

  const roomIds = new Set<string>();
  const rooms: SourceRoom[] = list(raw.rooms, 'rooms').map((entry, i) => {
    const r = isObj(entry) ? entry : {};
    const where = `Raum ${typeof r.id === 'string' ? r.id : ''} (rooms[${i}])`.replace('  ', ' ');
    if (typeof r.id !== 'string' || !r.id) errors.push(`rooms[${i}]: id fehlt.`);
    else if (roomIds.has(r.id)) errors.push(`${where}: id kommt doppelt vor.`);
    roomIds.add(String(r.id));
    if (typeof r.name !== 'string' || !r.name) errors.push(`${where}: name fehlt.`);
    // no rectangles is allowed: a planned room whose walls are not drawn yet still
    // collects entries, it is just not drawn in 3D and in the plans
    const rects = list(r.rects, `${where}.rects`).map((x, k) => rect(x, `${where}.rects[${k}]`));
    const room: SourceRoom = {
      id: String(r.id ?? ''), name: String(r.name ?? ''), floor: floor(r.floor, where), rects,
    };
    if (typeof r.note === 'string') room.note = r.note;
    return room;
  });

  let roomMap: Record<string, string> | undefined;
  if (raw.roomMap !== undefined) {
    if (!isObj(raw.roomMap)) errors.push('roomMap: Objekt { "ist-id": "soll-id" } erwartet.');
    else {
      roomMap = {};
      for (const [from, to] of Object.entries(raw.roomMap)) {
        if (typeof to !== 'string' || !to) errors.push(`roomMap.${from}: Ziel-id erwartet.`);
        else roomMap[from] = to;
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  const source: HouseSource = {
    format: SOURCE_FORMAT,
    variant: raw.variant as HouseVariant,
    version: String(raw.version),
    note: typeof raw.note === 'string' ? raw.note : '',
    ...(Array.isArray(raw.info) ? { info: raw.info.map(String) } : {}),
    params,
    walls,
    stairs,
    landings,
    slabOpenings,
    slabExtras,
    loggiaParapets,
    ...(gaube ? { gaube } : {}),
    ...(roofFrame ? { roofFrame } : {}),
    ...(dormers.length > 0 ? { dormers } : {}),
    ...(chimneys.length > 0 ? { chimneys } : {}),
    balkon,
    garage,
    rooms,
    ...(roomMap ? { roomMap } : {}),
  };
  return { ok: true, source, raw };
}
