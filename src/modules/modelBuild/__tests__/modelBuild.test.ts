import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pyRound } from '../pyRound';
import { buildScene } from '../buildScene';
import { buildRooms, checkSource } from '../checks';
import { diffSources } from '../diff';
import { buildDxf } from '../dxf';
import { formatSource } from '../format';
import { parseSource, type HouseSource } from '../source';
import { nextVersion, prepareImport } from '../index';
import { buildPlanSvg, PLAN_FLOORS, pyFixed } from '../plansSvg';

// Frozen test data (Ist v0.27, Soll v0.24) written by the Python scripts - the model in use lives in
// Firestore. Both runners (vitest, tools/verify) start in the repository root.
const TESTDATA = join(process.cwd(), 'tools', 'model', 'testdata');
const read = (file: string) => readFileSync(join(TESTDATA, file), 'utf8');

function istSource(): { text: string; source: HouseSource } {
  const text = read('haus-ist.json');
  const parsed = parseSource(text);
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
  return { text, source: parsed.source };
}

interface EditDoc {
  note?: string;
  variant?: string;
  walls: { id: string; x0: number; x1: number; openings: { from: number; to: number }[] }[];
  rooms: { id: string; rects: number[][] }[];
}

/** a deep copy to edit in a test */
function edited(change: (doc: EditDoc) => void): string {
  const doc = JSON.parse(read('haus-ist.json'));
  change(doc);
  return JSON.stringify(doc);
}

describe('pyRound', () => {
  it('rounds like Python: exact ties to even, everything else to the nearest', () => {
    expect(pyRound(-2578.125, 2)).toBe(-2578.12);
    expect(pyRound(0.125, 2)).toBe(0.12);
    expect(pyRound(0.375, 2)).toBe(0.38);
    expect(pyRound(2.5)).toBe(2);
    expect(pyRound(3.5)).toBe(4);
    // 1.005 is really 1.00499999999999989… in binary, so it goes down
    expect(pyRound(1.005, 2)).toBe(1);
    expect(pyRound(196.42857142857142, 1)).toBe(196.4);
  });
});

describe('the house file', () => {
  it('builds the same scene as tools/model/build_scene_lite.py', () => {
    const { source } = istSource();
    const reference = JSON.parse(read('ist.json'));
    const scene = buildScene(source, { version: source.version, note: '', generatedAt: '2026-09-24' });
    expect(scene.prims.length).toBe(reference.prims.length);
    for (let i = 0; i < reference.prims.length; i += 1) {
      const mine = scene.prims[i];
      const theirs = reference.prims[i];
      expect(`${i} ${mine.layer} ${mine.name} ${mine.kind} ${mine.tag} ${mine.tragend}`)
        .toBe(`${i} ${theirs.layer} ${theirs.name} ${theirs.kind} ${theirs.tag} ${theirs.tragend}`);
      expect(JSON.stringify(mine.v) === JSON.stringify(theirs.v)).toBe(true);
      expect(JSON.stringify(mine.t) === JSON.stringify(theirs.t)).toBe(true);
      expect(mine.bb).toEqual(theirs.bb);
    }
  });

  // testdata/ist-dachstuhl.json: build_scene_lite.py on haus-ist.json without its flat dormer,
  // plus the roof frame with ties (insulation and lining) and a trimmer, both shed dormers and a
  // chimney head over the old chimney in `extra`, deep window frames on the openings in `frames` ([wall id, opening index,
  // frame]), sliding doors in `slides` (the same) and doors without a leaf in `noLeaf` ([wall id, opening index]) - rebuild it
  // the same way if the builders change
  it('builds the roof frame, shed dormers and window frames the same way as tools/model/build_scene_lite.py', () => {
    const reference = JSON.parse(read('ist-dachstuhl.json'));
    const doc = JSON.parse(read('haus-ist.json'));
    delete doc.gaube;
    for (const [id, k, frame] of reference.frames as [string, number, object][]) {
      doc.walls.find((w: { id: string }) => w.id === id).openings[k].frame = frame;
    }
    for (const [id, k, slide] of reference.slides as [string, number, object][]) {
      doc.walls.find((w: { id: string }) => w.id === id).openings[k].slide = slide;
    }
    for (const [id, k] of reference.noLeaf as [string, number][]) {
      doc.walls.find((w: { id: string }) => w.id === id).openings[k].leaf = false;
    }
    for (const [id, k, extra] of reference.glazed as [string, number, object][]) {
      Object.assign(doc.walls.find((w: { id: string }) => w.id === id).openings[k], extra);
    }
    const parsed = parseSource(JSON.stringify({ ...doc, ...reference.extra }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(checkSource(parsed.source).errors).toEqual([]);
    const scene = buildScene(parsed.source, { version: parsed.source.version, note: '', generatedAt: '2026-09-28' });
    expect(scene.prims.map((prim) => prim.name)).toEqual(reference.prims.map((prim: { name: string }) => prim.name));
    expect(scene.prims.some((prim) => prim.name === 'Gaube Nord Sparren')).toBe(true);
    // every window has a white frame now - the deep ones (`frames`) included
    const frames = scene.prims.filter((prim) => prim.name.startsWith('Fensterrahmen'));
    expect(frames.length).toBeGreaterThan(10);
    expect(frames.every((prim) => prim.kind === 'frame')).toBe(true);
    // the glass balcony door with two leaves, the open room and the plasterboard under the rafters
    expect(scene.prims.find((prim) => prim.name === 'Glastür 2010×2135')?.kind).toBe('glass');
    expect(scene.prims.find((prim) => prim.name === 'Türrahmen 2010×2135')?.kind).toBe('frame');
    expect(scene.prims.find((prim) => prim.name === 'Gipskarton unter den Sparren')?.layer).toBe('DG');
    expect(scene.prims.filter((prim) => prim.name.startsWith('Gaubenfensterrahmen'))).toHaveLength(4);
    // five sliding doors, one of them with two leaves
    expect(scene.prims.filter((prim) => prim.name.startsWith('Schiebetür'))).toHaveLength(6);
    expect(scene.prims.filter((prim) => prim.name === 'Laufschiene')).toHaveLength(6);
    expect(scene.prims.some((prim) => prim.name === 'Tür 1010×2135')).toBe(false);
    const layerOf = (name: string) => scene.prims.find((prim) => prim.name === name)?.layer;
    expect(['Zangen', 'Wechsel Sparren', 'Wechsel Zangen', 'Sparren Süd', 'Mittelpfette Nord', 'Stütze'].map(layerOf))
      .toEqual(['STUHL', 'STUHL', 'STUHL', 'STUHL', 'STUHL', 'STUHL']);
    expect(['Spitzboden Bretter', 'Dämmung zwischen den Zangen', 'Gipskarton unter den Zangen'].map(layerOf))
      .toEqual(['DG', 'DG', 'DG']);
    expect(layerOf('Dachhaut 36° (Lattung + Kunstschiefer)')).toBe('DACH');
    expect(layerOf('Holzbalkendecke Spitzboden')).toBeUndefined();
    // the head runs from under the ties to 1.5 m over the top of the ridge
    const head = scene.prims.find((prim) => prim.name === 'Kaminkopf');
    const skin = scene.prims.find((prim) => prim.name === 'Dachhaut 36° (Lattung + Kunstschiefer)');
    expect(head?.layer).toBe('DACH');
    expect(head?.bb[5]).toBe((skin?.bb[5] ?? 0) + 1500);
    for (let i = 0; i < reference.prims.length; i += 1) {
      expect(JSON.stringify(scene.prims[i].v) === JSON.stringify(reference.prims[i].v)).toBe(true);
      expect(JSON.stringify(scene.prims[i].t) === JSON.stringify(reference.prims[i].t)).toBe(true);
      expect(scene.prims[i].bb).toEqual(reference.prims[i].bb);
    }
  });

  // testdata/ist-treppe-offen.json: build_scene_lite.py on haus-ist.json with the stairs in `open`
  // ({stair name: open}) built as open flights - rebuild it the same way if the builders change
  it('builds open stairs with treads, rods and handrail the same way as tools/model/build_scene_lite.py', () => {
    const reference = JSON.parse(read('ist-treppe-offen.json'));
    const doc = JSON.parse(read('haus-ist.json'));
    for (const s of doc.stairs as { name: string; open?: object }[]) {
      if (reference.open[s.name]) s.open = reference.open[s.name];
    }
    const parsed = parseSource(JSON.stringify(doc));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const scene = buildScene(parsed.source, { version: parsed.source.version, note: '', generatedAt: '2026-12-21' });
    expect(scene.prims.map((prim) => `${prim.name} ${prim.kind}`))
      .toEqual(reference.prims.map((prim: { name: string; kind: string }) => `${prim.name} ${prim.kind}`));
    expect(scene.prims.some((prim) => prim.name === 'Holztreppe EG→OG Handlauf')).toBe(true);
    expect(scene.prims.some((prim) => prim.name === 'Treppe KG→EG Lauf 1 Stangen')).toBe(true);
    for (let i = 0; i < reference.prims.length; i += 1) {
      expect(JSON.stringify(scene.prims[i].v) === JSON.stringify(reference.prims[i].v)).toBe(true);
      expect(JSON.stringify(scene.prims[i].t) === JSON.stringify(reference.prims[i].t)).toBe(true);
      expect(scene.prims[i].bb).toEqual(reference.prims[i].bb);
    }
  });

  it('refuses an open stair with a side other than left or right', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    doc.stairs[2].open = { tread: 50, rods: { side: 'links', size: 20, inset: 40, top: 3750 } };
    const parsed = parseSource(JSON.stringify(doc));
    expect(!parsed.ok && parsed.errors.join()).toMatch('rods.side: left oder right');
  });

  it('refuses dormers without a roof frame and dormers that miss the rafters', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const dormer = { side: 'N', rafters: [10, 16], frontH: 1300, pitch: 17 };
    const without = parseSource(JSON.stringify({ ...doc, dormers: [dormer] }));
    expect(without.ok && checkSource(without.source).errors.join()).toMatch('brauchen einen Dachstuhl');
    const roofFrame = { rafters: 20, rafterB: 100, rafterH: 160, purlinB: 180, purlinH: 270 };
    const steep = parseSource(JSON.stringify({ ...doc, roofFrame, dormers: [{ ...dormer, pitch: 40 }] }));
    expect(steep.ok && checkSource(steep.source).errors.join()).toMatch('pitch muss zwischen 0');
  });

  it('reads ties with their defaults and refuses trimmers across the ridge', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const roofFrame = {
      rafters: 20, rafterB: 100, rafterH: 160, purlinB: 180, purlinH: 270,
      ties: { insulation: true }, trimmers: [{ rafters: [14, 18], y: [5000, 7000] }],
    };
    const parsed = parseSource(JSON.stringify({ ...doc, roofFrame }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.source.roofFrame?.ties).toEqual({ b: 50, h: 160, notch: 40, play: 20, deck: 24, insulation: true, lining: 0 });
    expect(checkSource(parsed.source).errors.join()).toMatch('ganz auf einer Seite des Firsts');
  });

  it('refuses a chimney outside the house and warns about a rafter running through it', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const roofFrame = { rafters: 20, rafterB: 100, rafterH: 160, purlinB: 180, purlinH: 270 };
    const chimney = { name: 'Kaminkopf', x0: 9000, y0: 7055, x1: 10625, y1: 7565, above: 400 };
    const bare = parseSource(JSON.stringify({ ...doc, roofFrame, chimneys: [chimney] }));
    expect(bare.ok && checkSource(bare.source).warnings.filter((w) => w.includes('Wechsel'))).toHaveLength(3);
    const trimmed = parseSource(JSON.stringify({
      ...doc, roofFrame: { ...roofFrame, trimmers: [{ rafters: [14, 18], y: [7005, 7615] }] }, chimneys: [chimney],
    }));
    expect(trimmed.ok && checkSource(trimmed.source).warnings.filter((w) => w.includes('Wechsel'))).toEqual([]);
    const outside = parseSource(JSON.stringify({ ...doc, chimneys: [{ ...chimney, x1: 13000 }] }));
    expect(outside.ok && checkSource(outside.source).errors.join()).toMatch('innerhalb der Außenwände');
  });

  it('refuses a window frame on a door or thicker than half the opening', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const west = doc.walls.find((w: { id: string }) => w.id === 'eg-aussenwand-west');
    west.openings[0].frame = { t: 1100 };
    west.openings[1].frame = { t: 50, out: 200 };
    const parsed = parseSource(JSON.stringify(doc));
    const errors = parsed.ok ? checkSource(parsed.source).errors.join('\n') : '';
    expect(errors).toMatch('Öffnung 1: frame.t muss größer als 0');
    expect(errors).toMatch('Öffnung 2: frame gibt es nur an Fenstern');
  });

  it('refuses a sliding door on a window or running across its wall', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const west = doc.walls.find((w: { id: string }) => w.id === 'eg-aussenwand-west');
    west.openings[0].slide = { open: 'N', face: 'E' };
    west.openings[1].slide = { open: 'W', face: 'E' };
    const parsed = parseSource(JSON.stringify(doc));
    const errors = parsed.ok ? checkSource(parsed.source).errors.join('\n') : '';
    expect(errors).toMatch('Öffnung 1: slide gibt es nur an Türen');
    expect(errors).toMatch('Öffnung 2: slide.open muss S oder N sein, slide.face W oder E');
    west.openings[0].slide = undefined;
    west.openings[0].leaf = false;
    west.openings[1].slide = { face: 'E', split: 7000 };
    const worse = parseSource(JSON.stringify(doc));
    const more = worse.ok ? checkSource(worse.source).errors.join('\n') : '';
    expect(more).toMatch('Öffnung 1: leaf gibt es nur an Türen');
    expect(more).toMatch('Öffnung 2: slide.split muss zwischen from und to liegen');
    west.openings[1].slide = { open: 'up', face: 'E' };
    const bad = parseSource(JSON.stringify(doc));
    expect(bad.ok ? '' : bad.errors.join()).toMatch('slide.open: N, S, W oder E erwartet');
  });

  it('builds the same rooms as tools/model/build_rooms.py', () => {
    const { source } = istSource();
    const reference = JSON.parse(read('rooms-ist.json'));
    expect(buildRooms(source, reference.generatedAt)).toEqual(reference);
  });

  it('is laid out exactly as tools/model/hausdatei.py writes it', () => {
    const { text } = istSource();
    expect(formatSource(JSON.parse(text)) === text).toBe(true);
    expect(formatSource(JSON.parse(read('haus-soll.json'))) === read('haus-soll.json')).toBe(true);
  });

  it('passes its own checks', () => {
    const { source } = istSource();
    expect(checkSource(source).errors).toEqual([]);
  });
});

describe('parseSource', () => {
  it('refuses a file that is not a house file', () => {
    const result = parseSource('{"prims": []}');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch('keine Hausdatei');
  });

  it('refuses broken JSON with a readable message', () => {
    const result = parseSource('{"format": "reno-haus/1",');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch('kein gültiges JSON');
  });

  it('names the wall and the field that is wrong', () => {
    const result = parseSource(edited((doc) => {
      (doc.walls[3] as unknown as Record<string, unknown>).x1 = 'viel';
    }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toMatch('eg-aussenwand-ost (walls[3]).x1');
  });
});

describe('checkSource', () => {
  it('finds an opening that sticks out of its wall', () => {
    const parsed = parseSource(edited((doc) => {
      doc.walls[0].openings[0].to = 9000;
    }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(checkSource(parsed.source).errors.join('\n')).toMatch('liegt nicht in der Wand');
  });

  it('finds a room cut by a wall', () => {
    const parsed = parseSource(edited((doc) => {
      const room = doc.rooms.find((r) => r.id === 'eg-wohnzimmer');
      if (room) room.rects = [[400, 400, 8245, 6000]];
    }));
    if (!parsed.ok) throw new Error('parse failed');
    const errors = checkSource(parsed.source).errors.join('\n');
    expect(errors).toMatch('eg-wohnzimmer');
    expect(errors).toMatch('geht durch den Raum');
  });
});

describe('prepareImport', () => {
  it('builds, versions and reports a moved wall', () => {
    const { source: base } = istSource();
    const text = edited((doc) => {
      const wall = doc.walls.find((w) => w.id === 'eg-gard-wc-13');
      if (!wall) throw new Error('wall missing');
      wall.x0 += 20;
      wall.x1 += 20;
      doc.note = 'Wand verschoben';
    });
    const result = prepareImport({ text, base, version: '0.26', today: '2026-09-24' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scene.meta.version).toBe('0.26');
    expect(result.scene.meta.note).toBe('Wand verschoben');
    expect(result.changes.join('\n')).toMatch('x0 8870 → 8890');
    expect(JSON.parse(result.sourceText).version).toBe('0.26');
    expect(result.removedRoomIds).toEqual([]);
  });

  it('refuses an import with errors and builds nothing', () => {
    const { source: base } = istSource();
    const text = edited((doc) => {
      doc.walls[0].openings[0].from = -500;
    });
    const result = prepareImport({ text, base, version: '0.26', today: '2026-09-24' });
    expect(result.ok).toBe(false);
  });

  it('reports removed room ids', () => {
    const { source: base } = istSource();
    const text = edited((doc) => {
      doc.rooms = doc.rooms.filter((r) => r.id !== 'eg-speise');
    });
    const result = prepareImport({ text, base, version: '0.26', today: '2026-09-24' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.removedRoomIds).toEqual(['eg-speise']);
  });

  it('does not ask for confirmation when the Aktuell state drops a room', () => {
    const { source: ist } = istSource();
    const base = { ...ist, variant: 'aktuell' as const };
    const text = edited((doc) => {
      doc.variant = 'aktuell';
      doc.rooms = doc.rooms.filter((r) => r.id !== 'eg-speise');
    });
    const result = prepareImport({ text, base, version: '0.1', today: '2026-09-28' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.removedRoomIds).toEqual([]);
    expect(result.changes.join('\n')).toMatch('Raum entfernt: eg-speise');
  });

  it('warns when the file is based on an older version than the one in use', () => {
    const { source } = istSource();
    const base = { ...source, version: '0.30' };
    const result = prepareImport({ text: read('haus-ist.json'), base, version: '0.31', today: '2026-09-24' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings[0]).toMatch('beruht auf v0.27');
  });
});

describe('diffSources', () => {
  it('says nothing changed for the same file', () => {
    const { source } = istSource();
    expect(diffSources(source, source).changes).toEqual([]);
  });
});

describe('nextVersion', () => {
  it('counts the last segment up', () => {
    expect(nextVersion('0.25')).toBe('0.26');
    expect(nextVersion('0.99')).toBe('0.100');
    expect(nextVersion('0.0')).toBe('0.1');
    expect(nextVersion('1')).toBe('1.1');
  });
});

describe('buildDxf', () => {
  it('writes every floor on its own layers, in mm', () => {
    const { source } = istSource();
    const dxf = buildDxf(source);
    expect(dxf).toMatch('$INSUNITS');
    expect(dxf).toMatch('EG_WAND_A');
    expect(dxf).toMatch('KG_RAUMTEXT');
    expect(dxf).toMatch('Essk\\U+00FCche');
    expect(dxf.trimEnd().endsWith('EOF')).toBe(true);
  });
});

describe('buildPlanSvg', () => {
  it('draws the same plans as tools/model/build_plans_svg.py, byte for byte', () => {
    for (const variant of ['ist', 'soll'] as const) {
      const parsed = parseSource(read(`haus-${variant}.json`));
      if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
      const rooms = buildRooms(parsed.source, '');
      for (const floor of PLAN_FLOORS) {
        const committed = read(join('plans', `${variant}-${floor}.svg`));
        const mine = buildPlanSvg(parsed.source, rooms, floor, parsed.source.version);
        expect(`${variant}-${floor} ${mine === committed}`).toBe(`${variant}-${floor} true`);
      }
    }
  });

  // testdata/plans/ist-EG-schiebetuer.svg: build_plans_svg.py on haus-ist.json with the sliding
  // doors and the doors without a leaf of ist-dachstuhl.json
  it('draws sliding doors like tools/model/build_plans_svg.py', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const reference = JSON.parse(read('ist-dachstuhl.json'));
    for (const [id, k, slide] of reference.slides as [string, number, object][]) {
      doc.walls.find((w: { id: string }) => w.id === id).openings[k].slide = slide;
    }
    for (const [id, k] of reference.noLeaf as [string, number][]) {
      doc.walls.find((w: { id: string }) => w.id === id).openings[k].leaf = false;
    }
    const parsed = parseSource(JSON.stringify(doc));
    if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
    const svg = buildPlanSvg(parsed.source, buildRooms(parsed.source, ''), 'EG', parsed.source.version);
    expect(svg.match(/class="slide-leaf"/g)).toHaveLength(6);
    expect(svg === read(join('plans', 'ist-EG-schiebetuer.svg'))).toBe(true);
  });

  it('follows a moved wall', () => {
    const parsed = parseSource(edited((doc) => {
      const wall = doc.walls.find((w) => w.id === 'eg-gard-wc-13');
      if (!wall) throw new Error('wall missing');
      wall.x0 += 20;
      wall.x1 += 20;
    }));
    if (!parsed.ok) throw new Error('parse failed');
    const svg = buildPlanSvg(parsed.source, buildRooms(parsed.source, ''), 'EG', '0.26');
    expect(svg).toMatch('x="8890"');
    expect(svg).toMatch('Modell v0.26');
  });
});

describe('pyFixed', () => {
  it('formats like Python f-strings', () => {
    expect(pyFixed(2.5)).toBe('2');
    expect(pyFixed(3.5)).toBe('4');
    expect(pyFixed(-0.3)).toBe('-0');
    // 12.995 is really 12.99499… in binary, so Python says 12.99
    expect(pyFixed(12.995, 2)).toBe('12.99');
    expect(pyFixed(12.345, 1)).toBe('12.3');
  });
});

describe('the Soll house file', () => {
  it('carries planned rooms without geometry and the Ist -> Soll mapping', () => {
    const parsed = parseSource(read('haus-soll.json'));
    if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
    const technik = parsed.source.rooms.find((room) => room.id === 'kg-technik');
    expect(technik?.rects).toEqual([]);
    expect(parsed.source.roomMap?.['kg-heizung']).toBe('kg-technik');
    const checked = checkSource(parsed.source);
    expect(checked.errors).toEqual([]);
    expect(checked.warnings.join('\n')).toMatch('kg-technik');
    // no area for a room without rectangles, as build_rooms.py writes it
    const rooms = buildRooms(parsed.source, '');
    expect(rooms.rooms.find((room) => room.id === 'kg-technik')?.areaM2).toBeUndefined();
    expect(JSON.parse(read('rooms-soll.json')).rooms).toEqual(rooms.rooms);
  });

  it('refuses a mapping onto a room that does not exist', () => {
    const doc = JSON.parse(read('haus-soll.json'));
    doc.roomMap['kg-heizung'] = 'kg-gibtsnicht';
    const parsed = parseSource(JSON.stringify(doc));
    if (!parsed.ok) throw new Error('parse failed');
    expect(checkSource(parsed.source).errors.join('\n')).toMatch('kg-gibtsnicht');
  });
});

describe('the Aktuell variant', () => {
  it('is a house file like the others and builds', () => {
    const doc = JSON.parse(read('haus-ist.json'));
    const text = JSON.stringify({ ...doc, variant: 'aktuell', version: '0.0' });
    const result = prepareImport({ text, base: null, version: '0.0', today: '2026-09-25' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.variant).toBe('aktuell');
      expect(result.scene.meta.version).toBe('0.0');
      expect(buildPlanSvg(result.source, result.rooms, 'EG', '0.0')).toMatch('Aktuell · Modell v0.0');
    }
  });
});
