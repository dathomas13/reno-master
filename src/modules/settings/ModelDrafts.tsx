import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  applyDraftUpdate,
  checkDraftFile,
  createDraft,
  deleteDraft,
  draftStatus,
  loadMainPlan,
  mergeDraftIntoMain,
  mergeMainIntoDraft,
  prepareDraftPublish,
  renameDraft,
  restoreDraft,
  saveDraftSource,
  showDraft,
  SIDE_NAMES,
  type DraftMerge,
  type MainPlan,
  type ModelDraft,
} from '@/data/modelDrafts';
import { useModelDrafts } from '@/data/useModelDrafts';
import { addPendingImport, readImportFiles } from '@/data/modelExchange';
import { MODEL_EVENT } from '@/data/models';
import type { MergeSide } from '@/modules/modelBuild';
import { Sheet } from '@/components/Sheet';
import { useToast, useUndoableDelete } from '@/components/Toast';
import { useRowActions } from '@/components/RowActions';
import { handOverFile } from '@/platform/shareFile';
import { MergeConflicts } from './MergeConflicts';

/** the Plan on this device, kept current while the section is open */
function useMainPlan(): MainPlan | null {
  const [main, setMain] = useState<MainPlan | null>(null);
  useEffect(() => {
    let active = true;
    const load = () => void loadMainPlan().then((next) => active && setMain(next)).catch(() => active && setMain(null));
    load();
    const onModel = (event: Event) => {
      const variant = (event as CustomEvent<{ variant?: string }>).detail?.variant;
      if (variant === 'soll') load();
    };
    window.addEventListener(MODEL_EVENT, onModel);
    return () => {
      active = false;
      window.removeEventListener(MODEL_EVENT, onModel);
    };
  }, []);
  return main;
}

function statusLine(draft: ModelDraft, main: MainPlan | null): string {
  const status = draftStatus(draft, main);
  if (draft.mergedVersion && !status.differs) return `in den Plan übernommen (v${draft.mergedVersion})`;
  const parts = [`beruht auf v${draft.baseVersion || '?'}`];
  if (status.behind) parts.push('Plan hat sich geändert');
  if (!status.differs) parts.push('noch gleich wie der Plan');
  return parts.join(' · ');
}

function fileName(draft: ModelDraft): string {
  const slug = draft.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `haus-soll-${slug || 'variante'}.json`;
}

/**
 * Variants of the Plan (modelDrafts.ts): alternatives that can be looked at in 3D and in
 * the plans, brought up to date with the Plan and merged into it. Kept down here in the
 * model settings on purpose - in daily use they are switched in the 3D view ("Plan").
 */
export function ModelDrafts() {
  const { drafts, error } = useModelDrafts(true);
  const main = useMainPlan();
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const rowActions = useRowActions();
  const navigate = useNavigate();
  const toast = useToast();
  const remove = useUndoableDelete();
  const location = useLocation();
  const section = useRef<HTMLDivElement>(null);

  // "Varianten verwalten" in the 3D view comes here
  useEffect(() => {
    if (location.hash === '#varianten') section.current?.scrollIntoView({ block: 'start' });
  }, [location.hash]);

  const open = drafts.find((draft) => draft.id === openId) ?? null;

  function look(draft: ModelDraft) {
    try {
      const warnings = showDraft(draft, main);
      if (warnings.length) toast(warnings[0]!);
      navigate('/3d?variant=soll');
    } catch (problem) {
      toast(problem instanceof Error ? problem.message : 'Die Variante lässt sich nicht bauen.');
    }
  }

  function drop(draft: ModelDraft) {
    setOpenId(null);
    remove(`Variante „${draft.name}“ gelöscht`, () => deleteDraft(draft.id), () => restoreDraft(draft));
  }

  return (
    <div ref={section} id="varianten" className="mt-4 border-t border-line/60 pt-3">
      <h3 className="font-medium text-sm">Varianten des Plans</h3>
      <p className="text-xs text-muted mt-1">
        Alternativen zum Plan zum Vergleichen, etwa „Vorschlag Papa“ und „Vorschlag Thomas“. Umgeschaltet
        wird im 3D mit einem zweiten Tipp auf „Plan“; die Grundrisse folgen. Jede Variante kann spätere
        Änderungen des Plans übernehmen und selbst in den Plan übernommen werden. Geändert wird sie per
        Hausdatei oder im Chat mit Claude.
      </p>

      {drafts.length > 0 && (
        <ul className="mt-2 divide-y divide-line/60">
          {drafts.map((draft) => (
            <li key={draft.id}>
              <button
                type="button"
                className="w-full text-left py-2 min-h-11"
                onClick={() => setOpenId(draft.id)}
                {...rowActions.bind(draft.name, [
                  { label: 'Im 3D ansehen', icon: 'cube', onSelect: () => look(draft) },
                  { label: 'Löschen', icon: 'trash', danger: true, onSelect: () => drop(draft) },
                ])}
              >
                <div className="text-sm">{draft.name}</div>
                <div className={`text-xs ${draftStatus(draft, main).behind ? 'text-warn' : 'text-muted'}`}>
                  {statusLine(draft, main)}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rowActions.sheet}
      {error && <p className="text-xs text-bad mt-2">{error}</p>}

      <button type="button" className="btn mt-2" onClick={() => setCreating(true)} disabled={!main}>
        Neue Variante
      </button>
      {!main && <p className="text-xs text-muted mt-1">Dafür braucht dieses Gerät den Plan mit Hausdatei.</p>}

      {creating && main && (
        <NewDraftSheet
          drafts={drafts}
          main={main}
          onClose={() => setCreating(false)}
          onCreated={(id, name) => {
            setCreating(false);
            setOpenId(id);
            toast(`Variante „${name}“ angelegt.`);
          }}
        />
      )}
      {open && (
        <DraftSheet
          key={open.id}
          draft={open}
          main={main}
          onClose={() => setOpenId(null)}
          onLook={() => look(open)}
          onDelete={() => drop(open)}
          onQueued={() => {
            setOpenId(null);
            // the change list, the 3D preview and "veröffentlichen" wait in "Modell bearbeiten"
            window.setTimeout(() => document.getElementById('import')?.scrollIntoView({ block: 'start' }), 50);
          }}
        />
      )}
    </div>
  );
}

function NewDraftSheet({ drafts, main, onClose, onCreated }: {
  drafts: ModelDraft[];
  main: MainPlan;
  onClose(): void;
  onCreated(id: string, name: string): void;
}) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');

  const toast = useToast();

  function create() {
    if (!name.trim()) return;
    const source = drafts.find((draft) => draft.id === from) ?? null;
    const { id, written } = createDraft(name, source, main);
    // not awaited: offline the write waits in the queue, the list has it from the cache
    void written.catch(() => toast('Die Variante ließ sich nicht speichern.'));
    onCreated(id, name.trim());
  }

  return (
    <Sheet open onClose={onClose} doneLabel="Abbrechen" title="Neue Variante">
      <div className="p-4">
        <label className="block text-sm">
          Name
          <input
            className="field mt-1"
            value={name}
            placeholder="z. B. Vorschlag Papa"
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="block text-sm mt-3">
          Ausgangspunkt
          <select className="field mt-1" value={from} onChange={(event) => setFrom(event.target.value)}>
            <option value="">Plan v{main.version}</option>
            {drafts.map((draft) => <option key={draft.id} value={draft.id}>Kopie von „{draft.name}“</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-primary w-full mt-4" disabled={!name.trim()} onClick={create}>
          Anlegen
        </button>
      </div>
    </Sheet>
  );
}

type Direction = 'update' | 'publish';

function DraftSheet({ draft, main, onClose, onLook, onDelete, onQueued }: {
  draft: ModelDraft;
  main: MainPlan | null;
  onClose(): void;
  onLook(): void;
  onDelete(): void;
  onQueued(): void;
}) {
  const toast = useToast();
  const [name, setName] = useState(draft.name);
  const [note, setNote] = useState(draft.note);
  const [direction, setDirection] = useState<Direction | null>(null);
  const [merge, setMerge] = useState<DraftMerge | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, MergeSide>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const status = draftStatus(draft, main);

  function save() {
    if (name.trim() && (name.trim() !== draft.name || note.trim() !== draft.note)) {
      void renameDraft(draft.id, name, note).catch(() => toast('Speichern hat nicht geklappt.'));
    }
    onClose();
  }

  async function begin(next: Direction) {
    setBusy(true);
    setProblem(null);
    try {
      const plan = await loadMainPlan();
      const result = next === 'update' ? mergeMainIntoDraft(draft, plan) : mergeDraftIntoMain(draft, plan);
      if (result.all.length === 0) {
        await finish(next, result);
        return;
      }
      setDirection(next);
      setResolutions({});
      setMerge(result);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'Das Zusammenführen ist fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  function decide(id: string, side: MergeSide) {
    if (!merge || !direction) return;
    const next = { ...resolutions, [id]: side };
    setResolutions(next);
    setMerge(direction === 'update' ? mergeMainIntoDraft(draft, merge.main, next) : mergeDraftIntoMain(draft, merge.main, next));
  }

  async function finish(which: Direction, result: DraftMerge) {
    setBusy(true);
    setProblem(null);
    try {
      if (which === 'update') {
        // not awaited: offline the write waits in the queue, the cache has it at once
        void applyDraftUpdate(draft, result).catch(() => toast('Speichern hat nicht geklappt.'));
        setMerge(null);
        setDirection(null);
        toast(`Änderungen aus dem Plan v${result.main.version} übernommen.`);
      } else {
        addPendingImport(await prepareDraftPublish(draft, result));
        onQueued();
        toast('Unter „Modell bearbeiten“ prüfen und veröffentlichen.');
      }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'Das Zusammenführen ist fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    try {
      await handOverFile(fileName(draft), new TextEncoder().encode(draft.source), 'application/json');
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : 'Teilen hat nicht geklappt.');
    }
  }

  async function readFile(files: File[]) {
    if (files.length === 0) return;
    setProblem(null);
    try {
      const [found] = await readImportFiles(files);
      if (!found) throw new Error('In der Auswahl ist keine Hausdatei.');
      const text = checkDraftFile(found.text, main);
      void saveDraftSource(draft.id, text).catch(() => toast('Speichern hat nicht geklappt.'));
      toast(`Hausdatei in „${draft.name}“ übernommen.`);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'Die Datei ließ sich nicht lesen.');
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  const sides = direction ? SIDE_NAMES[direction](draft) : null;

  return (
    <Sheet open onClose={save} onDone={save} title={draft.name}>
      <div className="p-4">
        {merge && direction && sides ? (
          <>
            <p className="text-sm">
              {direction === 'update'
                ? `Plan v${merge.main.version} und „${draft.name}“ haben dieselben Stellen verschieden geändert. Was gilt?`
                : `„${draft.name}“ und der Plan v${merge.main.version} haben dieselben Stellen verschieden geändert. Was soll in den Plan?`}
            </p>
            <MergeConflicts conflicts={merge.all} resolutions={resolutions} sides={sides} onDecide={decide} />
            {problem && <p className="text-sm text-bad mt-2">{problem}</p>}
            <div className="flex flex-wrap gap-2 mt-4">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || merge.conflicts.length > 0}
                onClick={() => void finish(direction, merge)}
              >
                {direction === 'update' ? 'In die Variante übernehmen' : 'Weiter zum Prüfen'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => { setMerge(null); setDirection(null); }}>
                Abbrechen
              </button>
            </div>
          </>
        ) : (
          <>
            <label className="block text-sm">
              Name
              <input className="field mt-1" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="block text-sm mt-3">
              Worum es geht
              <textarea className="field mt-1" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <p className={`text-xs mt-2 ${status.behind ? 'text-warn' : 'text-muted'}`}>{statusLine(draft, main)}</p>

            <div className="flex flex-col gap-2 mt-4">
              <button type="button" className="btn" onClick={onLook}>Im 3D ansehen</button>
              {status.behind && (
                <button type="button" className="btn" disabled={busy} onClick={() => void begin('update')}>
                  Änderungen aus dem Plan übernehmen
                </button>
              )}
              {status.differs && (
                <button type="button" className="btn" disabled={busy || !main} onClick={() => void begin('publish')}>
                  In den Plan übernehmen…
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => void share()}>Hausdatei teilen</button>
                <button type="button" className="btn btn-ghost" onClick={() => input.current?.click()}>Hausdatei einlesen</button>
                <button type="button" className="btn btn-ghost text-bad" onClick={onDelete}>Löschen</button>
              </div>
              <input
                ref={input}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                className="hidden"
                onChange={(event) => void readFile([...(event.target.files ?? [])])}
              />
            </div>
            {busy && <p className="text-xs text-muted mt-2">Wird zusammengeführt…</p>}
            {problem && <p className="text-sm text-bad mt-2">{problem}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
