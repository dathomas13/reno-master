import { useNavigate } from 'react-router-dom';
import { Sheet } from '@/components/Sheet';
import { Icon } from '@/components/Icon';
import { draftStatus, type MainPlan, type ModelDraft } from '@/data/modelDrafts';

/**
 * Plan or one of its variants - opened by a second tap on "Plan" in the 3D view, or on the
 * variant's name in the header. Only a list to pick from; everything else about variants
 * is in the settings (Einstellungen → 3D-Modelle → Varianten des Plans).
 */
export function PlanVariantPicker({ open, onClose, drafts, main, shownId, onPick }: {
  open: boolean;
  onClose(): void;
  drafts: ModelDraft[];
  main: MainPlan | null;
  /** the variant shown now, null for the Plan */
  shownId: string | null;
  onPick(draft: ModelDraft | null): void;
}) {
  const navigate = useNavigate();
  const row = (key: string, active: boolean, title: string, detail: string, warn: boolean, pick: () => void) => (
    <li key={key}>
      <button
        type="button"
        aria-pressed={active}
        className={`w-full text-left flex items-center gap-3 rounded-lg px-3 py-2 min-h-12
          ${active ? 'bg-accent/15 border border-accent' : 'border border-transparent'}`}
        onClick={pick}
      >
        <span className="flex-1 min-w-0">
          <span className="block text-sm">{title}</span>
          {detail && <span className={`block text-xs ${warn ? 'text-warn' : 'text-muted'}`}>{detail}</span>}
        </span>
        {active && <Icon name="check" className="w-5 h-5 text-accent shrink-0" />}
      </button>
    </li>
  );

  return (
    <Sheet open={open} onClose={onClose} doneLabel="Schließen" title="Plan oder Variante">
      <div className="p-4">
        <ul className="space-y-1">
          {row('plan', shownId === null, 'Plan', main ? `veröffentlicht, v${main.version}` : 'veröffentlicht', false,
            () => onPick(null))}
          {drafts.map((draft) => {
            const status = draftStatus(draft, main);
            const detail = [draft.note, status.behind ? 'Plan hat sich seither geändert' : ''].filter(Boolean).join(' · ');
            return row(draft.id, shownId === draft.id, draft.name, detail, status.behind, () => onPick(draft));
          })}
        </ul>
        {drafts.length === 0 && (
          <p className="text-sm text-muted mt-3">
            Noch keine Varianten. Eine Variante ist eine Alternative zum Plan, z. B. „Vorschlag Papa“, zum
            Vergleichen und Umschalten.
          </p>
        )}
        <button
          type="button"
          className="btn btn-ghost w-full mt-3"
          onClick={() => {
            onClose();
            navigate('/einstellungen#varianten');
          }}
        >
          {drafts.length ? 'Varianten verwalten' : 'Variante anlegen'}
        </button>
      </div>
    </Sheet>
  );
}
