import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lgui } from 'lgui';
import { MainView } from '../src/modules/main/MainView';
import { mainController } from '../src/modules/main/MainController';
import { mainModel } from '../src/modules/main/MainModel';
import type { ProgressPort } from '../src/modules/common/GameModel';

const progress: ProgressPort = {
  async load() { return { status: 'ready', messageKey: 'progress.localReady', data: { version: 1, rescuedPlanets: [] } }; },
  async rescue() { return this.load(); },
  async resolveConflict() { return this.load(); },
};

for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 768]]) {
  test(`布局 ${width}×${height}：开始、暂停、继续、重试按钮位于界面内并可点击`, async () => {
    const app = lgui.app({ backend: 'h5', services: { progress: () => progress }, async start() { await lgui.ui.open(MainView); await mainController.init(); } });
    const t = await lgui.testing.start(app, { screen: { width, height } });
    const inside = (name: string) => {
      const root = lgui.ui.find('Main/MainView');
      const rect = lgui.ui.find(`Main/MainView.${name}`);
      assert.ok(root); assert.ok(rect);
      assert.ok(rect.x >= root.x && rect.y >= root.y, `${name} 起点越界`);
      assert.ok(rect.x + rect.width <= root.x + root.width && rect.y + rect.height <= root.y + root.height, `${name} 终点越界`);
      assert.ok(rect.width > 0 && rect.height > 0);
      assert.equal(t.enabled(`Main/MainView.${name}`), true);
    };
    const root = lgui.ui.find('Main/MainView');
    assert.ok(root);
    for (const name of ['controls', 'status']) {
      const text = lgui.ui.find(`Main/MainView.${name}`);
      assert.ok(text);
      const bottomGap = root.y + root.height - text.y - text.height;
      assert.ok(bottomGap >= root.height * 8 / 1080, `${name} 底部留白不足`);
    }
    inside('button');
    await t.click('Main/MainView.button');
    assert.equal(mainModel.get().run.phase, 'running');
    inside('pauseButton');
    await t.click('Main/MainView.pauseButton');
    inside('resumeButton');
    await t.click('Main/MainView.resumeButton');
    const run = mainModel.get().run;
    run.gems.push({ id: run.nextEntityId++, x: run.player.x, y: run.player.y, xp: run.xpToNext, ageMs: 0 });
    mainController.tick(20, { x: 0, y: 0 });
    for (const name of ['choice0Button', 'choice1Button', 'choice2Button']) inside(name);
    await t.click('Main/MainView.choice1Button');
    assert.equal(mainModel.get().run.phase, 'running');
    mainModel.get().run.phase = 'defeat';
    mainController.tick(0, { x: 0, y: 0 });
    inside('retryButton');
    await t.click('Main/MainView.retryButton');
    assert.equal(mainModel.get().run.phase, 'running');
    t.end();
  });
}
