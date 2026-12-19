import { describe, expect, it, vi } from 'vitest';

vi.mock('@/firebase/db', () => ({
  removeDoc: vi.fn(() => Promise.resolve()),
  saveDoc: vi.fn(() => Promise.resolve()),
  watchDoc: vi.fn(() => () => undefined),
}));

const { proposalDocId, proposalFromDoc, withNote } = await import('@/data/modelExchange');
const { proposalDocId: workerDocId, proposalText } = await import('../../../worker/reno-files.js');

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
    const house = { format: 'reno-haus/1', variant: 'soll', version: '0.1', floors: [{ id: 'EG' }] };
    expect(proposalText(house, 'soll').version).toBe('0.1');
    expect(() => proposalText(house, 'ist')).toThrow(/variant/);
    expect(() => proposalText({ ...house, format: 'x' }, 'soll')).toThrow(/format/);
    expect(() => proposalText({ ...house, floors: [] }, 'soll')).toThrow(/floors/);
    expect(() => proposalText('{', 'soll')).toThrow(/JSON/);
  });
});
