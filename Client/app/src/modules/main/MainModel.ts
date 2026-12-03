import { lgui } from 'lgui';
import { createRun } from '../battle/BattleModel';
import type { ProgressResult } from '../common/GameModel';

export const mainModel = lgui.Model(
  {
    run: createRun(),
    progress: { status: 'ready', data: { version: 1, rescuedPlanets: [] }, messageKey: 'progress.loading' } as ProgressResult,
    loading: true,
    saving: false,
    session: 0,
  },
);
