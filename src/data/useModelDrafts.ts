import { useEffect, useState } from 'react';
import { watchDrafts, type ModelDraft } from './modelDrafts';

/** the variants of the Plan, live; nothing is read while `enabled` is false */
export function useModelDrafts(enabled = true): { drafts: ModelDraft[]; loaded: boolean; error: string | null } {
  const [drafts, setDrafts] = useState<ModelDraft[]>([]);
  // false until the first answer: an empty list before it says nothing
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    return watchDrafts(
      (next) => {
        setDrafts(next);
        setLoaded(true);
        setError(null);
      },
      (problem) => setError(problem.message),
    );
  }, [enabled]);
  return { drafts: enabled ? drafts : [], loaded: enabled && loaded, error };
}
