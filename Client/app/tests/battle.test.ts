import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameConfig as c } from '../../../Config/game';
import { createRun, stepRun, chooseUpgrade, setPaused } from '../src/modules/battle/BattleModel';
import type { RunState, EnemyKind, EnemyState, WeaponId, ProjectileState } from '../src/modules/common/GameModel';

const frame = c.simulation.fixedStepMs;
function running(): RunState { const run = createRun(123); run.phase = 'running'; run.timers.spawnMs = Number.MAX_SAFE_INTEGER; return run; }
function advance(run: RunState, ms: number, x = 0, y = 0): void { for (let left = ms; left > 0; left -= frame) stepRun(run, Math.min(frame, left), { x, y }); }
function enemy(run: RunState, dx = 140, dy = 0, kind: EnemyKind = 'crawler'): EnemyState {
  const spec = c.enemies[kind];
  const value: EnemyState = { id: run.nextEntityId++, kind, x: run.player.x + dx, y: run.player.y + dy, hp: spec.maxHp, maxHp: spec.maxHp, speed: 0, radius: spec.radius, damage: spec.damage, xp: spec.xp, bladeHitCooldownMs: 0 };
  run.enemies.push(value); return value;
}
function bullet(run: RunState, target: EnemyState, damage: number, pierces = 0): ProjectileState {
  const value: ProjectileState = { id: run.nextEntityId++, kind: 'gun', x: target.x, y: target.y, vx: 0, vy: 0, damage, radius: c.weapons.gun.projectileRadius, ttlMs: c.weapons.gun.projectileLifeMs, pierceRemaining: pierces, hitEnemyIds: [], targetX: target.x, targetY: target.y, explosionRadius: 0 };
  run.projectiles.push(value); return value;
}
function disable(run: RunState): void { for (const key of Object.keys(run.weapons) as WeaponId[]) run.weapons[key] = 0; }

test('创建新局只携带初始连射枪，固定种子生成一致状态', () => {
  const run = createRun(7); assert.equal(run.phase, 'ready'); assert.equal(run.player.hp, c.player.maxHp);
  assert.deepEqual(run.weapons, { gun: 1, arc: 0, blade: 0, bomb: 0 }); assert.equal(run.level, 1);
  assert.deepEqual(run, createRun(7));
});

test('移动使用定步，斜向速度归一化，并限制地图边界', () => {
  const straight = running(); const diagonal = running(); const origin = straight.player.x;
  advance(straight, 1000, 1, 0); advance(diagonal, 1000, 1, 1);
  assert.ok(Math.abs(straight.player.x - origin - c.player.speed) < 0.00001);
  assert.ok(Math.abs(Math.hypot(diagonal.player.x - origin, diagonal.player.y - c.world.height / 2) - c.player.speed) < 0.00001);
  straight.player.x = c.world.width - c.player.radius; advance(straight, 1000, 1, 0);
  assert.equal(straight.player.x, c.world.width - c.player.radius);
});

test('不足一帧的时间累计，超长帧按配表截断，非法输入明确拒绝', () => {
  const run = running(); stepRun(run, frame / 2, { x: 1, y: 0 }); assert.equal(run.elapsedMs, 0);
  stepRun(run, frame / 2, { x: 1, y: 0 }); assert.equal(run.elapsedMs, frame);
  stepRun(run, c.simulation.maxFrameMs * 10, { x: 0, y: 0 }); assert.equal(run.elapsedMs, frame + c.simulation.maxFrameMs);
  assert.throws(() => stepRun(run, -1, { x: 0, y: 0 }), /时间/);
  assert.throws(() => stepRun(run, Number.NaN, { x: 0, y: 0 }), /时间/);
  assert.throws(() => stepRun(run, frame, { x: Number.POSITIVE_INFINITY, y: 0 }), /输入/);
});

test('没有敌人不会发射无目标弹丸，相同输入与种子得到相同波次', () => {
  const empty = running(); advance(empty, 1000); assert.equal(empty.projectiles.length, 0);
  const a = createRun(9); a.phase = 'running'; const b = createRun(9); b.phase = 'running';
  advance(a, 5000, 1, 0); advance(b, 5000, 1, 0); assert.deepEqual(a, b); assert.ok(a.enemies.length > 0);
});

test('接触受伤后无敌间隔内不重复扣血', () => {
  const run = running(); disable(run); const foe = enemy(run, 0);
  advance(run, frame); assert.equal(run.player.hp, c.player.maxHp - foe.damage);
  advance(run, c.player.invulnerableMs - frame); assert.equal(run.player.hp, c.player.maxHp - foe.damage);
  advance(run, frame); assert.equal(run.player.hp, c.player.maxHp - foe.damage * 2);
});

test('连射枪自动瞄准，死亡只掉一次经验与击杀数', () => {
  const run = running(); const foe = enemy(run); advance(run, 1000);
  assert.equal(run.enemies.length, 0); assert.equal(run.kills, 1); assert.equal(run.gems.reduce((sum, gem) => sum + gem.xp, 0), foe.xp);
  advance(run, 1000); assert.equal(run.kills, 1); assert.equal(run.gems.length, 1);
});

test('穿透弹对同一敌人只命中一次并可继续命中第二个敌人', () => {
  const run = running(); disable(run); const first = enemy(run, 200); first.hp = first.maxHp = 100; const second = enemy(run, 250); second.hp = second.maxHp = 100;
  const shot = bullet(run, first, 10, 1); advance(run, frame * 3); assert.equal(first.hp, 90);
  shot.x = second.x; advance(run, frame); assert.equal(second.hp, 90); assert.equal(run.projectiles.length, 0);
});

test('贯穿芯片只改变连射枪的穿透能力，过期弹丸被清理', () => {
  const run = running(); run.chips.pierce = 2; enemy(run, 500); advance(run, frame);
  assert.equal(run.projectiles[0].pierceRemaining, c.chips.pierce.extraPiercesPerLevel * 2);
  disable(run); for (const shot of run.projectiles) shot.ttlMs = frame; advance(run, frame); assert.equal(run.projectiles.length, 0);
});

test('电弧跳跃不重复目标，过载在最后目标周围额外放电', () => {
  function scenario(overload: number): RunState {
    const run = running(); disable(run); run.weapons.arc = 1; run.chips.overload = overload;
    for (const dx of [100, 250, 400, 450]) { const foe = enemy(run, dx); foe.hp = foe.maxHp = 1000; }
    advance(run, frame); return run;
  }
  const plain = scenario(0); const overloaded = scenario(1);
  assert.equal(plain.enemies[0].hp, 1000 - c.weapons.arc.damage); assert.equal(plain.enemies[3].hp, 1000);
  assert.ok(overloaded.enemies[3].hp < plain.enemies[3].hp);
  const arc = plain.effects.find(effect => effect.kind === 'arc'); assert.equal(arc?.points.length, c.weapons.arc.jumps + 1);
  assert.ok(overloaded.effects.some(effect => effect.kind === 'explosion'));
});

test('环绕刃沿轨道击中近身敌人并保留单敌命中冷却', () => {
  const run = running(); disable(run); run.weapons.blade = 1; const foe = enemy(run, c.weapons.blade.range); foe.hp = foe.maxHp = 1000;
  advance(run, frame); assert.equal(foe.hp, 1000 - c.weapons.blade.damage);
  advance(run, frame); assert.equal(foe.hp, 1000 - c.weapons.blade.damage); assert.ok(run.timers.bladeAngle > 0);
});

test('爆破弹落点爆炸同时伤害范围内的敌人', () => {
  const run = running(); disable(run); run.weapons.bomb = 1; const a = enemy(run, 200); const b = enemy(run, 240, 20); a.hp = b.hp = 1000;
  advance(run, 1000); assert.equal(a.hp, 1000 - c.weapons.bomb.damage); assert.equal(b.hp, 1000 - c.weapons.bomb.damage);
});

test('拾取经验连续升级逐次选择，候选不重复，非法选择不消耗', () => {
  const run = running(); const total = c.experience.firstLevelXp + c.experience.firstLevelXp + c.experience.perLevelXp;
  run.gems.push({ id: run.nextEntityId++, x: run.player.x, y: run.player.y, xp: total, ageMs: 0 }); advance(run, frame);
  assert.equal(run.phase, 'upgrade'); assert.equal(run.pendingUpgrades, 2); assert.equal(run.choices.length, c.experience.choiceCount);
  assert.equal(new Set(run.choices.map(choice => choice.id)).size, run.choices.length);
  assert.equal(chooseUpgrade(run, 'missing'), false); assert.equal(run.pendingUpgrades, 2);
  assert.equal(chooseUpgrade(run, run.choices[0].id), true); assert.equal(run.pendingUpgrades, 1); assert.equal(run.phase, 'upgrade');
  chooseUpgrade(run, run.choices[0].id); assert.equal(run.phase, 'running'); assert.equal(run.pendingUpgrades, 0);
});

test('满级条目不出现在升级中，全部满级时不会打开空选择', () => {
  const run = running(); for (const id of Object.keys(run.weapons) as WeaponId[]) run.weapons[id] = c.weapons[id].maxLevel;
  run.chips = { pierce: 3, overload: 3, magnet: 3, repair: 2 };
  run.xp = run.xpToNext; advance(run, frame); assert.equal(run.choices.length, 1); assert.equal(run.choices[0].target, 'repair');
  chooseUpgrade(run, run.choices[0].id); run.xp = run.xpToNext; advance(run, frame);
  assert.equal(run.phase, 'running'); assert.equal(run.choices.length, 0); assert.equal(run.pendingUpgrades, 0);
});

test('修复芯片获得时治疗，后续恢复生命但不超过上限', () => {
  const run = running(); run.player.hp = 40; run.phase = 'upgrade'; run.pendingUpgrades = 1;
  run.choices = [{ id: 'chip.repair:1', kind: 'chip', target: 'repair', level: 1, titleKey: c.chips.repair.titleKey, descriptionKey: c.chips.repair.descriptionKey }];
  chooseUpgrade(run, run.choices[0].id); assert.equal(run.player.hp, 40 + c.chips.repair.healOnAcquire);
  advance(run, 1000); assert.ok(Math.abs(run.player.hp - (40 + c.chips.repair.healOnAcquire + c.chips.repair.regenPerSecondPerLevel)) < 0.00001);
  run.player.hp = run.player.maxHp; advance(run, 1000); assert.equal(run.player.hp, run.player.maxHp);
});

test('吸附芯片扩大经验拾取距离，过期经验和效果被清理', () => {
  const run = running(); run.chips.magnet = 1;
  run.gems.push({ id: run.nextEntityId++, x: run.player.x + c.player.pickupRadius + 10, y: run.player.y, xp: 1, ageMs: 0 });
  run.gems.push({ id: run.nextEntityId++, x: 0, y: 0, xp: 1, ageMs: c.experience.maxGemAgeMs });
  run.effects.push({ id: run.nextEntityId++, kind: 'hit', x: 0, y: 0, radius: 1, ttlMs: frame, durationMs: frame, points: [] });
  advance(run, frame); assert.equal(run.xp, 1); assert.equal(run.gems.length, 0); assert.equal(run.effects.length, 0);
});

test('暂停、升级和终态冻结时间及战斗状态，恢复升级仍停在选择', () => {
  const run = running(); enemy(run); setPaused(run, true); const paused = JSON.stringify(run); advance(run, 1000, 1, 0); assert.equal(JSON.stringify(run), paused);
  setPaused(run, false); assert.equal(run.phase, 'running');
  run.phase = 'upgrade'; run.pendingUpgrades = 1; setPaused(run, true); setPaused(run, false); assert.equal(run.phase, 'upgrade');
  for (const phase of ['ready', 'upgrade', 'victory', 'defeat'] as const) { run.phase = phase; const before = JSON.stringify(run); advance(run, 1000, 1, 0); assert.equal(JSON.stringify(run), before); }
});

test('Boss 在第十分钟只出生一次并经历预警、锁定冲锋和恢复', () => {
  const run = running(); run.elapsedMs = c.planet.bossAtMs - frame; advance(run, frame);
  assert.equal(run.bossSpawned, true); const boss = run.enemies.find(foe => foe.kind === 'boss'); assert.ok(boss?.boss);
  if (!boss?.boss) throw new Error('Boss 未出生');
  advance(run, c.boss.approachMs); assert.equal(boss.boss.phase, 'telegraph');
  assert.ok(run.effects.some(effect => effect.kind === 'telegraph')); const targetX = boss.boss.targetX; const targetY = boss.boss.targetY;
  advance(run, c.boss.telegraphMs, 1, 0); assert.equal(boss.boss.phase, 'charge');
  assert.equal(boss.boss.targetX, targetX); assert.equal(boss.boss.targetY, targetY);
  advance(run, c.boss.chargeMs + frame); assert.equal(boss.boss.phase, 'recovery');
  assert.equal(run.enemies.filter(foe => foe.kind === 'boss').length, 1);
});

test('Boss 死亡胜利只结算一次，同帧玩家死亡优先判失败', () => {
  const win = running(); win.elapsedMs = c.planet.bossAtMs - frame; advance(win, frame); disable(win);
  const boss = win.enemies.find(foe => foe.kind === 'boss')!; bullet(win, boss, boss.hp); advance(win, frame);
  assert.equal(win.phase, 'victory'); const final = JSON.stringify(win); advance(win, 1000); assert.equal(JSON.stringify(win), final);
  const lose = running(); const collision = enemy(lose, 0); collision.kind = 'boss'; collision.hp = 1; lose.bossSpawned = true; lose.player.hp = 1; bullet(lose, collision, 100); advance(lose, frame); assert.equal(lose.phase, 'defeat');
});

test('重开丢弃局内构筑，旧局不会影响新局', () => {
  const old = running(); old.weapons.arc = 5; old.chips.pierce = 3; old.level = 30; old.kills = 500;
  const fresh = createRun(); assert.equal(fresh.weapons.arc, 0); assert.equal(fresh.chips.pierce, 0); assert.equal(fresh.level, 1); assert.equal(fresh.kills, 0);
  old.player.hp = 0; assert.equal(fresh.player.hp, c.player.maxHp);
});

test('完整十五分钟模拟保持对象上限且 Boss 仅出现一次', () => {
  const run = createRun(456); run.phase = 'running'; run.player.hp = run.player.maxHp = Number.MAX_SAFE_INTEGER;
  for (const key of Object.keys(run.weapons) as WeaponId[]) run.weapons[key] = c.weapons[key].maxLevel;
  run.chips = { pierce: 3, overload: 3, magnet: 3, repair: 3 };
  let bossSeen = false;
  for (let time = 0; time < 900000; time += c.simulation.maxFrameMs) {
    const angle = time / 10000; stepRun(run, c.simulation.maxFrameMs, { x: Math.cos(angle), y: Math.sin(angle) });
    bossSeen ||= run.bossSpawned;
    // 此用例专测满时长负载；把 Boss 生命提高，胜利终态另有独立断言。
    const boss = run.enemies.find(foe => foe.kind === 'boss'); if (boss) boss.hp = Number.MAX_SAFE_INTEGER;
    assert.ok(run.enemies.length <= c.simulation.maxEnemies); assert.ok(run.projectiles.length <= c.simulation.maxProjectiles);
    assert.ok(run.gems.length <= c.simulation.maxGems); assert.ok(run.effects.length <= c.simulation.maxEffects);
    assert.ok(run.enemies.filter(foe => foe.kind === 'boss').length <= 1);
  }
  assert.equal(bossSeen, true); assert.equal(run.elapsedMs, 900000); assert.equal(run.phase, 'running');
});
