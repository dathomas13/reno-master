import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergeHouse, sameHouse } from '../merge';
import { parseSource } from '../source';
import { checkSource } from '../checks';
import { formatSource } from '../format';

type Obj = Record<string, unknown>;
interface Opening { kind: string; from: number; to: number; [k: string]: unknown }
interface Wall { id: string; name: string; x0: number; y0: number; x1: number; y1: number; openings?: Opening[]; [k: string]: unknown }
interface Room { id: string; name: string; rects: number[][]; [k: string]: unknown }
interface Doc { walls: Wall[]; rooms: Room[]; roomMap: Record<string, string>; version: string; note: string; [k: string]: unknown }

const TEXT = readFileSync(join(process.cwd(), 'tools', 'model', 'testdata', 'haus-soll.json'), 'utf8');
const fresh = (): Doc => JSON.parse(TEXT) as Doc;
const wall = (doc: Doc, id: string) => doc.walls.find((w) => w.id === id)!;
const room = (doc: Doc, id: string) => doc.rooms.find((r) => r.id === id)!;
const merge = (base: Doc, ours: Doc, theirs: Doc, resolutions = {}) =>
  mergeHouse(base as unknown as Obj, ours as unknown as Obj, theirs as unknown as Obj, resolutions);

describe('mergeHouse', () => {
  it('changes nothing when nobody changed anything', () => {
    const out = merge(fresh(), fresh(), fresh());
    expect(out.conflicts).toEqual([]);
    expect(sameHouse(out.merged, fresh() as unknown as Obj)).toBe(true);
  });

  it('takes the changes of both sides in different walls', () => {
    const base = fresh();
    const ours = fresh(); // a variant moves the door Diele|HWR 50 cm
    const door = wall(ours, 'og-mitte-ostspalte-13-5').openings![0]!;
    door.from += 500;
    door.to += 500;
    const theirs = fresh(); // the Plan makes a window wider
    wall(theirs, 'og-aussenwand-ost').openings![1]!.to = 7315;
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    const merged = out.merged as unknown as Doc;
    expect(wall(merged, 'og-mitte-ostspalte-13-5').openings![0]!.from).toBe(5355);
    expect(wall(merged, 'og-aussenwand-ost').openings![1]!.to).toBe(7315);
    // still a valid house file that checks clean
    const parsed = parseSource(formatSource(out.merged));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(checkSource(parsed.source).errors).toEqual([]);
  });

  it('merges different openings of the same wall', () => {
    const base = fresh();
    const ours = fresh();
    wall(ours, 'og-mitte-ostspalte-13-5').openings![0]!.from = 4900;
    const theirs = fresh();
    wall(theirs, 'og-mitte-ostspalte-13-5').openings![1]!.to = 6900;
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    const openings = wall(out.merged as unknown as Doc, 'og-mitte-ostspalte-13-5').openings!;
    expect(openings.map((o) => [o.from, o.to])).toEqual([[4900, 5740], [5940, 6900]]);
  });

  it('keeps a door added on one side and an opening changed on the other in the same wall', () => {
    const base = fresh();
    const ours = fresh();
    wall(ours, 'og-mitte-ostspalte-13-5').openings!.push({ kind: 'door', from: 2000, to: 2885, sill: 0, height: 2010, tag: 'C' });
    const theirs = fresh();
    wall(theirs, 'og-mitte-ostspalte-13-5').openings![0]!.height = 2100;
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    const openings = wall(out.merged as unknown as Doc, 'og-mitte-ostspalte-13-5').openings!;
    expect(openings).toHaveLength(3);
    expect(openings[0]!.height).toBe(2100);
  });

  it('reports the same opening changed differently as one conflict and applies a decision', () => {
    const base = fresh();
    const ours = fresh(); // Vorschlag Papa: door 50 cm to the left
    const theirs = fresh(); // Vorschlag Thomas: door in the middle
    wall(ours, 'og-mitte-ostspalte-13-5').openings![0]!.from = 4355;
    wall(ours, 'og-mitte-ostspalte-13-5').openings![0]!.to = 5240;
    wall(theirs, 'og-mitte-ostspalte-13-5').openings![0]!.from = 5000;
    wall(theirs, 'og-mitte-ostspalte-13-5').openings![0]!.to = 5885;
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toHaveLength(1);
    const [c] = out.conflicts;
    expect(c!.label).toContain('Öffnungen');
    expect(c!.label).toContain('Mitte | Ostspalte');
    expect(c!.ours).toBe('Tür 4355–5240');
    expect(c!.theirs).toBe('Tür 5000–5885');
    // undecided: ours stays in place
    expect(wall(out.merged as unknown as Doc, 'og-mitte-ostspalte-13-5').openings![0]!.from).toBe(4355);

    const decided = merge(base, ours, theirs, { [c!.id]: 'theirs' });
    expect(decided.conflicts).toEqual([]);
    expect(decided.all).toHaveLength(1);
    expect(wall(decided.merged as unknown as Doc, 'og-mitte-ostspalte-13-5').openings![0]!.from).toBe(5000);
  });

  it('treats the position of a wall as one value', () => {
    const base = fresh();
    const ours = fresh();
    wall(ours, 'og-kind-1-kind-2-12').x0 = 500;
    const theirs = fresh();
    wall(theirs, 'og-kind-1-kind-2-12').x1 = 4700;
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toHaveLength(1);
    expect(out.conflicts[0]!.label).toContain('Lage');
    // a change of the name on one side next to a move on the other is no conflict
    const renamed = fresh();
    wall(renamed, 'og-kind-1-kind-2-12').name = 'Trennwand Kinder';
    const quiet = merge(base, ours, renamed);
    expect(quiet.conflicts).toEqual([]);
    expect(wall(quiet.merged as unknown as Doc, 'og-kind-1-kind-2-12')).toMatchObject({ x0: 500, name: 'Trennwand Kinder' });
  });

  it('deletes what one side deleted, and asks when the other changed it', () => {
    const base = fresh();
    const ours = fresh();
    ours.walls = ours.walls.filter((w) => w.id !== 'og-kind-1-kind-2-12');
    const out = merge(base, ours, fresh());
    expect(out.conflicts).toEqual([]);
    expect((out.merged as unknown as Doc).walls.some((w) => w.id === 'og-kind-1-kind-2-12')).toBe(false);

    const theirs = fresh();
    wall(theirs, 'og-kind-1-kind-2-12').tag = 'B';
    const asked = merge(base, ours, theirs);
    expect(asked.conflicts).toHaveLength(1);
    expect(asked.conflicts[0]!.ours).toBe('nicht vorhanden');
    const kept = merge(base, ours, theirs, { [asked.conflicts[0]!.id]: 'theirs' });
    expect(wall(kept.merged as unknown as Doc, 'og-kind-1-kind-2-12').tag).toBe('B');
  });

  it('keeps walls added on both sides, each behind its neighbour', () => {
    const base = fresh();
    const ours = fresh();
    const theirs = fresh();
    const a = { ...wall(base, 'og-kind-1-kind-2-12'), id: 'og-neu-a', name: 'Neu A' };
    const b = { ...wall(base, 'og-kind-1-kind-2-12'), id: 'og-neu-b', name: 'Neu B' };
    ours.walls.push(a);
    const at = theirs.walls.findIndex((w) => w.id === 'og-kind-1-kind-2-12');
    theirs.walls.splice(at + 1, 0, b);
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    const ids = (out.merged as unknown as Doc).walls.map((w) => w.id);
    expect(ids.indexOf('og-neu-b')).toBe(ids.indexOf('og-kind-1-kind-2-12') + 1);
    expect(ids[ids.length - 1]).toBe('og-neu-a');
    expect(ids).toHaveLength(base.walls.length + 2);
  });

  it('asks when both sides add a wall with the same id but different content', () => {
    const base = fresh();
    const ours = fresh();
    const theirs = fresh();
    ours.walls.push({ ...wall(base, 'og-kind-1-kind-2-12'), id: 'og-neu', name: 'Neu' });
    theirs.walls.push({ ...wall(base, 'og-kind-1-kind-2-12'), id: 'og-neu', name: 'Neu', x1: 3000 });
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toHaveLength(1);
    expect(out.conflicts[0]!.label).toBe('Wand OG „Neu“');
  });

  it('merges the room mapping entry by entry and room areas as a whole', () => {
    const base = fresh();
    const ours = fresh();
    const theirs = fresh();
    ours.roomMap = { ...ours.roomMap, 'x-alt-1': 'og-kind1' };
    theirs.roomMap = { ...theirs.roomMap, 'x-alt-2': 'og-kind2' };
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    const map = (out.merged as unknown as Doc).roomMap;
    expect(map['x-alt-1']).toBe('og-kind1');
    expect(map['x-alt-2']).toBe('og-kind2');

    const id = base.rooms[0]!.id;
    room(ours, id).rects = [[0, 0, 1000, 1000]];
    room(theirs, id).rects = [[0, 0, 2000, 1000]];
    const areas = merge(base, ours, theirs);
    expect(areas.conflicts).toHaveLength(1);
    expect(areas.conflicts[0]).toMatchObject({ ours: '1,00 m²', theirs: '2,00 m²' });
  });

  it('leaves version and note to ours and never reports them', () => {
    const base = fresh();
    const ours = { ...fresh(), version: '0.30', note: 'Variante' };
    const theirs = { ...fresh(), version: '0.31', note: 'Plan' };
    const out = merge(base, ours, theirs);
    expect(out.conflicts).toEqual([]);
    expect(out.merged).toMatchObject({ version: '0.30', note: 'Variante' });
    expect(sameHouse(ours as unknown as Obj, theirs as unknown as Obj)).toBe(true);
  });
});
