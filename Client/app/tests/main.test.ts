import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lgui } from 'lgui';
import { MainView } from '../src/modules/main/MainView';
import { mainController } from '../src/modules/main/MainController';
import { mainModel } from '../src/modules/main/MainModel';
import type { ProgressPort, ProgressResult } from '../src/modules/common/GameModel';
import { gameConfig } from '../../../Config/game';

const loaded = (): ProgressResult => ({ status: 'ready', data: { version: 1, rescuedPlanets: [] }, messageKey: 'progress.localReady' });
function progress() {
  let writes = 0;
  const port: ProgressPort = {
    async load() { return loaded(); },
    async rescue(id) { writes++; return { ...loaded(), status: 'saved', data: { version: 1, rescuedPlanets: [id] } }; },
    async resolveConflict() { return loaded(); },
  };
  return { port, writes: () => writes };
}
async function start(port: ProgressPort = progress().port) {
  const app = lgui.app({
    backend: 'h5',
    services: { progress: () => port },
    async start() { await lgui.ui.open(MainView); await mainController.init(); },
  });
  return lgui.testing.start(app);
}

test('打开主界面，点开始按钮，进入星球战斗', async () => {
  const t = await start();
  assert.equal(t.text('Main/MainView.title'), '末日旅行');
  assert.equal(mainModel.get().run.phase, 'ready');
  await t.click('Main/MainView.button');
  assert.equal(mainModel.get().run.phase, 'running');
  assert.equal(t.visible('Main/MainView.button'), false);
  assert.equal(t.visible('Main/MainView.pauseButton'), true);
  t.end();
});

test('暂停冻结战斗，继续后移动与时间才恢复', async () => {
  const t = await start();
  mainController.startRun();
  mainController.tick(100, { x: 1, y: 0 });
  const before = mainModel.get().run.elapsedMs;
  const x = mainModel.get().run.player.x;
  await t.click('Main/MainView.pauseButton');
  mainController.tick(100, { x: 1, y: 0 });
  assert.equal(mainModel.get().run.elapsedMs, before);
  assert.equal(mainModel.get().run.player.x, x);
  await t.click('Main/MainView.resumeButton');
  mainController.tick(100, { x: 1, y: 0 });
  assert.ok(mainModel.get().run.elapsedMs > before);
  assert.ok(mainModel.get().run.player.x > x);
  t.end();
});

test('经验触发三选一，选中后战斗继续', async () => {
  const t = await start();
  mainController.startRun();
  const run = mainModel.get().run;
  run.gems.push({ id: run.nextEntityId++, x: run.player.x, y: run.player.y, xp: gameConfig.experience.firstLevelXp, ageMs: 0 });
  mainController.tick(gameConfig.simulation.fixedStepMs, { x: 0, y: 0 });
  assert.equal(mainModel.get().run.phase, 'upgrade');
  assert.equal(mainModel.get().run.choices.length, gameConfig.experience.choiceCount);
  assert.equal(t.visible('Main/MainView.choice0Button'), true);
  await t.click('Main/MainView.choice0Button');
  assert.equal(mainModel.get().run.phase, 'running');
  t.end();
});

test('失败重试清空装备', async () => {
  const t = await start();
  mainController.startRun();
  const run = mainModel.get().run;
  run.weapons.arc = gameConfig.weapons.arc.maxLevel;
  run.phase = 'defeat';
  mainController.tick(0, { x: 0, y: 0 });
  assert.equal(t.visible('Main/MainView.retryButton'), true);
  await t.click('Main/MainView.retryButton');
  assert.equal(mainModel.get().run.phase, 'running');
  assert.equal(mainModel.get().run.weapons.arc, 0);
  assert.equal(mainModel.get().run.weapons.gun, gameConfig.player.initialWeaponLevel);
  t.end();
});

test('胜利多帧只保存一次，显示获救记录', async () => {
  const service = progress();
  const t = await start(service.port);
  mainController.startRun();
  mainModel.get().run.phase = 'victory';
  mainController.tick(0, { x: 0, y: 0 });
  mainController.tick(100, { x: 0, y: 0 });
  await t.advance(16);
  assert.equal(service.writes(), 1);
  assert.equal(mainModel.get().progress.data.rescuedPlanets.includes(gameConfig.planet.id), true);
  assert.equal(t.visible('Main/MainView.resultTitle'), true);
  t.end();
});

test('迟到的保存结果不会覆盖新一局状态', async () => {
  let complete!: (value: ProgressResult) => void;
  const port: ProgressPort = {
    async load() { return loaded(); },
    rescue() { return new Promise(resolve => { complete = resolve; }); },
    async resolveConflict() { return loaded(); },
  };
  const t = await start(port);
  mainController.startRun();
  mainModel.get().run.phase = 'victory';
  mainController.tick(0, { x: 0, y: 0 });
  mainController.retry();
  const currentRun = mainModel.get().run;
  complete({ ...loaded(), status: 'error', code: 'old.save.error', messageKey: 'progress.error' });
  await t.advance(16);
  assert.equal(mainModel.get().run, currentRun);
  assert.equal(mainModel.get().run.phase, 'running');
  assert.notEqual(mainModel.get().progress.code, 'old.save.error');
  t.end();
});

test('读取中可开始，迟到读取结束加载但不替换当前战斗', async () => {
  let complete!: (value: ProgressResult) => void;
  const port: ProgressPort = {
    load() { return new Promise(resolve => { complete = resolve; }); },
    async rescue() { return loaded(); },
    async resolveConflict() { return loaded(); },
  };
  const app = lgui.app({ backend: 'h5', services: { progress: () => port }, async start() { await lgui.ui.open(MainView); } });
  const t = await lgui.testing.start(app);
  const reading = mainController.init();
  assert.equal(mainModel.get().loading, true);
  await t.click('Main/MainView.button');
  const current = mainModel.get().run;
  complete({ ...loaded(), messageKey: 'progress.cloudReady' });
  await reading;
  assert.equal(mainModel.get().loading, false);
  assert.equal(mainModel.get().run, current);
  assert.equal(mainModel.get().run.phase, 'running');
  assert.equal(mainModel.get().progress.messageKey, 'progress.cloudReady');
  t.end();
});
