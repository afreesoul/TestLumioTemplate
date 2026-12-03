import type { WebStageSize } from 'lgui/host';
import type { EnemyState, RunState } from '../src/modules/common/GameModel';
import { gameConfig as cfg } from '../../../Config/game';

export class BattleRenderer {
  private readonly g: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private ratio = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建 2D 战场画布');
    this.g = context;
  }

  resize(size: WebStageSize) {
    this.width = size.width; this.height = size.height; this.ratio = size.pixelRatio;
    this.canvas.width = Math.round(size.width * size.pixelRatio);
    this.canvas.height = Math.round(size.height * size.pixelRatio);
  }

  render(run: RunState) {
    const g = this.g;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.fillStyle = cfg.presentation.background; g.fillRect(0, 0, this.width, this.height);
    if (run.phase === 'ready') { this.planet(); return; }
    const scale = Math.max(this.width / cfg.presentation.cameraWidth, this.height / cfg.presentation.cameraHeight);
    const vw = this.width / scale, vh = this.height / scale;
    const cameraX = Math.max(0, Math.min(cfg.world.width - vw, run.player.x - vw / 2));
    const cameraY = Math.max(0, Math.min(cfg.world.height - vh, run.player.y - vh / 2));
    g.scale(scale, scale); g.translate(-cameraX, -cameraY);
    this.ground(cameraX, cameraY, vw, vh);
    for (const gem of run.gems) {
      const r = cfg.presentation.gemRadius;
      g.fillStyle = cfg.presentation.gem; g.beginPath();
      g.moveTo(gem.x, gem.y - r); g.lineTo(gem.x + r, gem.y); g.lineTo(gem.x, gem.y + r); g.lineTo(gem.x - r, gem.y); g.closePath(); g.fill();
    }
    for (const enemy of run.enemies) if (enemy.boss?.phase === 'telegraph') {
      g.save(); g.translate(enemy.x, enemy.y); g.rotate(Math.atan2(enemy.boss.directionY, enemy.boss.directionX));
      const length = cfg.boss.chargeSpeed * cfg.boss.chargeMs / 1000;
      g.fillStyle = '#f5868138'; g.strokeStyle = '#f6a191'; g.lineWidth = 2;
      g.fillRect(0, -cfg.boss.telegraphWidth / 2, length, cfg.boss.telegraphWidth);
      g.strokeRect(0, -cfg.boss.telegraphWidth / 2, length, cfg.boss.telegraphWidth);
      g.restore();
    }
    for (const enemy of run.enemies) this.enemy(enemy, run.elapsedMs);
    for (const projectile of run.projectiles) {
      g.fillStyle = projectile.kind === 'bomb' ? cfg.presentation.bomb : cfg.presentation.gun;
      if (projectile.kind === 'bomb') this.circle(projectile.x, projectile.y, projectile.radius, g.fillStyle);
      else { g.lineWidth = projectile.radius; g.lineCap = 'round'; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(projectile.x, projectile.y); g.lineTo(projectile.x - projectile.vx * 0.018, projectile.y - projectile.vy * 0.018); g.stroke(); }
    }
    if (run.weapons.blade > 0) {
      const count = cfg.weapons.blade.bladeCount + (run.weapons.blade - 1) * cfg.weapons.blade.bladesPerLevel;
      for (let i = 0; i < count; i++) {
        const a = run.timers.bladeAngle + Math.PI * 2 * i / count;
        const x = run.player.x + Math.cos(a) * cfg.weapons.blade.range, y = run.player.y + Math.sin(a) * cfg.weapons.blade.range;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = cfg.presentation.blade; g.beginPath(); g.moveTo(-7, -cfg.weapons.blade.bladeRadius); g.lineTo(9, 0); g.lineTo(-7, cfg.weapons.blade.bladeRadius); g.closePath(); g.fill(); g.restore();
      }
    }
    const p = run.player;
    g.save();
    if (p.invulnerableMs > 0) g.globalAlpha = Math.floor(p.invulnerableMs / 80) % 2 ? 0.45 : 1;
    this.circle(p.x, p.y + p.radius * 0.6, p.radius * 1.25, '#05101599');
    this.circle(p.x, p.y, p.radius + 4, '#304e4a'); this.circle(p.x, p.y, p.radius, cfg.presentation.player);
    g.fillStyle = '#21433d'; g.fillRect(p.x - p.radius * 0.6, p.y - p.radius * 0.25, p.radius * 1.2, p.radius * 0.45);
    g.strokeStyle = cfg.presentation.gun; g.lineWidth = 7; g.beginPath(); g.moveTo(p.x + p.facingX * 8, p.y + p.facingY * 8); g.lineTo(p.x + p.facingX * 26, p.y + p.facingY * 26); g.stroke();
    g.restore();
    for (const effect of run.effects) {
      const life = effect.ttlMs / effect.durationMs;
      g.save(); g.globalAlpha = life;
      if (effect.kind === 'arc') {
        g.strokeStyle = cfg.presentation.arc; g.lineWidth = 3; g.beginPath(); g.moveTo(effect.x, effect.y);
        for (const point of effect.points) g.lineTo(point.x, point.y); g.stroke();
      } else if (effect.kind === 'explosion') {
        this.circle(effect.x, effect.y, effect.radius * (1 - life * 0.5), '#ffbc7a44');
        g.strokeStyle = cfg.presentation.bomb; g.lineWidth = 3; g.beginPath(); g.arc(effect.x, effect.y, effect.radius, 0, Math.PI * 2); g.stroke();
      } else if (effect.kind === 'death') {
        g.strokeStyle = '#dfd0c0'; g.lineWidth = 1; g.beginPath(); g.arc(effect.x, effect.y, effect.radius * (2 - life), 0, Math.PI * 2); g.stroke();
      } else if (effect.kind === 'hit') this.circle(effect.x, effect.y, effect.radius * life, '#fff2d0');
      g.restore();
    }
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    if (run.phase !== 'running') { g.fillStyle = '#08191a55'; g.fillRect(0, 0, this.width, this.height); }
  }

  private circle(x: number, y: number, radius: number, color: string | CanvasGradient | CanvasPattern) {
    const g = this.g; g.fillStyle = color; g.beginPath(); g.arc(x, y, Math.max(0, radius), 0, Math.PI * 2); g.fill();
  }

  private ground(x: number, y: number, w: number, h: number) {
    const g = this.g, grid = cfg.presentation.gridSize;
    g.strokeStyle = cfg.presentation.grid; g.lineWidth = 1; g.beginPath();
    for (let gx = Math.floor(x / grid) * grid; gx < x + w; gx += grid) { g.moveTo(gx, y); g.lineTo(gx, y + h); }
    for (let gy = Math.floor(y / grid) * grid; gy < y + h; gy += grid) { g.moveTo(x, gy); g.lineTo(x + w, gy); }
    g.stroke();
    for (let gx = Math.floor(x / grid) - 1; gx < (x + w) / grid + 1; gx++) for (let gy = Math.floor(y / grid) - 1; gy < (y + h) / grid + 1; gy++) {
      const hash = Math.abs(Math.sin(gx * 54.7 + gy * 137.9));
      if (hash < 0.65) continue;
      const px = gx * grid + hash * grid, py = gy * grid + hash * grid / 2;
      this.circle(px, py, 3 + hash * 8, '#26443e');
      g.strokeStyle = '#466354'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 6, py - 7); g.stroke();
    }
    g.strokeStyle = '#5d8b7c'; g.lineWidth = 4; g.strokeRect(0, 0, cfg.world.width, cfg.world.height);
  }

  private enemy(enemy: EnemyState, elapsedMs: number) {
    const g = this.g, r = enemy.radius;
    const color = cfg.enemies[enemy.kind].color;
    this.circle(enemy.x, enemy.y + r * 0.65, r, '#07131888');
    g.save(); g.translate(enemy.x, enemy.y);
    if (enemy.kind === 'runner') {
      g.rotate(Math.atan2(enemy.y, enemy.x) + elapsedMs * 0.001); g.fillStyle = color; g.beginPath();
      g.moveTo(0, -r * 1.25); g.lineTo(r, r); g.lineTo(-r, r); g.closePath(); g.fill();
    } else if (enemy.kind === 'brute' || enemy.kind === 'boss') {
      g.fillStyle = color; g.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI * i / 3; if (!i) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); this.circle(0, 0, r * 0.65, '#352b4a'); this.circle(0, 0, r * 0.32, color);
    } else { this.circle(0, 0, r, color); this.circle(-r * 0.25, -r * 0.15, r * 0.45, '#654357'); }
    this.circle(-r * 0.24, -r * 0.1, 2.2, '#f8f0c8'); this.circle(r * 0.24, -r * 0.1, 2.2, '#f8f0c8');
    if (enemy.hp < enemy.maxHp) { g.fillStyle = '#15272a'; g.fillRect(-r, -r - 9, r * 2, 4); g.fillStyle = color; g.fillRect(-r, -r - 9, r * 2 * enemy.hp / enemy.maxHp, 4); }
    g.restore();
  }

  private planet() {
    const g = this.g, w = this.width, h = this.height;
    for (let i = 0; i < 90; i++) {
      const x = (Math.sin(i * 127.1) * 0.5 + 0.5) * w, y = (Math.cos(i * 311.7) * 0.5 + 0.5) * h;
      this.circle(x, y, i % 5 === 0 ? 1.8 : 0.8, '#659390');
    }
    const x = w * 0.74, y = h * 0.48, r = Math.min(w * 0.20, h * 0.31);
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 1.6);
    glow.addColorStop(0, '#4b9e7955'); glow.addColorStop(1, '#4b9e7900');
    this.circle(x, y, r * 1.6, glow);
    g.strokeStyle = '#477f6c'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, r * 1.4, r * 0.45, -0.25, 0, Math.PI * 2); g.stroke();
    const sphere = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x + r * 0.2, y + r * 0.3, r * 1.4);
    sphere.addColorStop(0, '#8ac7a1'); sphere.addColorStop(0.4, '#36795f'); sphere.addColorStop(1, '#0b2528');
    g.fillStyle = sphere; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
    for (let i = 0; i < 12; i++) {
      const px = x + Math.sin(i * 5.4) * r, py = y + Math.cos(i * 2.1) * r;
      this.circle(px, py, r * (0.1 + (i % 3) * 0.045), i % 2 ? '#1f4c4155' : '#a5ca8366');
    }
    g.restore(); g.strokeStyle = '#9bceb4'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
}
