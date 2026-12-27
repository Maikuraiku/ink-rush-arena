import {
  WIDTH, LENGTH, ROUND_TIME, RADIUS, clamp, spawnFor, resolveMovement, elevation, surface,
  angleDiff, occluded, springs, SPRING_RADIUS
} from './court.js';
import { GUNS, aimScale } from './gear.js';
import { Paint } from './paint.js';
import { botInput } from './bots.js';
import { BOMB_SPLASH, fly } from './flight.js';

export const INTRO = 2.8;
export const BOMB_RELOAD = 8;
export const RUSH_TIME = 5;
export const RUSH_TURF = 3200; // 200 m² per full gauge, including repainted enemy turf.
export const STEP = 1 / 60;
const GRAVITY = 20;

export function idle(yaw = 0) {
  return { x: 0, z: 0, yaw, pitch: -.115, jump: false, dive: false, shoot: false, bomb: false, rush:false };
}

function newPlayer(id, bot) {
  const start = spawnFor(id);
  return {
    id, team: Math.floor(id / 2), bot, gun:0, ...start,
    y: 0, vy: 0, pitch: -.115, grounded: true, speed: 0, diving: false, onPad:false,
    hp: 100, ink: 100, cooldown: 0, reload: 0, shield: 1.2, dead: 0, hurt: 0, rush:0, charge:0,
    points: 0, tags: 0, deaths: 0, fired: 0, step: 0, respawnSerial: 0,
    mind: { goal: { x: start.x * 2, z: -Math.sign(start.z) * 3 },
      goalTime: 4.2, routeTime: 0, thinkTime: 0, refilling: false }
  };
}

function onOwnPaint(p, paint) {
  return paint.at(p.x, p.z) === p.team && p.y - elevation(p.x, p.z) < .10;
}

// Shared movement prediction keeps a guest responsive between host snapshots.
export function move(p, input, paint, dt) {
  p.yaw = input.yaw;
  p.pitch = clamp(input.pitch, -.83, .52);
  const own = onOwnPaint(p, paint);
  const enemy = paint.at(p.x, p.z) === 1 - p.team && p.grounded;
  p.diving = input.dive && own && p.grounded && !input.jump;
  const len = Math.hypot(input.x, input.z);
  const speed = (p.diving ? 9.1 : enemy ? 3.95 : p.rush>0 ? 6.45 : 5.65) * Math.min(1, len);
  p.speed = speed;
  if (input.jump && p.grounded) {
    p.vy = 6.78;
    p.grounded = false;
  }
  if (len > 0) resolveMovement(p, input.x / len * speed * dt, input.z / len * speed * dt);
  const ground = surface(p.x, p.z, p.y + .105);
  p.vy -= GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y < ground + .012 && p.vy <= 0) {
    p.y = ground;
    p.vy = 0;
    p.grounded = true;
  } else if (p.y > ground + .09) p.grounded = false;
  if (p.grounded && !input.jump && Math.abs(p.y - ground) < .11) p.y = ground;
  p.step += speed * dt * 2.47;
  const onPad=springs.length>0&&springs.some(pad=>(p.x-pad.x)**2+(p.z-pad.z)**2<=SPRING_RADIUS**2);
  const launch=onPad&&!p.onPad&&p.grounded&&!p.diving;
  p.onPad=onPad;
  if(launch) {
    p.vy=11.75;
    p.grounded=false;
    p.y+=.045;
  }
  return launch;
}

export class Match {
  constructor(online = false) {
    this.online = online;
    this.paint = new Paint();
    this.players = [0, 1, 2, 3].map(id => newPlayer(id, id !== 0 && (!online || id !== 2)));
    this.time = -INTRO;
    this.shots = [];
    this.events = [];
    this.nextId = 1;
    this.spawnInk();
  }

  spawnInk() {
    for (const p of this.players) this.paint.stamp(p.x, p.z, 1.58, p.team);
  }

  get finished() { return this.time >= ROUND_TIME; }
  get remaining() { return Math.ceil(ROUND_TIME - Math.max(0, this.time)); }

  emit(type, x, y, z, team, id, source=id) {
    this.events.push({ type, x, y, z, team, id, source, serial: this.nextId++ });
    if (this.events.length > 180) this.events.shift();
  }

  splash(player, x, z, radius) {
    if (Math.abs(x) > WIDTH / 2 + radius || Math.abs(z) > LENGTH / 2 + radius) return;
    const gained=this.paint.stamp(x,z,radius,player.team);
    player.points+=gained;
    if(player.rush<=0&&player.dead<=0)player.charge=Math.min(100,player.charge+gained*100/RUSH_TURF);
  }

  hit(p, shooter, amount) {
    if (p.team === shooter.team || p.shield > 0 || p.dead > 0) return;
    p.hp = Math.max(0, p.hp - amount);
    p.hurt = 1;
    this.emit('hit', p.x, p.y + .9, p.z, shooter.team, p.id, shooter.id);
    if (p.hp > 0) return;
    p.dead = 2.45;
    p.rush=0;
    p.deaths++;
    p.diving = false;
    shooter.tags++;
    this.splash(shooter, p.x, p.z, 1.85);
    this.emit('pop', p.x, p.y + .8, p.z, shooter.team, p.id, shooter.id);
  }

  respawn(p) {
    const start = spawnFor(p.id);
    Object.assign(p, start, { y: 0, vy: 0, pitch: -.115, hp: 100, ink: 100, grounded: true,
      speed: 0, diving: false, dead: 0, shield: 2, hurt: 0, reload: 0, onPad:false });
    p.respawnSerial++;
    p.mind.goalTime = 0;
    this.paint.stamp(p.x, p.z, 1.45, p.team);
    this.emit('spawn', p.x, p.y, p.z, p.team, p.id);
  }

  fire(p, bomb) {
    const gun=GUNS[p.gun];
    let yaw = p.yaw, pitch = p.pitch*aimScale(p.gun);
    // A small aim cone helps thumb controls track a moving target.
    if (!bomb) {
      let best = p.bot ? .045 : p.gun===2?.09:.14;
      for (const enemy of this.players) {
        if (enemy.team === p.team || enemy.dead > 0 || enemy.diving) continue;
        const dx = enemy.x - p.x, dz = enemy.z - p.z, distance = Math.hypot(dx, dz);
        if (distance > gun.range || distance < .01) continue;
        const targetYaw = Math.atan2(dx, -dz);
        const travel = distance / gun.speed;
        const rise = .5 * gun.gravity * travel * travel - gun.loft * travel;
        const targetPitch = Math.atan2(enemy.y - p.y + rise, distance);
        const error = Math.hypot(angleDiff(p.yaw, targetYaw), (targetPitch - p.pitch*aimScale(p.gun)) * .61);
        if (error < best && !occluded(p.x, p.y + .9, p.z, enemy.x, enemy.y + .73, enemy.z)) {
          best = error;
          yaw = targetYaw;
          pitch = targetPitch;
        }
      }
    }
    const speed=bomb?11.2:gun.speed;
    const speedXZ=bomb?speed:Math.cos(pitch)*speed;
    const offsets=bomb?[0]:gun.fan;
    const spread=p.bot?[.17,.11,.055][this.options?.difficulty??1]:gun.spread;
    for(const offset of offsets) {
      const direction=yaw+offset+(bomb?0:(Math.random()-.5)*spread);
      const dx=Math.sin(direction),dz=-Math.cos(direction);
      const id=this.nextId++;
      this.shots.push({id,owner:p.id,team:p.team,bomb,gun:p.gun,
        x:p.x+dx*.40,y:p.y+(bomb?1.23:.84),z:p.z+dz*.40,
        vx:dx*speedXZ,vz:dz*speedXZ,
        vy:bomb?clamp(5.3+p.pitch*8,1.3,8.6):Math.sin(pitch)*speed+gun.loft-Math.abs(offset)*.94,
        life:bomb?1.3:gun.life});
    }
    if(bomb)p.cooldown=BOMB_RELOAD;
    else {
      if(!p.rush)p.ink=Math.max(0,p.ink-gun.cost);
      p.reload=gun.delay*(p.rush?.78:1);
      p.fired++;
      this.splash(p,p.x,p.z,.53);
    }
    this.emit(bomb?'throw':'fire',p.x+Math.sin(yaw)*.4,p.y+.86,p.z-Math.cos(yaw)*.4,p.team,p.id);
  }

  burst(b) {
    const player = this.players[b.owner];
    const radius = b.bomb ? BOMB_SPLASH : GUNS[b.gun].splash;
    this.splash(player, b.x, b.z, radius);
    this.emit(b.bomb ? 'blast' : 'splash', b.x, Math.max(elevation(b.x,b.z) + .085, b.y), b.z, player.team, b.owner);
    if (!b.bomb) return;
    for (const p of this.players) {
      const range = Math.hypot(p.x - b.x, p.z - b.z, p.y - b.y);
      if (range < 3.8 && !occluded(b.x, b.y + .54, b.z, p.x, p.y + .82, p.z)) {
        this.hit(p, player, range < 1.85 ? 108 : 56);
      }
    }
  }

  stepShot(b, dt) {
    if (!fly(b,dt)) return false;
    for (const player of this.players) {
      if (player.team === b.team || player.dead > 0 || player.shield > 0) continue;
      if (b.y < player.y - .1 || b.y > player.y + (player.diving ? .37 : 1.56)) continue;
      if (Math.hypot(b.x - player.x, b.z - player.z) < RADIUS + .18) {
        if (!b.bomb) this.hit(player, this.players[b.owner], GUNS[b.gun].damage);
        return false;
      }
    }
    // Low droplets fall from the main stream to make a continuous swim lane.
    if (!b.bomb && b.y - elevation(b.x, b.z) < 1.9) {
      this.splash(this.players[b.owner], b.x, b.z, GUNS[b.gun].trail);
    }
    return true;
  }

  step(dt, inputs) {
    if (this.finished) return;
    this.time = Math.min(ROUND_TIME, this.time + dt);
    if (this.time < 0) return;
    for (const p of this.players) {
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.reload = Math.max(0, p.reload - dt);
      p.rush = Math.max(0,p.rush-dt);
      p.shield = Math.max(0, p.shield - dt);
      p.hurt = Math.max(0, p.hurt - dt * .85);
      if (p.dead > 0) {
        p.dead -= dt;
        if (p.dead <= 0) this.respawn(p);
        continue;
      }
      const input = p.bot ? botInput(this, p, dt) : inputs[p.id] || idle(p.yaw);
      if(input.rush&&p.charge>=100&&!p.rush){
        p.charge=0;
        p.rush=RUSH_TIME;
        p.ink=100;
        p.reload=0;
        this.emit('rush',p.x,p.y+.42,p.z,p.team,p.id);
      }
      if(move(p, input, this.paint, dt))this.emit('spring',p.x,p.y,p.z,p.team,p.id);
      if (p.diving) {
        p.ink = Math.min(100, p.ink + 50 * dt);
        if (!p.hurt) p.hp = Math.min(100, p.hp + 37 * dt);
      } else {
        if (input.bomb && !p.cooldown) this.fire(p, true);
        if (input.shoot && p.ink >= GUNS[p.gun].cost && !p.reload) this.fire(p, false);
        if (!input.shoot || p.ink < GUNS[p.gun].cost) p.ink = Math.min(100, p.ink + dt * (onOwnPaint(p, this.paint) ? 13 : 6));
        if (!p.hurt) p.hp = Math.min(100, p.hp + dt * 12);
      }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const b = this.shots[i];
      const steps=b.gun===2&&!b.bomb?2:1;
      let flying=true;
      for(let i=0;i<steps&&flying;i++)flying=this.stepShot(b,dt/steps);
      if (!flying) {
        this.burst(b);
        this.shots.splice(i, 1);
      }
    }
  }
}
