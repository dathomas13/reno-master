/**
 * Variants of the Plan: alternatives to the published Soll model that can be looked at,
 * switched between, kept up to date with the Plan and merged into it - like branches in git.
 *
 * Each variant is one document meta/modell-variante-<id> (PLAN.md 5.16) holding its house
 * file (`source`) and the house file of the Plan it last started from (`base`). The pair
 * is what makes a three-way merge possible (modelBuild/merge.ts):
 * - "Änderungen aus dem Plan übernehmen": merge(base, variant, Plan) becomes the variant,
 *   and the Plan becomes its new base,
 * - "In den Plan übernehmen": merge(base, Plan, variant) goes through the ordinary import
 *   (check, change list, 3D preview, new version); publishing it makes the variant equal to
 *   the new Plan (modelExchange.publishPrepared).
 *
 * A variant is never published and never changes the rooms entries link to: it is shown
 * through the preview slot of the Soll model (models.ts), in 3D and in the 2D plans.
 */
import { patchDoc, removeDoc, saveDoc, watchCollection, where } from '@/firebase/db';
import { newId } from '@/lib/ids';
import { today } from '@/lib/date';
import {
  formatSource,
  mergeHouse,
  parseSource,
  prepareImport,
  sameHouse,
  type MergeConflict,
  type MergeSide,
} from '@/modules/modelBuild';
import type { RoomDoc, SceneDoc } from '@/modules/viewer3d/houseScene';
import { COL, type BaseDoc } from './types';
import { clearPreview, loadSource, previewOf, setPreview } from './models';
import { prepareModelImport, type PreparedImport } from './modelExchange';
import { syncModel } from './modelSync';
import { copyDraftFurniture } from './furniture';

export const DRAFT_KIND = 'model-draft';
const DOC_PREFIX = 'modell-variante-';

export interface ModelDraft {
  /** the id of its document in meta */
  id: string;
  name: string;
  /** what the variant is about, one or two sentences */
  note: string;
  /** its house file (reno-haus/1) as text */
  source: string;
  /** the house file of the Plan it last started from or was brought up to date with */
  base: string;
  baseVersion: string;
  /** set after it went into the Plan, until it is changed again */
  mergedVersion: string;
  updatedAt: string | null;
  updatedBy: string;
  createdBy: string;
}

function toIso(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export function draftFromDoc(raw: Record<string, unknown> | null): ModelDraft | null {
  if (!raw || raw.kind !== DRAFT_KIND || typeof raw.id !== 'string') return null;
  if (typeof raw.source !== 'string' || raw.source === '') return null;
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : '');
  return {
    id: raw.id,
    name: text('name') || 'Variante',
    note: text('note'),
    source: raw.source,
    base: text('base') || raw.source,
    baseVersion: text('baseVersion'),
    mergedVersion: text('mergedVersion'),
    updatedAt: toIso(raw.updatedAt),
    updatedBy: text('updatedBy'),
    createdBy: text('createdBy'),
  };
}

/** the document as written */
interface DraftDoc extends BaseDoc {
  kind: typeof DRAFT_KIND;
  variant: 'soll';
  name: string;
  note: string;
  source: string;
  base: string;
  baseVersion: string;
  mergedVersion: string;
}

/** every variant, by name */
export function watchDrafts(onData: (drafts: ModelDraft[]) => void, onError?: (error: Error) => void): () => void {
  return watchCollection<Record<string, unknown>>(
    COL.meta,
    [where('kind', '==', DRAFT_KIND)],
    (rows) => onData(rows
      .map(draftFromDoc)
      .filter((draft): draft is ModelDraft => draft !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))),
    onError,
  );
}

/** the published Plan on this device: its house file as text and as JSON */
export interface MainPlan {
  text: string;
  version: string;
  raw: Record<string, unknown>;
}

export async function loadMainPlan(sync = true): Promise<MainPlan> {
  // asks the database first, so a merge never starts from an outdated Plan
  if (sync) await syncModel('soll').catch(() => null);
  const stored = await loadSource('soll');
  if (!stored) throw new Error('Auf diesem Gerät ist noch kein Plan mit Hausdatei. Einmal online öffnen.');
  return { text: stored.text, version: stored.version, raw: readJson(stored.text) };
}

function readJson(text: string): Record<string, unknown> {
  const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as unknown;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Die Hausdatei ist kein JSON-Objekt.');
  return raw as Record<string, unknown>;
}

/** where a variant stands against the Plan */
export interface DraftStatus {
  /** the Plan changed since the variant last took it over */
  behind: boolean;
  /** the variant differs from the Plan at all */
  differs: boolean;
}

export function draftStatus(draft: ModelDraft, main: MainPlan | null): DraftStatus {
  if (!main) return { behind: false, differs: true };
  try {
    return {
      behind: !sameHouse(readJson(draft.base), main.raw),
      differs: !sameHouse(readJson(draft.source), main.raw),
    };
  } catch {
    return { behind: false, differs: true };
  }
}

/**
 * A new variant: a copy of the Plan, or of another variant (then with that one's base).
 * The id comes back at once; `written` settles when the server has it - offline that is
 * later, the local cache shows the variant right away.
 */
export function createDraft(name: string, from: ModelDraft | null, main: MainPlan): { id: string; written: Promise<string> } {
  const id = `${DOC_PREFIX}${newId()}`;
  const written = saveDoc<DraftDoc>(COL.meta, {
    id,
    kind: DRAFT_KIND,
    variant: 'soll',
    name: name.trim(),
    note: from ? `Kopie von „${from.name}“` : '',
    source: from ? from.source : main.text,
    base: from ? from.base : main.text,
    baseVersion: from ? from.baseVersion : main.version,
    mergedVersion: '',
  });
  // a copy of a variant takes its furniture along; not awaited, offline it waits in the queue
  if (from) void copyDraftFurniture(from.id, id).catch(() => undefined);
  return { id, written };
}

export function renameDraft(id: string, name: string, note: string): Promise<void> {
  return patchDoc(COL.meta, id, { name: name.trim(), note: note.trim() });
}

/** a new house file for the variant, e.g. read from a file - its base stays */
export function saveDraftSource(id: string, text: string): Promise<void> {
  return patchDoc(COL.meta, id, { source: text, mergedVersion: '' });
}

/** writes a deleted variant back with the same id (Rückgängig) */
export function restoreDraft(draft: ModelDraft): Promise<string> {
  return saveDoc<DraftDoc>(COL.meta, {
    id: draft.id,
    kind: DRAFT_KIND,
    variant: 'soll',
    name: draft.name,
    note: draft.note,
    source: draft.source,
    base: draft.base,
    baseVersion: draft.baseVersion,
    mergedVersion: draft.mergedVersion,
  });
}

// ------------------------------------------------------------------ merging

export interface DraftMerge {
  /** the merged house file, formatted; holds ours where a conflict is undecided */
  text: string;
  /** the conflicts still to decide */
  conflicts: MergeConflict[];
  /** every conflict met, so the decided ones stay on screen */
  all: MergeConflict[];
  /** the Plan it was merged with */
  main: MainPlan;
}

/** the side a person reads for "ours" and "theirs" in each direction */
export const SIDE_NAMES = {
  /** Plan into the variant: ours is the variant */
  update: (draft: ModelDraft) => ({ ours: `Variante „${draft.name}“`, theirs: 'Plan' }),
  /** variant into the Plan: ours is the Plan */
  publish: (draft: ModelDraft) => ({ ours: 'Plan', theirs: `Variante „${draft.name}“` }),
};

/** the changes of the Plan since the variant's base, merged into the variant */
export function mergeMainIntoDraft(
  draft: ModelDraft, main: MainPlan, resolutions: Record<string, MergeSide> = {},
): DraftMerge {
  const ours = readJson(draft.source);
  const outcome = mergeHouse(readJson(draft.base), ours, main.raw, resolutions);
  const text = formatSource({ ...outcome.merged, version: main.version, note: ours.note ?? '' });
  return { text, conflicts: outcome.conflicts, all: outcome.all, main };
}

/** stores a finished update: the merged file, and the Plan as the new base */
export function applyDraftUpdate(draft: ModelDraft, merge: DraftMerge): Promise<void> {
  if (merge.conflicts.length > 0) return Promise.reject(new Error('Es sind noch Unterschiede zu entscheiden.'));
  return patchDoc(COL.meta, draft.id, {
    source: merge.text,
    base: merge.main.text,
    baseVersion: merge.main.version,
    mergedVersion: '',
  });
}

/** the variant's changes since its base, merged into the Plan */
export function mergeDraftIntoMain(
  draft: ModelDraft, main: MainPlan, resolutions: Record<string, MergeSide> = {},
): DraftMerge {
  const outcome = mergeHouse(readJson(draft.base), main.raw, readJson(draft.source), resolutions);
  const note = `Variante „${draft.name}“ übernommen${draft.note ? `: ${draft.note}` : ''}`;
  const text = formatSource({ ...outcome.merged, version: main.version, note });
  return { text, conflicts: outcome.conflicts, all: outcome.all, main };
}

/** checks and builds the merged Plan like an imported file; published from the import list */
export async function prepareDraftPublish(draft: ModelDraft, merge: DraftMerge): Promise<PreparedImport> {
  if (merge.conflicts.length > 0) throw new Error('Es sind noch Unterschiede zu entscheiden.');
  const prepared = await prepareModelImport(`Variante „${draft.name}“`, merge.text);
  return { ...prepared, draft: { id: draft.id, name: draft.name } };
}

// ------------------------------------------------------------------ looking at one

/** the variant shown instead of the Plan right now, if any */
export function shownDraft(): { id: string; name: string; updatedAt: string } | null {
  return previewOf('soll')?.draft ?? null;
}

/**
 * Builds a variant and shows it in place of the Plan, in 3D and in the 2D plans, until
 * showPlan() or a reload. Returns the warnings of the build; throws with the errors.
 */
export function showDraft(draft: ModelDraft, main: MainPlan | null): string[] {
  const parsedBase = main ? parseSource(main.text) : null;
  const result = prepareImport({
    text: draft.source,
    base: parsedBase?.ok ? parsedBase.source : null,
    version: draft.baseVersion || '0',
    today: today(),
  });
  if (!result.ok) throw new Error(`Die Variante „${draft.name}“ lässt sich nicht bauen: ${result.errors.join(' · ')}`);
  setPreview('soll', {
    version: result.version,
    scene: result.scene as SceneDoc,
    rooms: result.rooms as RoomDoc,
    source: result.source,
    draft: { id: draft.id, name: draft.name, updatedAt: draft.updatedAt ?? '' },
  });
  return result.warnings;
}

/** back to the published Plan, if a variant is shown */
export function showPlan(): void {
  if (shownDraft()) clearPreview('soll');
}

export function deleteDraft(id: string): Promise<void> {
  if (shownDraft()?.id === id) showPlan();
  return removeDoc(COL.meta, id);
}

/**
 * A house file read from a file for a variant: it must be a Plan that builds. Returns the
 * text as it is stored (canonical layout).
 */
export function checkDraftFile(text: string, main: MainPlan | null): string {
  const parsed = parseSource(text);
  if (!parsed.ok) throw new Error(parsed.errors.join(' · '));
  if (parsed.source.variant !== 'soll') throw new Error(`Das ist eine Hausdatei für „${parsed.source.variant}“, nicht für den Plan.`);
  const base = main ? parseSource(main.text) : null;
  const built = prepareImport({ text, base: base?.ok ? base.source : null, version: parsed.source.version, today: today() });
  if (!built.ok) throw new Error(built.errors.join(' · '));
  return formatSource(readJson(text));
}
