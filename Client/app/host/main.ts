import { defineWebHost } from 'lgui/host';
import { lgui } from 'lgui';
import { mainController } from '../src/modules/main/MainController';
import { mainModel } from '../src/modules/main/MainModel';
import { createProgressService } from '../src/modules/progress/LumioService';
import type { ProgressPort } from '../src/modules/common/GameModel';
import { BattleRenderer } from './BattleRenderer';

declare const LGUI_DEV: boolean;

export default defineWebHost({
  services: {
    progress: () => createProgressService(LGUI_DEV ? {
      getItem: key => globalThis.localStorage.getItem(key),
      setItem: (key, value) => globalThis.localStorage.setItem(key, value),
    } : null),
  },
  mount(stage) {
    const renderer = new BattleRenderer(stage.canvas);
    const keys = new Set<string>();
    const offResize = stage.onResize(size => renderer.resize(size));
    renderer.resize(stage.size());
    const offKey = stage.input.onKey(event => {
      const key = event.key.toLowerCase();
      if (event.type === 'up') keys.delete(key);
      else {
        keys.add(key);
        if (key === 'p' && !event.repeat) { keys.clear(); mainController.togglePause(); }
      }
    });
    const offMode = stage.input.onModeChange(() => keys.clear());
    const offFrame = stage.onFrame(deltaMs => {
      const x = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
      const y = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
      mainController.tick(deltaMs, { x, y });
      renderer.render(mainModel.get().run);
    });
    return () => {
      offFrame(); offKey(); offResize(); offMode();
      keys.clear();
      lgui.service<ProgressPort>('progress').dispose?.();
    };
  },
});
