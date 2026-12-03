import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameConfig, validateGameConfig } from '../../../Config/game';

function copy(): any { return JSON.parse(JSON.stringify(gameConfig)); }

test('首版配表完整，Boss 在第十分钟登场', () => {
  assert.deepEqual(validateGameConfig(gameConfig), []);
  assert.equal(gameConfig.planet.bossAtMs, 600000);
  assert.deepEqual(Object.keys(gameConfig.weapons).sort(), ['arc', 'blade', 'bomb', 'gun']);
});

test('拒绝负生命并给出字段路径', () => {
  const config = copy(); config.player.maxHp = -1;
  assert.ok(validateGameConfig(config).some(error => error.includes('player.maxHp')));
});

test('拒绝缺失武器', () => {
  const config = copy(); delete config.weapons.arc;
  assert.ok(validateGameConfig(config).some(error => error.includes('weapons.arc')));
});

test('拒绝芯片引用不存在的武器', () => {
  const config = copy(); config.chips.pierce.weapon = 'laser';
  assert.ok(validateGameConfig(config).some(error => error.includes('chips.pierce.weapon')));
});

test('拒绝波次引用不存在的敌人', () => {
  const config = copy(); config.spawning.stages[0].kinds = ['ghost'];
  assert.ok(validateGameConfig(config).some(error => error.includes('spawning.stages.0.kinds')));
});

test('拒绝空值、非有限数值与错误类型而不抛出读取异常', () => {
  assert.ok(validateGameConfig(null).length > 0);
  const config = copy(); config.player.speed = Number.NaN; config.boss.telegraphMs = 'fast';
  const errors = validateGameConfig(config);
  assert.ok(errors.some(error => error.includes('player.speed')));
  assert.ok(errors.some(error => error.includes('boss.telegraphMs')));
});

test('拒绝失效的初始装备和存档星球引用', () => {
  const config = copy(); config.player.initialWeapon = 'laser'; config.save.allowedPlanetIds = ['unknown'];
  const errors = validateGameConfig(config);
  assert.ok(errors.some(error => error.includes('player.initialWeapon')));
  assert.ok(errors.some(error => error.includes('save.allowedPlanetIds')));
});

test('拒绝倒序波次、非整数上限和无法产生三个选项的候选数', () => {
  const config = copy(); config.spawning.stages[1].atMs = -10; config.simulation.maxEnemies = 2.5; config.experience.choiceCount = 99;
  const errors = validateGameConfig(config);
  assert.ok(errors.some(error => error.includes('spawning.stages.1.atMs')));
  assert.ok(errors.some(error => error.includes('simulation.maxEnemies')));
  assert.ok(errors.some(error => error.includes('experience.choiceCount')));
});
