import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/firebase/db', () => ({
  removeDoc: vi.fn(() => Promise.resolve()),
  saveDoc: vi.fn(() => Promise.resolve()),
  watchDoc: vi.fn(() => () => undefined),
}));

const { proposalDocId, proposalFromDoc, withNote } = await import('@/data/modelExchange');
const { proposalDocId: workerDocId, proposalText } = await import('../../../worker/reno-files.js');
const { prepareImport, parseSource } = await import('@/modules/modelBuild');

/** A house file sent in over the API waits in meta/model-vorschlag-<variant> (PLAN.md 5.14). */
describe('model proposals', () => {
  it('live in the same document for app and worker', () => {
    for (const variant of ['ist', 'aktuell', 'soll'] as const) expect(proposalDocId(variant)).toBe(workerDocId(variant));
  });

  it('are read from the document, with a pending server time', () => {
    const proposal = proposalFromDoc('ist', { source: '{}', note: 'EG höher', proposedBy: 'Claude', proposedAt: null, basedOn: '0.27' });
    expect(proposal).toMatchObject({ variant: 'ist', note: 'EG höher', proposedBy: 'Claude', proposedAt: null, basedOn: '0.27' });
    const stamped = proposalFromDoc('ist', { source: '{}', proposedAt: { toDate: () => new Date('2026-12-19T10:00:00Z') } });
    expect(stamped?.proposedAt).toBe('2026-12-19T10:00:00.000Z');
  });

  it('without a house file are no proposal', () => {
    expect(proposalFromDoc('soll', null)).toBeNull();
    expect(proposalFromDoc('soll', { note: 'x' })).toBeNull();
  });

  it('carry their note into the file', () => {
    const text = JSON.stringify({ format: 'reno-haus/1', variant: 'ist', version: '0.27', note: 'alt', floors: [] });
    expect(JSON.parse(withNote(text, ' EG höher ')).note).toBe('EG höher');
    expect(withNote(text, '')).toBe(text);
    expect(withNote('{kaputt', 'x')).toBe('{kaputt');
  });

  it('are refused by the worker when they are no house file of that variant', () => {
    const text = readFileSync('tools/model/testdata/haus-soll.json', 'utf8');
    const house = JSON.parse(text) as Record<string, unknown>;
    expect(proposalText(text, 'soll').version).toBe(house.version);
    expect(proposalText(house, 'soll').version).toBe(house.version);
    expect(proposalText(readFileSync('tools/model/testdata/haus-ist.json', 'utf8'), 'ist').version).toBeTruthy();
    expect(() => proposalText(house, 'ist')).toThrow(/variant/);
    expect(() => proposalText({ ...house, format: 'x' }, 'soll')).toThrow(/format/);
    expect(() => proposalText({ ...house, walls: [] }, 'soll')).toThrow(/walls/);
    expect(() => proposalText({ ...house, rooms: undefined }, 'soll')).toThrow(/rooms/);
    expect(() => proposalText('{', 'soll')).toThrow(/JSON/);
  });

  it('build like an import when a real house file comes back with a note', () => {
    for (const variant of ['ist', 'soll'] as const) {
      const text = readFileSync(`tools/model/testdata/haus-${variant}.json`, 'utf8');
      const parsed = parseSource(text);
      expect(parsed.ok).toBe(true);
      const result = prepareImport({
        text: withNote(text, 'Test über die API'),
        base: parsed.ok ? parsed.source : null,
        version: '9.9',
        today: '2026-12-19',
      });
      expect(result.ok, JSON.stringify(result.ok ? '' : result.errors)).toBe(true);
      if (result.ok) {
        expect(result.note).toBe('Test über die API');
        expect(result.changes.join(' ')).not.toMatch(/Wand|Raum/);
      }
    }
  });
});
