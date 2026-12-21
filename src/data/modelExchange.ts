/**
 * Export and import of the house model - the way to edit it outside the app.
 *
 * Export packs what an outside tool needs into one ZIP: the instructions, the house file
 * of each variant and the floor plans as DXF. Import takes the edited house file back (on
 * its own or inside the ZIP), checks and builds it on the device, and publishes it through
 * the Firestore channel of modelSync - no Python, no deploy. The plan behind it is
 * tools/model/PLAN-MODELL-WORKFLOW.md.
 */
import anleitung from '../../tools/model/ANLEITUNG-EXTERN.md?raw';
import { ZipWriter } from '@/lib/zip';
import { looksLikeZip, readZip } from '@/lib/unzip';
import { today } from '@/lib/date';
import {
  buildDxf,
  buildPlanSvg,
  buildRooms,
  nextVersion,
  PLAN_FLOORS,
  parseSource,
  prepareImport,
  type HouseSource,
  type ImportResult,
} from '@/modules/modelBuild';
import { compareVersions, VARIANT_LABEL, VARIANTS, type Variant } from './modelRelease';
import { activeRelease, clearPreview, loadSource, setPreview } from './models';
import { publishModel, syncAllModels, syncModel } from './modelSync';
import { patchDoc, removeDoc, watchDoc } from '@/firebase/db';
import { COL } from './types';
import { takeOverDraftFurniture } from './furniture';
import type { RoomDoc, SceneDoc } from '@/modules/viewer3d/houseScene';


export interface ExportArchive {
  name: string;
  data: Uint8Array;
  /** anything the user should know about what went in */
  notes: string[];
}

export async function buildExportArchive(now = new Date()): Promise<ExportArchive> {
  const chunks: Uint8Array[] = [];
  const zip = new ZipWriter((chunk) => {
    chunks.push(new Uint8Array(chunk));
  });
  const encode = (text: string) => new TextEncoder().encode(text);
  const notes: string[] = [];
  const versions: string[] = [];
  const files: [string, string][] = [];

  for (const variant of VARIANTS) {
    const source = await loadSource(variant);
    if (!source) {
      notes.push(`${VARIANT_LABEL[variant]}: auf diesem Gerät ist kein Modell mit Hausdatei.`);
      continue;
    }
    versions.push(`${VARIANT_LABEL[variant]} v${source.version}`);
    files.push([`haus-${variant}.json`, source.text]);
    const parsed = parseSource(source.text);
    if (parsed.ok) {
      files.push([`grundriss-${variant}.dxf`, buildDxf(parsed.source)]);
      const rooms = buildRooms(parsed.source, '');
      for (const floor of PLAN_FLOORS) {
        files.push([`grundriss-${variant}-${floor}.svg`, buildPlanSvg(parsed.source, rooms, floor, source.version)]);
      }
    }
  }
  if (files.length === 0) throw new Error('Es gibt kein Modell zum Exportieren.');

  const header = `> Export aus Reno Master vom ${today()}: ${versions.join(', ')}.\n\n`;
  await zip.add('ANLEITUNG.md', encode(header + anleitung), now);
  for (const [name, text] of files) await zip.add(name, encode(text), now);
  await zip.finish();

  const data = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    data.set(chunk, at);
    at += chunk.length;
  }
  return { name: `reno-modell-${today()}.zip`, data, notes };
}

/**
 * The house files among the chosen files: .json files directly, and every haus-*.json
 * (or any JSON that says it is a house file) inside a ZIP.
 */
export async function readImportFiles(files: File[]): Promise<{ name: string; text: string }[]> {
  const out: { name: string; text: string }[] = [];
  const decoder = new TextDecoder();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!looksLikeZip(bytes)) {
      out.push({ name: file.name, text: decoder.decode(bytes) });
      continue;
    }
    for (const entry of await readZip(bytes)) {
      const base = entry.name.split('/').pop() ?? entry.name;
      if (base.startsWith('.') || entry.name.startsWith('__MACOSX/') || !base.endsWith('.json')) continue;
      const text = decoder.decode(entry.data);
      if (/"format"\s*:\s*"reno-haus\/1"/.test(text)) out.push({ name: `${file.name} › ${base}`, text });
    }
  }
  return out;
}

export interface PreparedImport {
  fileName: string;
  result: ImportResult;
  /** the house file in use before, when the imported one changes nothing */
  unchanged: boolean;
  /** set when the file came in as a proposal over the API; publishing clears it */
  proposal?: Variant;
  /** set when this is a variant of the Plan merged into it; publishing marks the variant */
  draft?: { id: string; name: string };
}

/**
 * A house file sent in over the API (worker: propose_model, PUT /api/v1/model/<v>/proposal).
 * It waits in meta/model-vorschlag-<variant> until someone checks it here; the worker never
 * publishes, so the build, the change list and the version stay with the app.
 */
export interface ModelProposal {
  variant: Variant;
  source: string;
  note: string;
  /** the version the file says it is based on */
  basedOn: string;
  /** the version that was published when it came in */
  baseVersion: string;
  proposedBy: string;
  /** ISO time, or null while the server time is still pending */
  proposedAt: string | null;
}

export function proposalDocId(variant: Variant): string {
  return `model-vorschlag-${variant}`;
}

function toIso(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export function proposalFromDoc(variant: Variant, raw: Record<string, unknown> | null): ModelProposal | null {
  if (!raw || typeof raw.source !== 'string' || raw.source === '') return null;
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : '');
  return {
    variant,
    source: raw.source,
    note: text('note'),
    basedOn: text('basedOn'),
    baseVersion: text('baseVersion'),
    proposedBy: text('proposedBy'),
    proposedAt: toIso(raw.proposedAt),
  };
}

/** the open proposals of every variant, live */
export function watchModelProposals(onData: (proposals: ModelProposal[]) => void): () => void {
  const current = new Map<Variant, ModelProposal | null>();
  const emit = () => onData(VARIANTS.map((variant) => current.get(variant)).filter((p): p is ModelProposal => !!p));
  const stops = VARIANTS.map((variant) =>
    watchDoc<Record<string, unknown>>(
      COL.meta,
      proposalDocId(variant),
      (raw) => {
        current.set(variant, proposalFromDoc(variant, raw));
        emit();
      },
      () => {
        current.set(variant, null);
        emit();
      },
    ),
  );
  return () => stops.forEach((stop) => stop());
}

export function discardProposal(variant: Variant): Promise<void> {
  return removeDoc(COL.meta, proposalDocId(variant));
}

/**
 * The note sent with a proposal goes into the file, so scene, house file and release all
 * say the same - otherwise the file would still carry the note of the version it came from.
 */
export function withNote(text: string, note: string): string {
  if (!note.trim()) return text;
  try {
    const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return text;
    return JSON.stringify({ ...raw, note: note.trim() }, null, 2);
  } catch {
    return text;
  }
}

/** checks and builds a proposal exactly like an imported file */
export async function prepareProposal(proposal: ModelProposal): Promise<PreparedImport> {
  const label = `Vorschlag${proposal.proposedBy ? ` von ${proposal.proposedBy}` : ''}`;
  const prepared = await prepareModelImport(label, withNote(proposal.source, proposal.note));
  return { ...prepared, proposal: proposal.variant };
}

/**
 * The imports waiting for a decision. Kept here, not in the settings screen: looking at
 * one in the 3D view leaves that screen, and coming back must not mean importing again.
 * In memory only - a reload of the app drops them, like the preview itself.
 */
let pending: PreparedImport[] = [];

export function pendingImports(): PreparedImport[] {
  return pending;
}

export function setPendingImports(next: PreparedImport[]): void {
  pending = next;
}

/** fired on window when an import was queued from elsewhere (a variant going into the Plan) */
export const IMPORTS_EVENT = 'reno:imports';

/** queues a prepared import from outside the import section; it shows up there at once */
export function addPendingImport(item: PreparedImport): void {
  pending = [...pending.filter((entry) => !(item.draft && entry.draft?.id === item.draft.id)), item];
  try {
    window.dispatchEvent(new CustomEvent(IMPORTS_EVENT));
  } catch {
    // no window (tests)
  }
}

function fileVersion(text: string): string | null {
  try {
    const version = (JSON.parse(text.replace(/^\uFEFF/, '')) as { version?: unknown }).version;
    return typeof version === 'string' && /^\d+(\.\d+)*$/.test(version) ? version : null;
  } catch {
    return null;
  }
}

function variantOf(text: string): Variant | null {
  try {
    const variant = (JSON.parse(text.replace(/^\uFEFF/, '')) as { variant?: unknown }).variant;
    return VARIANTS.includes(variant as Variant) ? (variant as Variant) : null;
  } catch {
    return null;
  }
}

/**
 * Checks and builds one imported house file against the model in use.
 *
 * Asks the other channels first, so the new version is above anything another device may
 * have published in the meantime. Offline that step simply finds nothing new.
 */
export async function prepareModelImport(fileName: string, text: string): Promise<PreparedImport> {
  const variant = variantOf(text);
  let base: HouseSource | null = null;
  const known: string[] = [];
  if (variant) {
    await syncModel(variant).catch(() => null);
    const [source, active] = await Promise.all([loadSource(variant), activeRelease(variant)]);
    if (source) {
      const parsed = parseSource(source.text);
      if (parsed.ok) base = parsed.source;
      known.push(source.version);
    }
    if (active) known.push(active.version);
  }
  // the very first model of a variant keeps the number its file carries (0.0 for a new
  // start); after that the app counts on from the highest version it knows
  const version = known.length > 0
    ? nextVersion(known.reduce((best, v) => (compareVersions(v, best) > 0 ? v : best), '0'))
    : fileVersion(text) ?? '0.0';
  const result = prepareImport({ text, base, version, today: today() });
  const unchanged = result.ok && base !== null && result.changes.length === 0;
  return { fileName, result, unchanged };
}

/** shows the built model in the 3D view without publishing it */
export function previewImport(result: Extract<ImportResult, { ok: true }>): void {
  setPreview(result.variant, {
    version: result.version,
    scene: result.scene as SceneDoc,
    rooms: result.rooms as RoomDoc,
    source: result.source,
  });
}

/** publishes a built model to every device, with its house file */
export async function publishImport(result: Extract<ImportResult, { ok: true }>): Promise<void> {
  await publishModel({
    variant: result.variant,
    sceneJson: JSON.stringify(result.scene),
    roomsJson: JSON.stringify(result.rooms),
    sourceJson: result.sourceText,
    note: result.note,
  });
  clearPreview(result.variant);
  await syncAllModels();
}

/** publishes and, for a proposal, clears it - offline the removal waits in the queue */
export async function publishPrepared(item: PreparedImport, result: Extract<ImportResult, { ok: true }>): Promise<void> {
  await publishImport(result);
  // not awaited: offline the delete waits in the Firestore queue and would never resolve
  if (item.proposal) void discardProposal(item.proposal).catch(() => undefined);
  // the variant now is the Plan: it starts again from the new version, nothing is behind,
  // and its own furniture (if it has any) becomes the Plan's
  if (item.draft) {
    void takeOverDraftFurniture(item.draft.id).catch(() => undefined);
    void patchDoc(COL.meta, item.draft.id, {
      source: result.sourceText,
      base: result.sourceText,
      baseVersion: result.version,
      mergedVersion: result.version,
    }).catch(() => undefined);
  }
}
