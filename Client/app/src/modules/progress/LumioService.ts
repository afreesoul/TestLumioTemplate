import { connectLumioFromLaunch, type LumioSdk } from '@lumiogames/sdk';
import type { LocalStore, ProgressData, ProgressPort, ProgressResult } from '../common/GameModel';
import { gameConfig } from '../../../../../Config/game';

export type ProgressSdk = { session: Pick<LumioSdk['session'], 'signedIn' | 'capabilities'>; save: Pick<LumioSdk['save'], 'read' | 'write'>; dispose: LumioSdk['dispose'] };

const emptyProgress = (): ProgressData => ({version: 1, rescuedPlanets: []});
const copy = (data: ProgressData): ProgressData => ({version: 1, rescuedPlanets: [...data.rescuedPlanets]});
const validPlanet = (id: string): boolean => gameConfig.save.allowedPlanetIds.includes(id);

function parseProgress(value: unknown): ProgressData {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('save.invalid_data');
  const record = value as Record<string, unknown>;
  if (record.version !== gameConfig.save.version) throw new Error('save.unsupported_version');
  if (!Array.isArray(record.rescuedPlanets) || record.rescuedPlanets.some(id => typeof id !== 'string' || !validPlanet(id))) throw new Error('save.invalid_data');
  return {version: 1, rescuedPlanets: [...new Set(record.rescuedPlanets as string[])]};
}

function failureCode(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function result(data: ProgressData, status: ProgressResult['status'], messageKey: string, code?: string, cloud?: ProgressData): ProgressResult {
  return {status, data: copy(data), messageKey, ...(code ? {code} : {}), ...(cloud ? {cloud: copy(cloud)} : {})};
}

export class LocalProgressService implements ProgressPort {
  #data = emptyProgress();
  #loaded = false;
  #readError: string | undefined;
  constructor(private readonly store: LocalStore) {}

  async load(): Promise<ProgressResult> {
    if (!this.#loaded) {
      this.#loaded = true;
      let raw: string | null;
      try { raw = this.store.getItem(gameConfig.save.localKey); }
      catch { this.#readError = 'storage.read_failed'; return this.#error(this.#readError); }
      if (raw !== null) {
        try { this.#data = parseProgress(JSON.parse(raw)); }
        catch (error) { this.#readError = error instanceof SyntaxError ? 'save.invalid_data' : failureCode(error, 'save.invalid_data'); }
      }
    }
    return this.#readError ? this.#error(this.#readError) : result(this.#data, 'ready', 'progress.localReady');
  }

  async rescue(planetId: string): Promise<ProgressResult> {
    if (!validPlanet(planetId)) return this.#error('save.invalid_planet');
    if (!this.#loaded) await this.load();
    if (!this.#data.rescuedPlanets.includes(planetId)) this.#data.rescuedPlanets.push(planetId);
    if (this.#readError) return this.#error(this.#readError);
    try { this.store.setItem(gameConfig.save.localKey, JSON.stringify(this.#data)); }
    catch { return this.#error('storage.write_failed'); }
    return result(this.#data, 'saved', 'progress.localSaved');
  }

  async resolveConflict(_choice: 'local' | 'cloud'): Promise<ProgressResult> { return this.#error('save.no_conflict'); }
  #error(code: string): ProgressResult { return result(this.#data, 'error', 'progress.error', code); }
}

export class CloudProgressService implements ProgressPort {
  #data = emptyProgress();
  #loaded = false;
  #sdk: Promise<ProgressSdk> | undefined;
  #activeSdk: ProgressSdk | undefined;
  #disposed = false;
  #revision: number | null = null;
  #readError: string | undefined;
  #guest = false;
  #conflict = false;
  #cloud: ProgressData | undefined;
  #tail: Promise<void> = Promise.resolve();
  constructor(private readonly connect: () => Promise<ProgressSdk> = connectLumioFromLaunch) {}
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#activeSdk?.dispose();
    this.#activeSdk = undefined;
  }

  load(): Promise<ProgressResult> { return this.#serial(() => this.#load()); }

  rescue(planetId: string): Promise<ProgressResult> {
    return this.#serial(async () => {
      if (!validPlanet(planetId)) return this.#error('save.invalid_planet');
      if (!this.#loaded) await this.#load();
      if (!this.#data.rescuedPlanets.includes(planetId)) this.#data.rescuedPlanets.push(planetId);
      if (this.#readError) return this.#error(this.#readError);
      if (this.#guest) return result(this.#data, 'guest', 'progress.guest');
      if (this.#conflict) return this.#conflictResult();
      return this.#write();
    });
  }

  resolveConflict(choice: 'local' | 'cloud'): Promise<ProgressResult> {
    return this.#serial(async () => {
      if (!this.#conflict) return this.#error('save.no_conflict');
      if (this.#readError || !this.#cloud) return this.#error(this.#readError ?? 'save.conflict_reload_failed');
      if (choice === 'local') return this.#write();
      this.#data = copy(this.#cloud);
      this.#conflict = false;
      this.#cloud = undefined;
      return result(this.#data, 'ready', 'progress.cloudSelected');
    });
  }

  #serial(action: () => Promise<ProgressResult>): Promise<ProgressResult> {
    const operation = this.#tail.then(() => this.#disposed ? this.#error('platform.disposed') : action());
    this.#tail = operation.then(() => undefined, () => undefined);
    return operation;
  }

  async #connection(): Promise<ProgressSdk> {
    if (this.#disposed) throw new Error('platform.disposed');
    this.#sdk ??= this.connect().then(sdk => {
      if (this.#disposed) { sdk.dispose(); throw new Error('platform.disposed'); }
      this.#activeSdk = sdk;
      return sdk;
    });
    return this.#sdk;
  }

  #access(sdk: ProgressSdk): string | null {
    if (!sdk.session.signedIn) return 'guest';
    const state = sdk.session.capabilities.save;
    return state === 'available' ? null : state === 'not_granted' ? 'platform.not_granted' : 'platform.not_wired';
  }

  async #read(sdk: ProgressSdk): Promise<{data: ProgressData; revision: number | null}> {
    const read = await sdk.save.read(gameConfig.save.slot);
    if (!read.ok) throw new Error(read.failure.code);
    return read.value === null ? {data: emptyProgress(), revision: null} : {data: parseProgress(read.value.value), revision: read.value.revision};
  }

  async #load(): Promise<ProgressResult> {
    if (!this.#loaded) {
      this.#loaded = true;
      try {
        const sdk = await this.#connection();
        const access = this.#access(sdk);
        if (access === 'guest') this.#guest = true;
        else if (access) this.#readError = access;
        else {
          const saved = await this.#read(sdk);
          this.#data = saved.data;
          this.#revision = saved.revision;
        }
      } catch (error) { this.#readError = failureCode(error, 'platform.connection_failed'); }
    }
    if (this.#readError) return this.#error(this.#readError);
    if (this.#guest) return result(this.#data, 'guest', 'progress.guest');
    if (this.#conflict) return this.#conflictResult();
    return result(this.#data, 'ready', 'progress.cloudReady');
  }

  async #write(): Promise<ProgressResult> {
    try {
      const sdk = await this.#connection();
      const access = this.#access(sdk);
      if (access === 'guest') return result(this.#data, 'guest', 'progress.guest');
      if (access) return this.#error(access);
      const saved = await sdk.save.write(gameConfig.save.slot, {version: this.#data.version, rescuedPlanets: [...this.#data.rescuedPlanets]}, {expectedRevision: this.#revision});
      if (!saved.ok) return this.#error(saved.failure.code);
      if ('conflict' in saved.value) {
        // 冲突不能用回执里的旧快照直接覆盖；重新读取后等玩家选。
        this.#conflict = true;
        this.#cloud = undefined;
        try {
          const cloud = await this.#read(sdk);
          this.#cloud = cloud.data;
          this.#revision = cloud.revision;
        } catch (error) { this.#readError = failureCode(error, 'save.conflict_reload_failed'); return this.#error(this.#readError); }
        return this.#conflictResult();
      }
      this.#revision = saved.value.revision;
      this.#conflict = false;
      this.#cloud = undefined;
      return result(this.#data, 'saved', 'progress.cloudSaved');
    } catch (error) { return this.#error(failureCode(error, 'save.write_failed')); }
  }

  #error(code: string): ProgressResult { return result(this.#data, 'error', 'progress.error', code); }
  #conflictResult(): ProgressResult { return result(this.#data, 'conflict', 'progress.conflict', 'save.conflict', this.#cloud); }
}

export function createProgressService(local: LocalStore | null): ProgressPort { return local ? new LocalProgressService(local) : new CloudProgressService(); }
