import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, normalizeSets, findOptionByName, slugify as appSlugify, type OptionSetKey } from '@/data/options';
import { API_SCOPES as APP_SCOPES } from '@/data/apiTokenFormat';
import { CATALOG } from '@/modules/furniture/catalog';
import { MAX_SIZE, MIN_SIZE, normalizeRotation, parseItem } from '@/modules/furniture/placement';
import {
  API_SCOPES,
  FURNITURE_TYPES,
  OPTION_LABELS,
  buildFurnitureItem,
  normalizeOptions,
  normalizeRot,
  resolveOption,
  slugify,
  storedFurnitureItem,
} from '../../../worker/reno-files.js';

/**
 * The worker cannot import the app, so it carries its own copy of the start values and of
 * the option normalisation. These tests keep the copy in step: a renamed seed entry or a
 * changed rule fails here instead of turning into a wrong id in a record.
 */
describe('API worker and app agree', () => {
  const keys = Object.keys(OPTION_LABELS) as OptionSetKey[];

  it('on the start values of every option set the API uses', () => {
    for (const key of keys) {
      expect(normalizeOptions(null)[key], key).toEqual(DEFAULT_OPTIONS[key]);
    }
  });

  it('on how a stored meta/options document is read', () => {
    const stored = {
      taskStatus: [{ id: 'erledigt', label: '  Fertig ' }, { id: 'erfunden', label: 'X' }],
      costCategories: [{ id: 'a', label: 'Eins' }, { id: 'a', label: 'doppelt' }, { id: 'b', label: 'Zwei', archived: true }],
      people: 'kaputt',
    };
    const app = normalizeSets(stored);
    const worker = normalizeOptions(stored);
    for (const key of keys) expect(worker[key], key).toEqual(app[key]);
  });

  it('on slugs', () => {
    for (const label of ['Außendämmung/Fassade', 'PV-Anlage', '  Bäder ', 'Überweisung', '!!!']) {
      expect(slugify(label)).toBe(appSlugify(label));
    }
  });

  it('on turning a name into an id', () => {
    const entries = DEFAULT_OPTIONS.costCategories;
    for (const name of ['verpflegung helfer', 'Verpflegung Helfer', 'sanitaer', 'Sanitär']) {
      expect(resolveOption(entries, name, 'category')).toBe(findOptionByName(entries, name)?.id);
    }
  });

  it('on the scopes a token can carry', () => {
    expect([...API_SCOPES]).toEqual(APP_SCOPES.map((scope) => scope.id));
  });

  it('on the furniture catalog: types, names, groups, default sizes and mounting heights', () => {
    expect(FURNITURE_TYPES).toEqual(
      CATALOG.map((entry) => ({ type: entry.type, label: entry.label, group: entry.group, ...entry.dims, ...(entry.z === undefined ? {} : { z: entry.z }) })),
    );
  });

  it('on how a stored piece is read and what a written piece looks like', () => {
    expect([MIN_SIZE, MAX_SIZE]).toEqual([5, 12000]);
    for (const rot of [0, -90, 359.9999, 720.5, 45]) expect(normalizeRot(rot)).toBe(normalizeRotation(rot));
    const raw = { type: 'bett', floor: 'OG', x: 8000, y: 9000, rot: -90, w: 1860, d: 2160, h: 1000, name: ' Gast ' };
    expect({ id: 'x', ...storedFurnitureItem(raw) }).toEqual(parseItem('x', raw));
    expect(storedFurnitureItem({ ...raw, w: 0 })).toBeNull();
    const built = buildFurnitureItem({ type: 'kleiderschrank', floor: 'OG', x: 1, y: 2 }, null, [], []);
    expect(parseItem('y', built)).toEqual({ id: 'y', ...built });
  });
});
