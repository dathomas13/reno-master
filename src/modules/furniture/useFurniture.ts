import { useEffect, useState } from 'react';
import { isAuthenticated } from '@/firebase/auth';
import { PLAN_TARGET, watchFurniture, type FurnitureTarget } from '@/data/furniture';
import { debugLog } from '@/platform/debugLog';
import type { FurnitureState } from './placement';

const EMPTY: FurnitureState = { items: [], models: [] };

export interface FurnitureView extends FurnitureState {
  /** where changes to this furniture go: the Plan or the variant on screen */
  target: FurnitureTarget;
}

/**
 * The furniture of the planned house, live; with `draftId` that of the variant on screen
 * (the Plan's until the variant has its own). Empty while `enabled` is false.
 */
export function useFurniture(enabled: boolean, draftId: string | null = null): FurnitureView {
  const [view, setView] = useState<FurnitureView>({ ...EMPTY, target: PLAN_TARGET });
  useEffect(() => {
    if (!enabled || !isAuthenticated()) {
      setView({ ...EMPTY, target: PLAN_TARGET });
      return;
    }
    return watchFurniture(
      draftId,
      (state, target) => setView({ ...state, target }),
      (error) => debugLog('moebel', `Lesen fehlgeschlagen: ${error.message}`),
    );
  }, [enabled, draftId]);
  return view;
}
