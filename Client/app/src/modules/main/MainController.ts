import { Controller, lgui } from 'lgui';
import { mainModel } from './MainModel';
import { createRun, stepRun, chooseUpgrade, setPaused } from '../battle/BattleModel';
import type { ProgressPort, ProgressResult, RunInput } from '../common/GameModel';
import { gameConfig, validateGameConfig } from '../../../../../Config/game';

export class MainController extends Controller {
  private session = 0;
  private savedSession = -1;
  private loadVersion = 0;

  async init() {
    const errors = validateGameConfig(gameConfig);
    if (errors.length) throw new Error(errors.join('; '));
    const session = ++this.session;
    const loadVersion = ++this.loadVersion;
    this.savedSession = -1;
    mainModel.set({ run: createRun(), loading: true, saving: false, session });
    const result = await this.result(() => this.service().load());
    if (loadVersion !== this.loadVersion) return;
    mainModel.set({ progress: result, loading: false });
  }

  startRun() {
    if (mainModel.get().progress.status === 'conflict') return;
    const run = createRun();
    run.phase = 'running';
    mainModel.set({ run, saving: false, session: ++this.session });
    this.savedSession = -1;
  }

  tick(deltaMs: number, input: RunInput) {
    const run = mainModel.get().run;
    const wasRunning = run.phase === 'running';
    stepRun(run, deltaMs, input);
    if (wasRunning || run.phase !== mainModel.get().run.phase) mainModel.set({ run: { ...run } });
    if (run.phase === 'victory' && this.savedSession !== this.session) {
      this.savedSession = this.session;
      mainModel.set({ run: { ...run }, saving: true });
      void this.saveRescue(this.session, run.planetId);
    } else if (run.phase === 'defeat') mainModel.set({ run: { ...run } });
  }

  choose(id: string) {
    const run = mainModel.get().run;
    if (chooseUpgrade(run, id)) mainModel.set({ run: { ...run } });
  }

  chooseSlot(index: number) {
    const choice = mainModel.get().run.choices[index];
    if (choice) this.choose(choice.id);
  }

  togglePause() {
    const run = mainModel.get().run;
    if (run.phase !== 'running' && run.phase !== 'paused') return;
    setPaused(run, run.phase !== 'paused');
    mainModel.set({ run: { ...run } });
  }

  retry() { this.startRun(); }

  async resolveSave(choice: 'local' | 'cloud') {
    if (mainModel.get().progress.status !== 'conflict' || mainModel.get().saving) return;
    const session = this.session;
    mainModel.set({ saving: true });
    const result = await this.result(() => this.service().resolveConflict(choice));
    if (session !== this.session) return;
    mainModel.set({ progress: result, saving: false });
  }

  private service(): ProgressPort { return lgui.service<ProgressPort>('progress'); }

  private async saveRescue(session: number, planetId: string) {
    const result = await this.result(() => this.service().rescue(planetId));
    if (session !== this.session) return;
    mainModel.set({ progress: result, saving: false });
  }

  private async result(action: () => Promise<ProgressResult>): Promise<ProgressResult> {
    try { return await action(); }
    catch (error) {
      return { status: 'error', data: mainModel.get().progress.data, messageKey: 'progress.error', code: error instanceof Error ? error.message : String(error) };
    }
  }
}
export const mainController = new MainController();
