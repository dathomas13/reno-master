/**
 * The furniture of the planned house.
 *
 * It lives in one document, meta/moebel-soll, next to the published models but not in
 * them: moving a chair is not a new model version, and the house file stays what it is.
 * Every piece and every loaded model file is one entry of a map in that document
 * (`items.<id>`, `models.<id>`), written as a whole - so the two phones can arrange
 * different rooms at the same time. Writes go into the Firestore queue like everything
 * else and work offline.
 *
 * Model files (glTF binary) go through the outbox to the file store, like photos, and are
 * read back through the same local cache - once seen, a model also shows offline.
 */
import { removeMapEntries, replaceFields, setMapEntries, watchDoc } from '@/firebase/db';
import { COL } from './types';
import { enqueue, removeJobsForPaths } from '@/offline/outbox';
import { readFileBytes } from '@/offline/fileUrls';
import { debugLog } from '@/platform/debugLog';
import { newId } from '@/lib/ids';
import {
  modelPath,
  parseFurnitureDoc,
  stateEntries,
  storedEntry,
  variantFurniture,
  type FurnitureItem,
  type FurnitureModel,
  type FurnitureState,
} from '@/modules/furniture/placement';

export const FURNITURE_DOC = 'moebel-soll';

/** the document of the furniture of a variant of the Plan (its id is modell-variante-…) */
export function draftFurnitureDoc(draftId: string): string {
  return `moebel-${draftId}`;
}

/**
 * Where furniture is written: the Plan, or a variant. `seed` is set while a variant still
 * shows the Plan's furniture - the first write then copies that whole arrangement into the
 * variant's own document, so a change in a variant never reaches the Plan.
 */
export interface FurnitureTarget {
  doc: string;
  seed: FurnitureState | null;
  /** a variant: model files are shared with the Plan and never deleted from here */
  draftId: string | null;
}

export const PLAN_TARGET: FurnitureTarget = { doc: FURNITURE_DOC, seed: null, draftId: null };

/**
 * The furniture on screen, live: the Plan's, or with `draftId` the variant's - its own once
 * it has one, the Plan's until then.
 */
export function watchFurniture(
  draftId: string | null,
  onData: (state: FurnitureState, target: FurnitureTarget) => void,
  onError?: (error: Error) => void,
): () => void {
  if (!draftId) {
    return watchDoc<Record<string, unknown>>(COL.meta, FURNITURE_DOC, (raw) => onData(parseFurnitureDoc(raw), PLAN_TARGET), onError);
  }
  const doc = draftFurnitureDoc(draftId);
  let plan: FurnitureState | null = null;
  let variant: Record<string, unknown> | null | undefined;
  const emit = () => {
    if (plan === null || variant === undefined) return;
    const { state, own } = variantFurniture(variant, plan);
    onData(state, { doc, seed: own ? null : state, draftId });
  };
  const stopPlan = watchDoc<Record<string, unknown>>(COL.meta, FURNITURE_DOC, (raw) => {
    plan = parseFurnitureDoc(raw);
    emit();
  }, onError);
  const stopVariant = watchDoc<Record<string, unknown>>(COL.meta, doc, (raw) => {
    variant = raw;
    emit();
  }, onError);
  return () => {
    stopPlan();
    stopVariant();
  };
}

/**
 * Firestore only answers a write once the server has it - offline that is never, but the
 * write is safe in its queue the moment it is made. So nobody waits for it; a refusal
 * (rules, quota) is logged, the screen already shows the new state from the local cache.
 */
function fireAndLog(write: Promise<unknown>, what: string): void {
  void write.catch((error: unknown) => {
    debugLog('moebel', `${what} fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`);
  });
}

/** variant documents this device has already given their own furniture */
const seeded = new Set<string>();

type Entry = { field: 'items' | 'models'; key: string; value: Record<string, unknown> };

/**
 * Writes entries and removes others. A variant without its own furniture gets the whole
 * arrangement it shows first, minus what is removed, in the same write.
 */
function write(target: FurnitureTarget, entries: Entry[], removed: { field: 'items' | 'models'; key: string }[], what: string): void {
  // until the new document comes back from the cache, a second change must not copy again
  if (target.seed && !seeded.has(target.doc)) {
    seeded.add(target.doc);
    const gone = new Set(removed.map((entry) => `${entry.field}.${entry.key}`));
    const changed = new Set(entries.map((entry) => `${entry.field}.${entry.key}`));
    const copy = stateEntries(target.seed).filter((entry) => {
      const key = `${entry.field}.${entry.key}`;
      return !gone.has(key) && !changed.has(key);
    });
    fireAndLog(setMapEntries(COL.meta, target.doc, [...copy, ...entries], { own: true, copiedFrom: FURNITURE_DOC }), what);
    return;
  }
  if (entries.length) fireAndLog(setMapEntries(COL.meta, target.doc, entries), what);
  if (removed.length) fireAndLog(removeMapEntries(COL.meta, target.doc, removed), what);
}

export function saveFurnitureItems(target: FurnitureTarget, items: FurnitureItem[]): void {
  if (!items.length) return;
  write(target, items.map((item) => ({ field: 'items', key: item.id, value: storedEntry(item) })), [], 'Möbel speichern');
}

export function saveFurnitureItem(target: FurnitureTarget, item: FurnitureItem): void {
  saveFurnitureItems(target, [item]);
}

export function deleteFurnitureItem(target: FurnitureTarget, id: string): void {
  write(target, [], [{ field: 'items', key: id }], 'Möbel löschen');
}

/**
 * Stores a model file: the file goes into the upload queue, its entry into the document
 * right away - this device shows it from the local copy until the upload is through.
 */
export async function addFurnitureModel(
  target: FurnitureTarget,
  file: Blob,
  info: { name: string; w: number; d: number; h: number; json: boolean },
): Promise<FurnitureModel> {
  const id = newId();
  const storagePath = modelPath(id, info.json ? 'gltf' : 'glb');
  const model: FurnitureModel = {
    id,
    name: info.name,
    storagePath,
    w: info.w,
    d: info.d,
    h: info.h,
    bytes: file.size,
    uploadState: 'pending',
  };
  const value = storedEntry(model);
  await enqueue({
    id: `moebel-${id}`,
    storagePath,
    contentType: info.json ? 'model/gltf+json' : 'model/gltf-binary',
    blob: file,
    docCollection: COL.meta,
    docId: target.doc,
    docField: `models.${id}.uploadState`,
  });
  write(target, [{ field: 'models', key: id, value }], [], 'Modell speichern');
  return model;
}

/**
 * removes a model entry; the caller makes sure no piece uses it any more. Only the entry:
 * the file stays in the store, because variants of the Plan share model files with it, and
 * a piece in one of them may still need it.
 */
export function deleteFurnitureModel(target: FurnitureTarget, model: FurnitureModel): void {
  write(target, [], [{ field: 'models', key: model.id }], 'Modell löschen');
  // an upload still waiting is for nobody now
  if (model.uploadState === 'pending' && !target.draftId) void removeJobsForPaths([model.storagePath]);
}

/** the bytes of a model file: from the queue, the local cache or the file store; null offline */
export async function readModelFile(model: FurnitureModel): Promise<ArrayBuffer | null> {
  try {
    const bytes = await readFileBytes(model.storagePath);
    if (!bytes) return null;
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  } catch (error) {
    debugLog('moebel', `Modell ${model.id} nicht lesbar: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** the first snapshot of a document, from the local cache when offline */
function readOnce(doc: string): Promise<Record<string, unknown> | null> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | null = null;
    let done = false;
    stop = watchDoc<Record<string, unknown>>(COL.meta, doc, (raw) => {
      if (done) return;
      done = true;
      resolve(raw);
      queueMicrotask(() => stop?.());
    }, (error) => {
      if (!done) reject(error);
    });
  });
}

/**
 * A variant copied from another one takes that one's own furniture along; one that still
 * shows the Plan's keeps showing it.
 */
export async function copyDraftFurniture(fromDraftId: string, toDraftId: string): Promise<void> {
  const raw = await readOnce(draftFurnitureDoc(fromDraftId));
  const { state, own } = variantFurniture(raw, { items: [], models: [] });
  if (!own) return;
  await replaceFields(COL.meta, draftFurnitureDoc(toDraftId), {
    own: true,
    copiedFrom: draftFurnitureDoc(fromDraftId),
    ...mapsOf(state),
  });
}

/**
 * A variant went into the Plan: its own furniture becomes the Plan's, whole. A variant
 * without its own furniture showed the Plan's, so nothing changes.
 */
export async function takeOverDraftFurniture(draftId: string): Promise<boolean> {
  const raw = await readOnce(draftFurnitureDoc(draftId));
  const { state, own } = variantFurniture(raw, { items: [], models: [] });
  if (!own) return false;
  await replaceFields(COL.meta, FURNITURE_DOC, mapsOf(state));
  return true;
}

function mapsOf(state: FurnitureState): { items: Record<string, unknown>; models: Record<string, unknown> } {
  const items: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  for (const entry of stateEntries(state)) (entry.field === 'items' ? items : models)[entry.key] = entry.value;
  return { items, models };
}
