import { gameConfig as c } from '../../../../../Config/game';
import type { RunState, RunInput, EnemyState, EnemyKind, Vec2, WeaponId, ChipId, UpgradeChoice, EffectState } from '../common/GameModel';

export function createRun(seed = c.simulation.defaultSeed): RunState {
  if (!Number.isFinite(seed)) throw new RangeError('随机种子必须是有限数值');
  const normalizedSeed = seed >>> 0;
  const weapons: Record<WeaponId, number> = { gun: 0, arc: 0, blade: 0, bomb: 0 };
  weapons[c.player.initialWeapon as WeaponId] = c.player.initialWeaponLevel;
  return {
    phase: 'ready', planetId: c.planet.id, elapsedMs: 0,
    player: { x: c.world.width / 2, y: c.world.height / 2, hp: c.player.maxHp, maxHp: c.player.maxHp, radius: c.player.radius, invulnerableMs: 0, facingX: 1, facingY: 0 },
    enemies: [], projectiles: [], gems: [], effects: [], weapons, chips: { pierce: 0, overload: 0, magnet: 0, repair: 0 }, choices: [],
    level: 1, xp: 0, xpToNext: c.experience.firstLevelXp, pendingUpgrades: 0, kills: 0, bossSpawned: false, seed: normalizedSeed,
    rngState: normalizedSeed || c.simulation.defaultSeed, nextEntityId: 1,
    timers: { spawnMs: c.spawning.baseIntervalMs, weaponCooldownMs: { gun: 0, arc: 0, blade: 0, bomb: 0 }, bladeAngle: 0, accumulatorMs: 0 }, resumePhase: 'running',
  };
}

const weaponIds = Object.keys(c.weapons) as WeaponId[];
const chipIds = Object.keys(c.chips) as ChipId[];
const tau = Math.PI * 2;
const seconds = (ms: number): number => ms / 1000;
const minutes = (ms: number): number => ms / 60000;
const distanceSquared = (a: Vec2, b: Vec2): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const clamp = (value: number, lower: number, upper: number): number => Math.max(lower, Math.min(upper, value));

function random(run: RunState): number {
  let bits = run.rngState; bits ^= bits << 13; bits ^= bits >>> 17; bits ^= bits << 5;
  run.rngState = bits >>> 0; return run.rngState / 0x100000000;
}

function direction(from: Vec2, to: Vec2): Vec2 {
  const dx = to.x - from.x; const dy = to.y - from.y; const length = Math.hypot(dx, dy);
  return length ? { x: dx / length, y: dy / length } : { x: 1, y: 0 };
}

function nearest(run: RunState, from: Vec2, range: number, excluded: Set<number> = new Set()): EnemyState | undefined {
  let best: EnemyState | undefined; let bestDistance = range * range;
  for (const foe of run.enemies) {
    if (foe.hp <= 0 || excluded.has(foe.id)) continue;
    const square = distanceSquared(from, foe);
    if (square <= bestDistance) { best = foe; bestDistance = square; }
  }
  return best;
}

function effect(run: RunState, kind: EffectState['kind'], position: Vec2, radius: number, durationMs: number, points: Vec2[] = []): void {
  if (run.effects.length >= c.simulation.maxEffects) run.effects.shift();
  run.effects.push({ id: run.nextEntityId++, kind, x: position.x, y: position.y, radius, ttlMs: durationMs, durationMs, points });
}

function damage(run: RunState, foe: EnemyState, amount: number): void {
  if (foe.hp <= 0) return;
  foe.hp -= amount; effect(run, 'hit', foe, foe.radius, c.presentation.hitEffectMs);
}

function explode(run: RunState, position: Vec2, radius: number, amount: number): void {
  effect(run, 'explosion', position, radius, c.weapons.bomb.effectMs);
  for (const foe of run.enemies) if (distanceSquared(position, foe) <= (radius + foe.radius) ** 2) damage(run, foe, amount);
}

function spawn(run: RunState, kind: EnemyKind): void {
  if (run.enemies.length >= c.simulation.maxEnemies) {
    if (kind !== 'boss') return;
    run.enemies.splice(run.enemies.findIndex(foe => foe.kind !== 'boss'), 1);
  }
  const spec = c.enemies[kind]; const angle = random(run) * tau;
  const range = kind === 'boss' ? c.boss.spawnDistance : c.world.spawnDistance;
  const dx = Math.cos(angle) * range; const dy = Math.sin(angle) * range;
  let x = run.player.x + dx; let y = run.player.y + dy;
  // 把越界方向反射回场内，避免玩家站在边界时敌人直接生成在脚下。
  if (x < spec.radius || x > c.world.width - spec.radius) x = run.player.x - dx;
  if (y < spec.radius || y > c.world.height - spec.radius) y = run.player.y - dy;
  const hp = spec.maxHp * (kind === 'boss' ? 1 : 1 + minutes(run.elapsedMs) * c.spawning.healthGrowthPerMinute);
  const foe: EnemyState = { id: run.nextEntityId++, kind, x: clamp(x, spec.radius, c.world.width - spec.radius), y: clamp(y, spec.radius, c.world.height - spec.radius), hp, maxHp: hp, speed: spec.speed, radius: spec.radius, damage: spec.damage, xp: spec.xp, bladeHitCooldownMs: 0 };
  if (kind === 'boss') foe.boss = { phase: 'approach', remainingMs: c.boss.approachMs, targetX: run.player.x, targetY: run.player.y, directionX: 0, directionY: 0 };
  run.enemies.push(foe);
}

function spawnWave(run: RunState, dt: number): void {
  if (!run.bossSpawned && run.elapsedMs >= c.planet.bossAtMs) { run.bossSpawned = true; spawn(run, 'boss'); }
  run.timers.spawnMs -= dt;
  if (run.timers.spawnMs > 0) return;
  const minute = minutes(run.elapsedMs);
  const stage = [...c.spawning.stages].reverse().find(value => run.elapsedMs >= value.atMs) ?? c.spawning.stages[0];
  const count = Math.floor(c.spawning.batchBase + minute * c.spawning.batchPerMinute);
  for (let i = 0; i < count; i++) spawn(run, stage.kinds[Math.floor(random(run) * stage.kinds.length)] as EnemyKind);
  run.timers.spawnMs += Math.max(c.spawning.minIntervalMs, c.spawning.baseIntervalMs - minute * c.spawning.intervalReductionPerMinute);
}

function moveEnemies(run: RunState, dt: number): void {
  const elapsedSeconds = seconds(dt);
  for (const foe of run.enemies) {
    if (foe.hp <= 0) continue;
    foe.bladeHitCooldownMs = Math.max(0, foe.bladeHitCooldownMs - dt);
    let movement = direction(foe, run.player); let speed = foe.speed;
    if (foe.boss) {
      const boss = foe.boss; boss.remainingMs -= dt;
      if (boss.remainingMs <= 0) {
        if (boss.phase === 'approach') {
          boss.phase = 'telegraph'; boss.remainingMs += c.boss.telegraphMs;
          boss.targetX = run.player.x; boss.targetY = run.player.y;
          const locked = direction(foe, run.player); boss.directionX = locked.x; boss.directionY = locked.y;
          const reach = c.boss.chargeSpeed * seconds(c.boss.chargeMs);
          effect(run, 'telegraph', foe, c.boss.telegraphWidth / 2, c.boss.telegraphMs, [{ x: foe.x, y: foe.y }, { x: foe.x + locked.x * reach, y: foe.y + locked.y * reach }]);
        } else if (boss.phase === 'telegraph') { boss.phase = 'charge'; boss.remainingMs += c.boss.chargeMs; }
        else if (boss.phase === 'charge') { boss.phase = 'recovery'; boss.remainingMs += c.boss.recoveryMs; }
        else { boss.phase = 'approach'; boss.remainingMs += c.boss.approachMs; }
      }
      if (boss.phase === 'charge') { movement = { x: boss.directionX, y: boss.directionY }; speed = c.boss.chargeSpeed; }
      else if (boss.phase !== 'approach') speed = 0;
    }
    Object.assign(foe, {
      x: clamp(foe.x + movement.x * speed * elapsedSeconds, foe.radius, c.world.width - foe.radius),
      y: clamp(foe.y + movement.y * speed * elapsedSeconds, foe.radius, c.world.height - foe.radius),
    });
    if (run.player.invulnerableMs <= 0 && distanceSquared(foe, run.player) <= (foe.radius + run.player.radius) ** 2) {
      run.player.hp = Math.max(0, run.player.hp - foe.damage); run.player.invulnerableMs = c.player.invulnerableMs;
      effect(run, 'hit', run.player, run.player.radius, c.presentation.hitEffectMs);
    }
  }
}

function fireProjectile(run: RunState, weapon: 'gun' | 'bomb', target: EnemyState): void {
  if (run.projectiles.length >= c.simulation.maxProjectiles) return;
  const spec = c.weapons[weapon]; const level = run.weapons[weapon]; const aim = direction(run.player, target);
  run.projectiles.push({
    id: run.nextEntityId++, kind: weapon, x: run.player.x, y: run.player.y, vx: aim.x * spec.projectileSpeed, vy: aim.y * spec.projectileSpeed,
    damage: spec.damage + spec.damagePerLevel * (level - 1), radius: spec.projectileRadius, ttlMs: spec.projectileLifeMs,
    pierceRemaining: weapon === 'gun' ? run.chips.pierce * c.chips.pierce.extraPiercesPerLevel : 0, hitEnemyIds: [], targetX: target.x, targetY: target.y,
    explosionRadius: weapon === 'bomb' ? c.weapons.bomb.explosionRadius + c.weapons.bomb.radiusPerLevel * (level - 1) : 0,
  });
  run.player.facingX = aim.x; run.player.facingY = aim.y;
}

function fireArc(run: RunState, target: EnemyState): void {
  const spec = c.weapons.arc; const level = run.weapons.arc; const amount = spec.damage + spec.damagePerLevel * (level - 1);
  const count = spec.jumps + spec.jumpsPerLevel * (level - 1); const visited = new Set<number>();
  const points: Vec2[] = [{ x: run.player.x, y: run.player.y }];
  let current: EnemyState | undefined = target; let endpoint: Vec2 = run.player;
  while (current && visited.size < count) {
    visited.add(current.id); damage(run, current, amount); endpoint = { x: current.x, y: current.y }; points.push(endpoint);
    current = nearest(run, current, spec.chainRange, visited);
  }
  effect(run, 'arc', run.player, 0, spec.effectMs, points);
  const overload = run.chips.overload;
  if (overload) explode(run, endpoint, c.chips.overload.radius + c.chips.overload.radiusPerLevel * (overload - 1), amount * c.chips.overload.damageMultiplier);
}

function orbitBlades(run: RunState): void {
  const level = run.weapons.blade; if (!level) return;
  const spec = c.weapons.blade; const count = spec.bladeCount + spec.bladesPerLevel * (level - 1);
  for (let index = 0; index < count; index++) {
    const angle = run.timers.bladeAngle + tau * index / count;
    const position = { x: run.player.x + Math.cos(angle) * spec.range, y: run.player.y + Math.sin(angle) * spec.range };
    for (const foe of run.enemies) {
      if (foe.hp <= 0 || foe.bladeHitCooldownMs > 0 || distanceSquared(position, foe) > (spec.bladeRadius + foe.radius) ** 2) continue;
      damage(run, foe, spec.damage + spec.damagePerLevel * (level - 1));
      foe.bladeHitCooldownMs = spec.cooldownMs - spec.cooldownReductionPerLevelMs * (level - 1);
    }
  }
}

function useWeapons(run: RunState, dt: number): void {
  run.timers.bladeAngle = (run.timers.bladeAngle + c.weapons.blade.angularSpeed * seconds(dt)) % tau;
  for (const id of weaponIds) {
    run.timers.weaponCooldownMs[id] = Math.max(0, run.timers.weaponCooldownMs[id] - dt);
    if (!run.weapons[id] || id === 'blade' || run.timers.weaponCooldownMs[id] > 0) continue;
    const spec = c.weapons[id]; const target = nearest(run, run.player, spec.range);
    if (!target) continue;
    if (id === 'arc') fireArc(run, target);
    else fireProjectile(run, id, target);
    run.timers.weaponCooldownMs[id] = spec.cooldownMs - spec.cooldownReductionPerLevelMs * (run.weapons[id] - 1);
  }
  orbitBlades(run);
}

function moveProjectiles(run: RunState, dt: number): void {
  const live = [];
  for (const shot of run.projectiles) {
    shot.ttlMs -= dt;
    if (shot.kind === 'bomb') {
      const distance = Math.hypot(shot.targetX - shot.x, shot.targetY - shot.y);
      const travel = Math.hypot(shot.vx, shot.vy) * seconds(dt);
      if (distance <= travel || shot.ttlMs <= 0) {
        if (distance <= travel) { Object.assign(shot, { x: shot.targetX, y: shot.targetY }); }
        explode(run, shot, shot.explosionRadius, shot.damage); continue;
      }
    } else if (shot.ttlMs <= 0) continue;
    shot.x += shot.vx * seconds(dt); shot.y += shot.vy * seconds(dt);
    let consumed = false;
    for (const foe of run.enemies) {
      if (foe.hp <= 0 || shot.hitEnemyIds.includes(foe.id) || distanceSquared(shot, foe) > (shot.radius + foe.radius) ** 2) continue;
      if (shot.kind === 'bomb') { explode(run, shot, shot.explosionRadius, shot.damage); consumed = true; break; }
      damage(run, foe, shot.damage); shot.hitEnemyIds.push(foe.id);
      if (shot.pierceRemaining <= 0) { consumed = true; break; }
      shot.pierceRemaining--;
    }
    if (!consumed) live.push(shot);
  }
  run.projectiles = live;
}

function settleDeaths(run: RunState): boolean {
  let bossKilled = false;
  run.enemies = run.enemies.filter(foe => {
    if (foe.hp > 0) return true;
    run.kills++; effect(run, 'death', foe, foe.radius, c.presentation.deathEffectMs);
    if (foe.kind === 'boss') bossKilled = true;
    if (foe.xp > 0) {
      if (run.gems.length < c.simulation.maxGems) run.gems.push({ id: run.nextEntityId++, x: foe.x, y: foe.y, xp: foe.xp, ageMs: 0 });
      else {
        // 达到对象上限时合并到已有经验，保留奖励总量。
        const gem = run.gems.reduce((best, candidate) => distanceSquared(candidate, foe) < distanceSquared(best, foe) ? candidate : best);
        gem.xp += foe.xp; gem.ageMs = 0;
      }
    }
    return false;
  });
  return bossKilled;
}

function upgradePool(run: RunState): UpgradeChoice[] {
  const pool: UpgradeChoice[] = [];
  for (const id of weaponIds) if (run.weapons[id] < c.weapons[id].maxLevel) {
    const level = run.weapons[id] + 1; const spec = c.weapons[id];
    pool.push({ id: `weapon.${id}:${level}`, kind: 'weapon', target: id, level, titleKey: spec.titleKey, descriptionKey: spec.descriptionKey });
  }
  for (const id of chipIds) {
    const spec = c.chips[id];
    if (run.chips[id] >= spec.maxLevel || ('weapon' in spec && run.weapons[spec.weapon as WeaponId] === 0)) continue;
    const level = run.chips[id] + 1;
    pool.push({ id: `chip.${id}:${level}`, kind: 'chip', target: id, level, titleKey: spec.titleKey, descriptionKey: spec.descriptionKey });
  }
  return pool;
}

function offerUpgrade(run: RunState): void {
  if (run.pendingUpgrades <= 0) { run.choices = []; run.phase = 'running'; return; }
  const pool = upgradePool(run);
  if (pool.length === 0) { run.pendingUpgrades = 0; run.choices = []; run.phase = 'running'; return; }
  for (let index = pool.length - 1; index > 0; index--) {
    const other = Math.floor(random(run) * (index + 1)); [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  run.choices = pool.slice(0, c.experience.choiceCount); run.phase = 'upgrade';
}

function collectExperience(run: RunState, dt: number): void {
  const radius = c.player.pickupRadius + c.chips.magnet.pickupRadiusPerLevel * run.chips.magnet;
  run.gems = run.gems.filter(gem => {
    gem.ageMs += dt;
    if (gem.ageMs >= c.experience.maxGemAgeMs) return false;
    if (distanceSquared(gem, run.player) > radius * radius) return true;
    run.xp += gem.xp; return false;
  });
  while (run.level < c.simulation.maxLevel && run.xp >= run.xpToNext) {
    run.xp -= run.xpToNext; run.level++; run.pendingUpgrades++;
    run.xpToNext = c.experience.firstLevelXp + (run.level - 1) * c.experience.perLevelXp;
  }
  if (run.pendingUpgrades) offerUpgrade(run);
}

function fixedStep(run: RunState, dt: number, input: RunInput): void {
  run.elapsedMs += dt;
  run.player.invulnerableMs = Math.max(0, run.player.invulnerableMs - dt);
  for (const visible of run.effects) visible.ttlMs -= dt;
  run.effects = run.effects.filter(visible => visible.ttlMs > 0);
  if (run.player.hp <= 0) { run.phase = 'defeat'; return; }
  const length = Math.max(1, Math.hypot(input.x, input.y)); const dx = input.x / length; const dy = input.y / length;
  Object.assign(run.player, {
    x: clamp(run.player.x + dx * c.player.speed * seconds(dt), run.player.radius, c.world.width - run.player.radius),
    y: clamp(run.player.y + dy * c.player.speed * seconds(dt), run.player.radius, c.world.height - run.player.radius),
  });
  if (dx || dy) { run.player.facingX = dx; run.player.facingY = dy; }
  spawnWave(run, dt); moveEnemies(run, dt);
  // 接触致死的这一步不再攻击，确保与击败 Boss 同时发生时失败优先。
  if (run.player.hp <= 0) { run.phase = 'defeat'; return; }
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + c.chips.repair.regenPerSecondPerLevel * run.chips.repair * seconds(dt));
  useWeapons(run, dt); moveProjectiles(run, dt);
  if (settleDeaths(run)) { run.phase = 'victory'; run.choices = []; return; }
  collectExperience(run, dt);
}

export function stepRun(run: RunState, deltaMs: number, input: RunInput): void {
  if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new RangeError('时间必须是有限非负数值');
  if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) throw new RangeError('移动输入必须是有限数值');
  if (run.phase !== 'running') return;
  run.timers.accumulatorMs += Math.min(deltaMs, c.simulation.maxFrameMs);
  while (run.timers.accumulatorMs >= c.simulation.fixedStepMs && run.phase === 'running') {
    run.timers.accumulatorMs -= c.simulation.fixedStepMs; fixedStep(run, c.simulation.fixedStepMs, input);
  }
  if (run.phase !== 'running') run.timers.accumulatorMs = 0;
}

export function chooseUpgrade(run: RunState, id: string): boolean {
  if (run.phase !== 'upgrade') return false;
  const choice = run.choices.find(option => option.id === id); if (!choice) return false;
  if (choice.kind === 'weapon') run.weapons[choice.target as WeaponId] = choice.level;
  else {
    run.chips[choice.target as ChipId] = choice.level;
    if (choice.target === 'repair') run.player.hp = Math.min(run.player.maxHp, run.player.hp + c.chips.repair.healOnAcquire);
  }
  run.pendingUpgrades = Math.max(0, run.pendingUpgrades - 1); offerUpgrade(run); return true;
}

export function setPaused(run: RunState, paused: boolean): void {
  if (paused && (run.phase === 'running' || run.phase === 'upgrade')) {
    run.resumePhase = run.phase; run.phase = 'paused'; run.timers.accumulatorMs = 0;
  } else if (!paused && run.phase === 'paused') run.phase = run.resumePhase;
}
