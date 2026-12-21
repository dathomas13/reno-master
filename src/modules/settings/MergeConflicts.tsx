import type { MergeConflict, MergeSide } from '@/modules/modelBuild';

/**
 * The places two house files changed differently, each with both versions as a choice.
 * A decided place stays in the list, marked, so a second look is possible.
 */
export function MergeConflicts({ conflicts, resolutions, sides, onDecide }: {
  conflicts: MergeConflict[];
  resolutions: Record<string, MergeSide>;
  sides: { ours: string; theirs: string };
  onDecide(id: string, side: MergeSide): void;
}) {
  const open = conflicts.filter((c) => !resolutions[c.id]).length;
  return (
    <div className="mt-3">
      <p className="text-xs text-muted">
        {open === 0 ? 'Alles entschieden.' : `${open} von ${conflicts.length} noch offen.`}
      </p>
      <ul className="mt-2 space-y-3">
        {conflicts.map((conflict) => (
          <li key={conflict.id} className="card p-3">
            <div className="text-sm font-medium">{conflict.label}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              {(['ours', 'theirs'] as const).map((side) => {
                const chosen = resolutions[conflict.id] === side;
                return (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={chosen}
                    className={`text-left rounded-lg border px-3 py-2 min-h-11 text-sm
                      ${chosen ? 'border-accent bg-accent/15' : 'border-line bg-panel'}`}
                    onClick={() => onDecide(conflict.id, side)}
                  >
                    <span className="block text-xs text-muted">{sides[side]}</span>
                    {conflict[side]}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
