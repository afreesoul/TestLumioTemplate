/**
 * 首版初始平衡均为「推断待验证」；Boss 出场 600000ms 引用已批准的约 10 分钟目标。
 * 验证方式：完整 10～15 分钟试玩，观察受伤、升级间隔、构筑成型与 Boss 击杀耗时。
 * 时间单位 ms，距离单位世界像素，速度单位像素/秒。
 */
export const gameConfig = {
  planet: { id: 'verdant', nameKey: 'planet.verdant', bossAtMs: 600000 },
  world: { width: 2800, height: 2000, spawnDistance: 680 },
  simulation: { fixedStepMs: 20, maxFrameMs: 100, defaultSeed: 68421, maxEnemies: 240, maxProjectiles: 300, maxGems: 300, maxEffects: 160, maxLevel: 40 },
  player: { maxHp: 100, speed: 230, radius: 16, invulnerableMs: 800, pickupRadius: 64, initialWeapon: 'gun', initialWeaponLevel: 1 },
  experience: { firstLevelXp: 8, perLevelXp: 5, choiceCount: 3, maxGemAgeMs: 180000 },
  spawning: { baseIntervalMs: 850, minIntervalMs: 120, intervalReductionPerMinute: 75, batchBase: 1, batchPerMinute: 0.35, healthGrowthPerMinute: 0.10, stages: [
    { atMs: 0, kinds: ['crawler'] },
    { atMs: 60000, kinds: ['crawler', 'runner'] },
    { atMs: 180000, kinds: ['crawler', 'runner', 'brute'] },
  ] },
  enemies: {
    crawler: { maxHp: 16, speed: 65, radius: 15, damage: 9, xp: 1, color: '#d685c1' },
    runner: { maxHp: 11, speed: 115, radius: 11, damage: 7, xp: 1, color: '#e8b66e' },
    brute: { maxHp: 90, speed: 40, radius: 25, damage: 17, xp: 5, color: '#a995ed' },
    boss: { maxHp: 6500, speed: 48, radius: 56, damage: 24, xp: 0, color: '#f58681' },
  },
  boss: { approachMs: 2300, telegraphMs: 1100, chargeMs: 650, recoveryMs: 1200, chargeSpeed: 520, spawnDistance: 540, telegraphWidth: 116 },
  weapons: {
    gun: { titleKey: 'weapon.gun', descriptionKey: 'weapon.gun.description', maxLevel: 5, damage: 15, damagePerLevel: 8, cooldownMs: 350, cooldownReductionPerLevelMs: 30, range: 850, projectileSpeed: 710, projectileRadius: 5, projectileLifeMs: 1400, projectileCount: 1 },
    arc: { titleKey: 'weapon.arc', descriptionKey: 'weapon.arc.description', maxLevel: 5, damage: 20, damagePerLevel: 10, cooldownMs: 1400, cooldownReductionPerLevelMs: 100, range: 480, chainRange: 210, jumps: 3, jumpsPerLevel: 1, effectMs: 180 },
    blade: { titleKey: 'weapon.blade', descriptionKey: 'weapon.blade.description', maxLevel: 5, damage: 16, damagePerLevel: 8, cooldownMs: 480, cooldownReductionPerLevelMs: 35, range: 98, bladeRadius: 19, bladeCount: 2, bladesPerLevel: 1, angularSpeed: 3.2, effectMs: 110 },
    bomb: { titleKey: 'weapon.bomb', descriptionKey: 'weapon.bomb.description', maxLevel: 5, damage: 46, damagePerLevel: 24, cooldownMs: 2000, cooldownReductionPerLevelMs: 150, range: 700, projectileSpeed: 370, projectileRadius: 8, projectileLifeMs: 2100, explosionRadius: 100, radiusPerLevel: 12, effectMs: 380 },
  },
  chips: {
    pierce: { titleKey: 'chip.pierce', descriptionKey: 'chip.pierce.description', maxLevel: 3, weapon: 'gun', extraPiercesPerLevel: 1 },
    overload: { titleKey: 'chip.overload', descriptionKey: 'chip.overload.description', maxLevel: 3, weapon: 'arc', radius: 95, radiusPerLevel: 18, damageMultiplier: 0.8 },
    magnet: { titleKey: 'chip.magnet', descriptionKey: 'chip.magnet.description', maxLevel: 3, pickupRadiusPerLevel: 55 },
    repair: { titleKey: 'chip.repair', descriptionKey: 'chip.repair.description', maxLevel: 3, healOnAcquire: 25, regenPerSecondPerLevel: 0.65 },
  },
  save: { version: 1, slot: 'progress', localKey: 'doomsday-journey.progress.v1', allowedPlanetIds: ['verdant'] },
  presentation: { cameraWidth: 1280, cameraHeight: 720, gridSize: 80, gemRadius: 5, hitEffectMs: 130, deathEffectMs: 260, background: '#101f28', grid: '#1b343b', player: '#a5f4cf', gun: '#f4e6a6', arc: '#81dff8', blade: '#b2f4db', bomb: '#ffbc7a', gem: '#8ee0ba' },
};

export type GameConfig = typeof gameConfig;

/** 返回所有配表错误；调用方在加载时集中显示，不静默改表。 */
export function validateGameConfig(config: unknown): string[] {
  const errors: string[] = [];
  const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
  const visit = (value: unknown, template: unknown, path: string): void => {
    if (Array.isArray(template)) {
      if (!Array.isArray(value) || value.length === 0) { errors.push(`${path}: 必须是非空数组`); return; }
      for (let index = 0; index < value.length; index++) visit(value[index], template[0], `${path}.${index}`);
    } else if (object(template)) {
      if (!object(value)) { errors.push(`${path || 'config'}: 必须是配置对象`); return; }
      for (const key of Object.keys(template)) visit(value[key], template[key], path ? `${path}.${key}` : key);
    } else if (typeof template === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) { errors.push(`${path}: 必须是有限非负数值`); return; }
      const canBeZero = path.endsWith('.atMs') || path.endsWith('.xp') || path.includes('Growth') || path.includes('Reduction') || path.includes('PerMinute');
      if (!canBeZero && value === 0) errors.push(`${path}: 必须大于零`);
      if ((path.includes('simulation.max') || path.endsWith('maxLevel') || path.endsWith('choiceCount') || path.endsWith('jumps') || path.endsWith('projectileCount') || path.endsWith('bladeCount') || path.endsWith('initialWeaponLevel') || path.endsWith('version')) && !Number.isInteger(value)) errors.push(`${path}: 必须是整数`);
    } else if (typeof value !== typeof template || (typeof value === 'string' && value.length === 0)) {
      errors.push(`${path}: 类型错误或字符串为空`);
    }
  };
  visit(config, gameConfig, '');
  if (!object(config)) return errors;
  const record = (value: unknown): Record<string, unknown> => object(value) ? value : {};
  const weapons = record(config.weapons);
  const enemies = record(config.enemies);
  const chips = record(config.chips);
  const player = record(config.player);
  if (typeof player.initialWeapon !== 'string' || !(player.initialWeapon in weapons)) errors.push('player.initialWeapon: 引用了不存在的武器');
  for (const [id, chip] of Object.entries(chips)) {
    const weapon = record(chip).weapon;
    if (weapon !== undefined && (typeof weapon !== 'string' || !(weapon in weapons))) errors.push(`chips.${id}.weapon: 引用了不存在的武器`);
  }
  const stages = record(config.spawning).stages;
  if (Array.isArray(stages)) {
    let lastAt = -1;
    stages.forEach((stage, index) => {
      const fields = record(stage);
      if (typeof fields.atMs === 'number') {
        if (fields.atMs < lastAt) errors.push(`spawning.stages.${index}.atMs: 波次必须按时间递增`);
        lastAt = fields.atMs;
      }
      if (Array.isArray(fields.kinds) && fields.kinds.some(kind => typeof kind !== 'string' || !(kind in enemies) || kind === 'boss')) errors.push(`spawning.stages.${index}.kinds: 引用了不存在的普通敌人`);
    });
  }
  const save = record(config.save);
  const planet = record(config.planet);
  if (Array.isArray(save.allowedPlanetIds) && !save.allowedPlanetIds.includes(planet.id)) errors.push('save.allowedPlanetIds: 未包含当前星球');
  const count = record(config.experience).choiceCount;
  if (typeof count === 'number' && count > Object.keys(weapons).length + Object.keys(chips).length) errors.push('experience.choiceCount: 超出升级候选数量');
  if (typeof player.initialWeapon === 'string') {
    const max = record(weapons[player.initialWeapon]).maxLevel;
    if (typeof max === 'number' && typeof player.initialWeaponLevel === 'number' && player.initialWeaponLevel > max) errors.push('player.initialWeaponLevel: 超出武器最高等级');
  }
  return errors;
}
