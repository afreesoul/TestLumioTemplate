import type { gameConfig } from '../../../../../Config/game';

export type WeaponId = keyof typeof gameConfig.weapons;
export type ChipId = keyof typeof gameConfig.chips;
export type EnemyKind = keyof typeof gameConfig.enemies;
export type RunPhase = 'ready' | 'running' | 'upgrade' | 'paused' | 'victory' | 'defeat';
export interface Vec2 { x: number; y: number }
export interface RunInput extends Vec2 {}

export interface UpgradeChoice {
  id: string;
  kind: 'weapon' | 'chip';
  target: WeaponId | ChipId;
  /** 选择后达到的等级。 */
  level: number;
  titleKey: string;
  descriptionKey: string;
}

export interface PlayerState extends Vec2 {
  hp: number;
  maxHp: number;
  radius: number;
  invulnerableMs: number;
  facingX: number;
  facingY: number;
}

export interface BossState {
  phase: 'approach' | 'telegraph' | 'charge' | 'recovery';
  /** 当前行为剩余毫秒，暂停期间不递减。 */
  remainingMs: number;
  /** 预警开始时锁定目标，冲锋期间不追踪玩家。 */
  targetX: number;
  targetY: number;
  directionX: number;
  directionY: number;
}

export interface EnemyState extends Vec2 {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  xp: number;
  /** 环绕刃对同一敌人的再次命中冷却。 */
  bladeHitCooldownMs: number;
  boss?: BossState;
}

export interface ProjectileState extends Vec2 {
  id: number;
  kind: 'gun' | 'bomb';
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  ttlMs: number;
  pierceRemaining: number;
  hitEnemyIds: number[];
  /** 爆破弹落点，普通弹忽略。 */
  targetX: number;
  targetY: number;
  explosionRadius: number;
}

export interface GemState extends Vec2 {
  id: number;
  xp: number;
  ageMs: number;
}

export interface EffectState extends Vec2 {
  id: number;
  kind: 'arc' | 'explosion' | 'hit' | 'death' | 'telegraph';
  radius: number;
  ttlMs: number;
  durationMs: number;
  /** 电弧折线、冲锋预警终点；其他效果使用空数组。 */
  points: Vec2[];
}

export interface RunState {
  phase: RunPhase;
  planetId: string;
  elapsedMs: number;
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  gems: GemState[];
  effects: EffectState[];
  /** 所有武器/芯片均有键，0 表示未获得。 */
  weapons: Record<WeaponId, number>;
  chips: Record<ChipId, number>;
  choices: UpgradeChoice[];
  level: number;
  xp: number;
  xpToNext: number;
  pendingUpgrades: number;
  kills: number;
  bossSpawned: boolean;
  seed: number;
  rngState: number;
  nextEntityId: number;
  /** 只累计正常战斗时间，不累计暂停和升级选择的时间。 */
  timers: {
    spawnMs: number;
    weaponCooldownMs: Record<WeaponId, number>;
    bladeAngle: number;
    accumulatorMs: number;
  };
  resumePhase: 'running' | 'upgrade';
}

export interface ProgressData { version: 1; rescuedPlanets: string[] }
export interface ProgressResult {
  status: 'ready' | 'saved' | 'guest' | 'conflict' | 'error';
  data: ProgressData;
  messageKey: string;
  code?: string;
  cloud?: ProgressData;
}
export interface ProgressPort {
  dispose?(): void;
  load(): Promise<ProgressResult>;
  rescue(planetId: string): Promise<ProgressResult>;
  resolveConflict(choice: 'local' | 'cloud'): Promise<ProgressResult>;
}
export interface LocalStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
