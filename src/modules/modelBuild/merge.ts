/**
 * Three-way merge of two house files that grew apart from a common one - the heart of the
 * Plan variants (src/data/modelDrafts.ts).
 *
 * A variant remembers the Plan it started from (`base`). Merging the Plan into the variant,
 * or the variant into the Plan, then works like git: whatever only one side changed since
 * `base` is taken from that side, whatever both changed the same way is taken once, and
 * whatever both changed differently is a conflict that a person decides.
 *
 * The house file is merged as a structure, not as text, so the unit of a change is what a
 * person would call one change:
 * - records merge field by field; the position of a wall or room (x0, y0, x1, y1) counts as
 *   one value, so two sides never end up with a wall stitched together from both,
 * - lists of records with an `id` (walls, rooms) or a unique `name` (stairs, landings,
 *   chimneys …) merge record by record, matched by that key,
 * - other lists of records (the openings of a wall, dormers, trimmers) merge like lines in
 *   a text file (diff3): one side moving a door and the other changing a window in the same
 *   wall go together; both changing the same opening differently is a conflict,
 * - lists of plain values (rects of a room, posts, info lines) are one value.
 *
 * `version`, `note` and `generatedAt` at the top are left to the caller.
 *
 * Pure and synchronous; unit tested in __tests__/merge.test.ts.
 */

export type MergeSide = 'ours' | 'theirs';

export interface MergeConflict {
  /** stable within the three files, the key for resolutions */
  id: string;
  /** where, in German: „Wand OG „Diele | Bad 12“: Öffnungen“ */
  label: string;
  /** what each side has there, in German */
  ours: string;
  theirs: string;
}

export interface MergeOutcome {
  merged: Record<string, unknown>;
  /** the conflicts no resolution was given for; their place holds the ours value */
  conflicts: MergeConflict[];
  /** every conflict met, resolved or not - so a screen can keep showing a decided one */
  all: MergeConflict[];
}

type Obj = Record<string, unknown>;

const TOP_IGNORED = new Set(['version', 'note', 'generatedAt']);
const POSITION = ['x0', 'y0', 'x1', 'y1'] as const;

const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);

function canon(v: unknown): string {
  if (v === undefined) return 'undefined';
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObj(v)) {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const same = (a: unknown, b: unknown) => canon(a) === canon(b);

/** True when two house files say the same, apart from version, note and date. */
export function sameHouse(a: Obj, b: Obj): boolean {
  const strip = (o: Obj) => Object.fromEntries(Object.entries(o).filter(([k]) => !TOP_IGNORED.has(k)));
  return same(strip(a), strip(b));
}

// ------------------------------------------------------------------ paths and labels

/** one step into the file: a field, or a record of a keyed list */
type Step = { field: string } | { list: string; key: string; at: string };

const LIST_LABEL: Record<string, string> = {
  walls: 'Wand',
  rooms: 'Raum',
  stairs: 'Treppe',
  landings: 'Podest',
  slabExtras: 'Deckenteil',
  chimneys: 'Kaminkopf',
  loggiaParapets: 'Brüstung',
  dormers: 'Gaube',
};

const FIELD_LABEL: Record<string, string> = {
  position: 'Lage',
  openings: 'Öffnungen',
  rects: 'Fläche',
  name: 'Name',
  floor: 'Geschoss',
  tag: 'Konfidenz',
  note: 'Notiz',
  tragend: 'tragend',
  params: 'Grundmaße',
  roomMap: 'Raumzuordnung',
  roofFrame: 'Dachstuhl',
  trimmers: 'Wechsel',
  ties: 'Zangen',
  posts: 'Stützen',
  dormers: 'Gauben',
  chimneys: 'Kaminköpfe',
  slabOpenings: 'Deckenöffnungen',
  balkon: 'Balkon',
  garage: 'Garage',
  gaube: 'Gaube (alt)',
  info: 'Beschreibung',
};

function pathId(path: Step[]): string {
  return path.map((s) => ('field' in s ? s.field : `${s.list}[${s.key}]`)).join('.');
}

function findRecord(docs: Obj[], list: string, at: string, key: string): Obj | undefined {
  for (const doc of docs) {
    const items = doc[list];
    if (!Array.isArray(items)) continue;
    const hit = items.find((item) => isObj(item) && item[at] === key);
    if (isObj(hit)) return hit;
  }
  return undefined;
}

function labelOf(path: Step[], docs: Obj[]): string {
  const parts: string[] = [];
  let scope = docs;
  for (const step of path) {
    if ('list' in step) {
      const record = findRecord(scope, step.list, step.at, step.key);
      const kind = LIST_LABEL[step.list] ?? step.list;
      const name = typeof record?.name === 'string' ? record.name : step.key;
      const floor = typeof record?.floor === 'string' ? `${record.floor} ` : '';
      parts.push(`${kind} ${floor}„${name}“`);
      scope = record ? [record] : [];
      continue;
    }
    const inMap = parts.length > 0 && parts[parts.length - 1] === FIELD_LABEL.roomMap;
    parts.push(inMap ? step.field : FIELD_LABEL[step.field] ?? step.field);
    const next = scope.map((d) => d[step.field]).filter(isObj);
    scope = next;
  }
  if (parts.length === 0) return 'Hausdatei';
  const [head, ...rest] = parts;
  return rest.length ? `${head}: ${rest.join(' · ')}` : head!;
}

function openingText(o: Obj): string {
  const kind = o.kind === 'window' ? 'Fenster'
    : o.kind === 'door' ? (o.slide ? 'Schiebetür' : o.leaf === false ? 'Durchbruch' : 'Tür') : 'Durchgang';
  return `${kind} ${o.from}–${o.to}`;
}

function area(rects: unknown): string {
  if (!Array.isArray(rects)) return '';
  const sum = rects.reduce((s: number, r) => (Array.isArray(r) && r.length === 4
    ? s + (Number(r[2]) - Number(r[0])) * (Number(r[3]) - Number(r[1])) : s), 0);
  return `${(sum / 1e6).toFixed(2).replace('.', ',')} m²`;
}

function short(v: unknown): string {
  const text = JSON.stringify(v) ?? '';
  return text.length > 90 ? `${text.slice(0, 88)}…` : text;
}

/** what one side has at a conflict, in a few German words */
function describe(v: unknown, path: Step[]): string {
  if (v === undefined) return 'nicht vorhanden';
  const last = path[path.length - 1];
  const field = last && 'field' in last ? last.field : '';
  if (field === 'position' && isObj(v)) return `${v.x0}/${v.y0} – ${v.x1}/${v.y1}`;
  if (field === 'rects') return area(v);
  if (field === 'openings' || (Array.isArray(v) && v.every((o) => isObj(o) && 'kind' in o && 'from' in o))) {
    const list = Array.isArray(v) ? v : [];
    return list.length ? list.map((o) => openingText(o as Obj)).join(', ') : 'keine';
  }
  if (last && 'list' in last && isObj(v)) {
    if (last.list === 'walls') {
      const n = Array.isArray(v.openings) ? v.openings.length : 0;
      return `${v.x0}/${v.y0} – ${v.x1}/${v.y1}${n ? `, ${n} Öffnung${n === 1 ? '' : 'en'}` : ''}`;
    }
    if (last.list === 'rooms') return `„${String(v.name)}“, ${area(v.rects)}`;
  }
  if (typeof v === 'string') return `„${v}“`;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return short(v);
}

// ------------------------------------------------------------------ the merge

interface Ctx {
  docs: Obj[];
  resolutions: Record<string, MergeSide>;
  open: MergeConflict[];
  all: MergeConflict[];
}

function conflict(path: Step[], ours: unknown, theirs: unknown, ctx: Ctx, suffix = ''): unknown {
  const id = pathId(path) + suffix;
  const found: MergeConflict = {
    id,
    label: labelOf(path, ctx.docs),
    ours: describe(ours, path),
    theirs: describe(theirs, path),
  };
  ctx.all.push(found);
  const choice = ctx.resolutions[id];
  if (choice === 'theirs') return theirs;
  if (choice === 'ours') return ours;
  ctx.open.push(found);
  return ours;
}

function mergeValue(path: Step[], base: unknown, ours: unknown, theirs: unknown, ctx: Ctx): unknown {
  if (same(ours, theirs)) return ours;
  if (same(base, ours)) return theirs;
  if (same(base, theirs)) return ours;
  if (isObj(base) && isObj(ours) && isObj(theirs)) return mergeObject(path, base, ours, theirs, ctx);
  if (Array.isArray(base) && Array.isArray(ours) && Array.isArray(theirs)) {
    return mergeArray(path, base, ours, theirs, ctx);
  }
  return conflict(path, ours, theirs, ctx);
}

const hasPosition = (o: Obj) => POSITION.every((k) => typeof o[k] === 'number');
const pick = (o: Obj, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));

function mergeObject(path: Step[], base: Obj, ours: Obj, theirs: Obj, ctx: Ctx): Obj {
  const out: Obj = {};
  const grouped = hasPosition(base) && hasPosition(ours) && hasPosition(theirs);
  let position: Obj | null = null;
  if (grouped) {
    // one value, never merged coordinate by coordinate
    const [b, o, t] = [pick(base, POSITION), pick(ours, POSITION), pick(theirs, POSITION)];
    position = same(o, t) || same(b, t) ? o : same(b, o) ? t
      : conflict([...path, { field: 'position' }], o, t, ctx) as Obj;
  }
  const keys = [...Object.keys(ours), ...Object.keys(theirs).filter((k) => !(k in ours))];
  for (const key of keys) {
    if (path.length === 0 && TOP_IGNORED.has(key)) {
      out[key] = ours[key] ?? theirs[key];
      continue;
    }
    if (grouped && (POSITION as readonly string[]).includes(key)) {
      out[key] = position![key];
      continue;
    }
    const value = mergeValue([...path, { field: key }], base[key], ours[key], theirs[key], ctx);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** the field that names the records of a list uniquely in all three files, if any */
function keyField(lists: unknown[][]): 'id' | 'name' | null {
  if (!lists.some((l) => l.length > 0)) return null;
  for (const field of ['id', 'name'] as const) {
    const ok = lists.every((list) => {
      if (!list.every((item) => isObj(item) && typeof item[field] === 'string' && item[field] !== '')) return false;
      return new Set(list.map((item) => (item as Obj)[field])).size === list.length;
    });
    if (ok) return field;
  }
  return null;
}

function mergeArray(path: Step[], base: unknown[], ours: unknown[], theirs: unknown[], ctx: Ctx): unknown[] {
  const lists = [base, ours, theirs];
  const key = keyField(lists);
  if (key) return mergeKeyed(path, key, base, ours, theirs, ctx);
  if (lists.every((list) => list.every(isObj))) return mergeSequence(path, base, ours, theirs, ctx);
  return conflict(path, ours, theirs, ctx) as unknown[];
}

function mergeKeyed(
  path: Step[], key: 'id' | 'name', base: unknown[], ours: unknown[], theirs: unknown[], ctx: Ctx,
): unknown[] {
  const map = (list: unknown[]) => new Map(list.map((item) => [(item as Obj)[key] as string, item as Obj]));
  const b = map(base);
  const o = map(ours);
  const t = map(theirs);
  const list = path.length > 0 && 'field' in path[path.length - 1]! ? (path[path.length - 1] as { field: string }).field : '';
  const parent = path.slice(0, -1);
  const merged = new Map<string, unknown>();
  for (const id of new Set([...o.keys(), ...t.keys(), ...b.keys()])) {
    const value = mergeValue([...parent, { list, key: id, at: key }], b.get(id), o.get(id), t.get(id), ctx);
    if (value !== undefined) merged.set(id, value);
  }
  // order: as ours has it; what only theirs has goes in behind its predecessor there
  const order = [...o.keys()].filter((id) => merged.has(id));
  const theirOrder = [...t.keys()];
  theirOrder.forEach((id, index) => {
    if (!merged.has(id) || order.includes(id)) return;
    let at = 0;
    for (let i = index - 1; i >= 0; i--) {
      const before = order.indexOf(theirOrder[i]!);
      if (before >= 0) {
        at = before + 1;
        break;
      }
    }
    order.splice(at, 0, id);
  });
  for (const id of merged.keys()) if (!order.includes(id)) order.push(id);
  return order.map((id) => merged.get(id));
}

/** a change of one side against base: base[start, end) became items */
interface Hunk {
  start: number;
  end: number;
  items: unknown[];
}

/** the changes from a to b, by a longest common subsequence of equal records */
function hunks(a: unknown[], b: unknown[]): Hunk[] {
  const ka = a.map(canon);
  const kb = b.map(canon);
  const n = ka.length;
  const m = kb.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] = ka[i] === kb[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: Hunk[] = [];
  let i = 0;
  let j = 0;
  let open: Hunk | null = null;
  const flush = () => {
    if (open) out.push(open);
    open = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && ka[i] === kb[j]) {
      flush();
      i++;
      j++;
    } else if (j < m && (i >= n || lcs[i]![j + 1]! >= lcs[i + 1]![j]!)) {
      open ??= { start: i, end: i, items: [] };
      open.items.push(b[j]);
      j++;
    } else {
      open ??= { start: i, end: i, items: [] };
      open.end = i + 1;
      i++;
    }
  }
  flush();
  return out;
}

function overlaps(a: Hunk, b: Hunk): boolean {
  const emptyA = a.start === a.end;
  const emptyB = b.start === b.end;
  if (emptyA && emptyB) return a.start === b.start;
  if (emptyA) return b.start < a.start && a.start < b.end;
  if (emptyB) return a.start < b.start && b.start < a.end;
  return a.start < b.end && b.start < a.end;
}

/** base[start, end) with the given hunks of one side applied */
function applyHunks(base: unknown[], start: number, end: number, list: Hunk[]): unknown[] {
  const out: unknown[] = [];
  let at = start;
  for (const h of list) {
    out.push(...base.slice(at, h.start), ...h.items);
    at = h.end;
  }
  out.push(...base.slice(at, end));
  return out;
}

function mergeSequence(path: Step[], base: unknown[], ours: unknown[], theirs: unknown[], ctx: Ctx): unknown[] {
  const tagged = [
    ...hunks(base, ours).map((h) => ({ ...h, side: 'ours' as const })),
    ...hunks(base, theirs).map((h) => ({ ...h, side: 'theirs' as const })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);

  // group what touches the same records of base
  const groups: (typeof tagged)[] = [];
  for (const h of tagged) {
    const group = groups.find((g) => g.some((other) => overlaps(other, h)));
    if (group) group.push(h);
    else groups.push([h]);
  }
  // a hunk can join two groups that were apart: fold until stable
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < groups.length && !changed; i++) {
      for (let j = i + 1; j < groups.length && !changed; j++) {
        if (groups[i]!.some((a) => groups[j]!.some((b) => overlaps(a, b)))) {
          groups[i]!.push(...groups[j]!);
          groups.splice(j, 1);
          changed = true;
        }
      }
    }
  }
  groups.sort((a, b) => Math.min(...a.map((h) => h.start)) - Math.min(...b.map((h) => h.start)));

  const out: unknown[] = [];
  let at = 0;
  for (const group of groups) {
    const start = Math.min(...group.map((h) => h.start));
    const end = Math.max(...group.map((h) => h.end));
    out.push(...base.slice(at, start));
    const side = (which: MergeSide) => applyHunks(base, start, end,
      group.filter((h) => h.side === which).sort((a, b) => a.start - b.start));
    const mine = side('ours');
    const yours = side('theirs');
    const sides = new Set(group.map((h) => h.side));
    if (sides.size === 1) out.push(...(sides.has('ours') ? mine : yours));
    else if (same(mine, yours)) out.push(...mine);
    else {
      // the label names the list (the openings of one wall), the sides only what differs;
      // the base position keeps two conflicts in one list apart
      out.push(...(conflict(path, mine, yours, ctx, `@${start}`) as unknown[]));
    }
    at = end;
  }
  out.push(...base.slice(at));
  return out;
}

/**
 * Merges the changes of `theirs` since `base` into `ours`.
 *
 * `resolutions` decides conflicts by their id (the side whose value is taken). Conflicts
 * without a decision keep the value of `ours` and are listed in `conflicts`.
 */
export function mergeHouse(
  base: Obj,
  ours: Obj,
  theirs: Obj,
  resolutions: Record<string, MergeSide> = {},
): MergeOutcome {
  const ctx: Ctx = { docs: [ours, theirs, base], resolutions, open: [], all: [] };
  const merged = mergeObject([], base, ours, theirs, ctx);
  return { merged, conflicts: ctx.open, all: ctx.all };
}
