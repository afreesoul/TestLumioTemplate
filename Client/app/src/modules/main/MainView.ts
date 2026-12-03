import { View, pick, lgui } from 'lgui';
import type { Bind, Keys } from 'lgui';
import type { MainViewUI } from 'lgui/ui';
import { mainModel } from './MainModel';
import { mainController } from './MainController';
import { gameConfig } from '../../../../../Config/game';
import type { ChipId, WeaponId } from '../common/GameModel';

const time = (ms: number) => `${Math.floor(ms / 60000).toString().padStart(2, '0')}:${Math.floor(ms / 1000 % 60).toString().padStart(2, '0')}`;
const choiceTitle = (index: number) => {
  const choice = mainModel.get().run.choices[index];
  return choice ? lgui.t('main.choiceTitle', { name: lgui.t(choice.titleKey), level: choice.level }) : '';
};
const choiceDescription = (index: number) => {
  const choice = mainModel.get().run.choices[index];
  return choice ? lgui.t(choice.descriptionKey) : '';
};
const equipment = () => {
  const run = mainModel.get().run;
  return (Object.keys(run.weapons) as WeaponId[]).map(id => lgui.t('main.weaponLevel', { name: lgui.t(gameConfig.weapons[id].titleKey), level: run.weapons[id] })).join('    /    ');
};
const chips = () => {
  const run = mainModel.get().run;
  const names = (Object.keys(run.chips) as ChipId[]).filter(id => run.chips[id] > 0).map(id => lgui.t('main.weaponLevel', { name: lgui.t(gameConfig.chips[id].titleKey), level: run.chips[id] }));
  return names.length ? names.join('    /    ') : lgui.t('main.noChips');
};

export class MainView extends View<MainViewUI> {
  static component = 'Main/MainView';
  static layer = 'page' as const;
  static fullScreen = true;
  static inputMode = 'game' as const;

  bind: Bind<MainViewUI> = {
    screen: { page: pick(mainModel, s => s.run.phase) },
    status: { text: pick(mainModel, s => `${s.loading}:${s.saving}:${s.progress.messageKey}:${s.progress.code ?? ''}`, () => {
      const state = mainModel.get();
      return state.loading ? lgui.t('progress.loading') : state.saving ? lgui.t('progress.saving') : lgui.t(state.progress.messageKey, { code: state.progress.code ?? '' });
    }) },
    button: { click: () => mainController.startRun(), enabled: pick(mainModel, s => s.progress.status !== 'conflict') },
    rescued: { text: pick(mainModel, s => s.progress.data.rescuedPlanets.includes(gameConfig.planet.id), rescued => lgui.t(rescued ? 'main.rescued' : 'main.unrescued')) },
    health: { text: pick(mainModel, s => Math.ceil(s.run.player.hp), hp => lgui.t('main.health', { hp, max: gameConfig.player.maxHp })) },
    experience: { text: pick(mainModel, s => `${s.run.level}:${s.run.xp}:${s.run.xpToNext}`, () => { const r = mainModel.get().run; return lgui.t('main.experience', { level: r.level, xp: r.xp, next: r.xpToNext }); }) },
    clock: { text: pick(mainModel, s => Math.floor(s.run.elapsedMs / 1000), () => time(mainModel.get().run.elapsedMs)) },
    kills: { text: pick(mainModel, s => s.run.kills, kills => lgui.t('main.kills', { kills })) },
    mission: { text: pick(mainModel, s => s.run.bossSpawned, appeared => lgui.t(appeared ? 'main.bossMission' : 'main.surviveMission')) },
    bossHealth: { visible: pick(mainModel, s => s.run.enemies.some(e => e.kind === 'boss')), text: pick(mainModel, s => s.run.enemies.find(e => e.kind === 'boss')?.hp ?? 0, hp => lgui.t('main.bossHealth', { hp: Math.ceil(hp), max: gameConfig.enemies.boss.maxHp })) },
    bossWarning: { visible: pick(mainModel, s => s.run.enemies.some(e => e.boss?.phase === 'telegraph')) },
    equipment: { text: pick(mainModel, s => Object.values(s.run.weapons).join(','), equipment) },
    chips: { text: pick(mainModel, s => Object.values(s.run.chips).join(','), chips) },
    synergy: { text: pick(mainModel, s => `${s.run.weapons.gun}:${s.run.weapons.arc}:${s.run.chips.pierce}:${s.run.chips.overload}`, () => {
      const r = mainModel.get().run;
      const active: string[] = [];
      if (r.weapons.gun && r.chips.pierce) active.push(lgui.t('main.pierceActive'));
      if (r.weapons.arc && r.chips.overload) active.push(lgui.t('main.overloadActive'));
      return active.length ? active.join('    ·    ') : lgui.t('main.synergyHint');
    }) },
    pauseButton: { click: () => mainController.togglePause() },
    resumeButton: { click: () => mainController.togglePause() },
    choice0Title: { text: pick(mainModel, s => s.run.choices[0]?.id ?? '', () => choiceTitle(0)) },
    choice1Title: { text: pick(mainModel, s => s.run.choices[1]?.id ?? '', () => choiceTitle(1)) },
    choice2Title: { text: pick(mainModel, s => s.run.choices[2]?.id ?? '', () => choiceTitle(2)) },
    choice0Description: { text: pick(mainModel, s => s.run.choices[0]?.id ?? '', () => choiceDescription(0)) },
    choice1Description: { text: pick(mainModel, s => s.run.choices[1]?.id ?? '', () => choiceDescription(1)) },
    choice2Description: { text: pick(mainModel, s => s.run.choices[2]?.id ?? '', () => choiceDescription(2)) },
    choice0Button: { enabled: pick(mainModel, s => s.run.choices.length > 0), click: () => mainController.chooseSlot(0) },
    choice1Button: { enabled: pick(mainModel, s => s.run.choices.length > 1), click: () => mainController.chooseSlot(1) },
    choice2Button: { enabled: pick(mainModel, s => s.run.choices.length > 2), click: () => mainController.chooseSlot(2) },
    resultTitle: { text: pick(mainModel, s => s.run.phase, phase => lgui.t(phase === 'victory' ? 'main.victory' : 'main.defeat')) },
    resultSummary: { text: pick(mainModel, s => `${s.run.phase}:${s.run.kills}:${s.run.level}:${s.run.elapsedMs}`, () => { const r = mainModel.get().run; return lgui.t('main.resultSummary', { time: time(r.elapsedMs), kills: r.kills, level: r.level }); }) },
    retryButton: { enabled: pick(mainModel, s => s.progress.status !== 'conflict'), click: () => mainController.retry() },
    conflictTitle: { visible: pick(mainModel, s => s.progress.status === 'conflict') },
    conflictPanel: { visible: pick(mainModel, s => s.progress.status === 'conflict') },
    localButton: { visible: pick(mainModel, s => s.progress.status === 'conflict'), enabled: pick(mainModel, s => !s.saving), click: () => mainController.resolveSave('local') },
    cloudButton: { visible: pick(mainModel, s => s.progress.status === 'conflict'), enabled: pick(mainModel, s => !s.saving), click: () => mainController.resolveSave('cloud') },
  };
  keys: Keys = { back: () => mainController.togglePause() };
}
