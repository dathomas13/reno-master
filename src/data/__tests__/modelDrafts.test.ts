import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/firebase/db', () => ({
  patchDoc: vi.fn(() => Promise.resolve()),
  removeDoc: vi.fn(() => Promise.resolve()),
  saveDoc: vi.fn(() => Promise.resolve()),
  watchDoc: vi.fn(() => () => undefined),
  watchCollection: vi.fn(() => () => undefined),
  where: vi.fn(),
}));

const {
  draftFromDoc,
  draftStatus,
  mergeDraftIntoMain,
  mergeMainIntoDraft,
  DRAFT_KIND,
} = await import('@/data/modelDrafts');
const { formatSource, parseSource } = await import('@/modules/modelBuild');
const { checkSource } = await import('@/modules/modelBuild/checks');

type Obj = Record<string, unknown>;
interface Opening { kind: string; from: number; to: number; [k: string]: unknown }
interface Doc { walls: { id: string; openings?: Opening[] }[]; version: string; note: string; [k: string]: unknown }

const TEXT = readFileSync('tools/model/testdata/haus-soll.json', 'utf8');
const doc = (): Doc => JSON.parse(TEXT) as Doc;
const text = (d: Doc) => formatSource(d as unknown as Obj);
const main = (d: Doc) => ({ text: text(d), version: d.version, raw: d as unknown as Obj });
const door = (d: Doc) => d.walls.find((w) => w.id === 'og-mitte-ostspalte-13-5')!.openings![0]!;
const window2 = (d: Doc) => d.walls.find((w) => w.id === 'og-aussenwand-ost')!.openings![1]!;

function draft(name: string, source: Doc, base: Doc) {
  const made = draftFromDoc({
    id: `modell-variante-${name}`, kind: DRAFT_KIND, name, note: '', source: text(source), base: text(base),
    baseVersion: base.version, updatedAt: null,
  });
  if (!made) throw new Error('no draft');
  return made;
}

describe('Plan variants', () => {
  const v1 = doc();
  // Vorschlag Papa: the door 50 cm further on, and a second door into the next room
  const papa = doc();
  door(papa).from += 500;
  door(papa).to += 500;
  // Vorschlag Thomas: one door in the middle
  const thomas = doc();
  door(thomas).from += 250;
  door(thomas).to += 250;
  // meanwhile the Plan gets a wider window
  const v2 = { ...doc(), version: '0.0.25' };
  window2(v2).to = 7315;

  it('are read from their document', () => {
    const d = draft('Papa', papa, v1);
    expect(d).toMatchObject({ id: 'modell-variante-Papa', name: 'Papa', baseVersion: '0.0.24', mergedVersion: '' });
    expect(draftFromDoc({ id: 'x', kind: 'other', source: '{}' })).toBeNull();
    expect(draftFromDoc({ id: 'x', kind: DRAFT_KIND })).toBeNull();
  });

  it('know when the Plan moved on', () => {
    const d = draft('Papa', papa, v1);
    expect(draftStatus(d, main(v1))).toEqual({ behind: false, differs: true });
    expect(draftStatus(d, main(v2))).toEqual({ behind: true, differs: true });
    // a new version number alone is no change
    expect(draftStatus(draft('Kopie', v1, v1), main({ ...v1, version: '0.0.30' }))).toEqual({ behind: false, differs: false });
  });

  it('take the changes of the Plan without losing their own', () => {
    const merged = mergeMainIntoDraft(draft('Papa', papa, v1), main(v2));
    expect(merged.conflicts).toEqual([]);
    const result = JSON.parse(merged.text) as Doc;
    expect(door(result).from).toBe(door(papa).from);
    expect(window2(result).to).toBe(7315);
    expect(result.version).toBe('0.0.25');
    const parsed = parseSource(merged.text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(checkSource(parsed.source).errors).toEqual([]);
  });

  it('go into a Plan that changed in the meantime', () => {
    const merged = mergeDraftIntoMain(draft('Papa', papa, v1), main(v2));
    expect(merged.conflicts).toEqual([]);
    const result = JSON.parse(merged.text) as Doc;
    expect(door(result).from).toBe(door(papa).from);
    expect(window2(result).to).toBe(7315);
    expect(result.version).toBe('0.0.25');
    expect(result.note).toBe('Variante „Papa“ übernommen');
  });

  it('meet a decision when the Plan and the variant moved the same door', () => {
    // Papa went into the Plan; Thomas, still on v1, is brought up to date
    const v3 = JSON.parse(mergeDraftIntoMain(draft('Papa', papa, v1), main(v2)).text) as Doc;
    const thom = draft('Thomas', thomas, v1);
    const first = mergeMainIntoDraft(thom, main(v3));
    expect(first.conflicts).toHaveLength(1);
    const [c] = first.conflicts;
    expect(c).toMatchObject({ ours: `Tür ${door(thomas).from}–${door(thomas).to}`, theirs: `Tür ${door(papa).from}–${door(papa).to}` });
    // keep Thomas' door; the wider window still comes along
    const kept = mergeMainIntoDraft(thom, main(v3), { [c!.id]: 'ours' });
    expect(kept.conflicts).toEqual([]);
    const result = JSON.parse(kept.text) as Doc;
    expect(door(result).from).toBe(door(thomas).from);
    expect(window2(result).to).toBe(7315);
  });
});
