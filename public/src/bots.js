import { WIDTH, LENGTH, RADIUS, clamp, angleDiff, covers, inside, occluded, stage } from './court.js';

// A metre-wide navigation grid lets the little helpers find the ramps and move around cover.
const walk = new Uint8Array(WIDTH * LENGTH);
const point = i => ({ x: i % WIDTH + .5 - WIDTH / 2, z: Math.floor(i / WIDTH) + .5 - LENGTH / 2 });
const tile = (x, z) => clamp(Math.floor(z + LENGTH / 2), 0, LENGTH - 1) * WIDTH +
  clamp(Math.floor(x + WIDTH / 2), 0, WIDTH - 1);
let currentStage=-1;
function buildGrid() {
  currentStage=stage;
  for (let i = 0; i < walk.length; i++) {
    const { x, z } = point(i);
    walk[i] = Number(!covers.some(b => inside(b, x, z, RADIUS + .07)));
  }
}

function waypoint(from, target) {
  const start = tile(from.x, from.z);
  const goal = tile(target.x, target.z);
  const queue = [start];
  const parent = new Int16Array(walk.length).fill(-1);
  parent[start] = start;
  let best = start, bestDistance = Infinity;
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const i = queue[cursor];
    const p = point(i);
    const dist = (p.x - target.x) ** 2 + (p.z - target.z) ** 2;
    if (dist < bestDistance) { best = i; bestDistance = dist; }
    if (i === goal) break;
    for (const j of [i - WIDTH, i + WIDTH, i - 1, i + 1]) {
      if (!walk[j] || parent[j] !== -1 || Math.abs(i % WIDTH - j % WIDTH) > 1) continue;
      parent[j] = i;
      queue.push(j);
    }
  }
  while (parent[best] !== start && parent[best] !== best) best = parent[best];
  return point(best);
}

function destination(match, actor) {
  const team = actor.team;
  let chosen, best = -Infinity;
  for (let i = 0; i < 24; i++) {
    const index = Math.floor(Math.random() * walk.length);
    if (!walk[index]) continue;
    const p = point(index);
    const range = Math.hypot(actor.x - p.x, actor.z - p.z);
    if (range < 3) continue;
    const owner = match.paint.at(p.x, p.z);
    const enemyBase = p.z * (team === 0 ? -1 : 1) > 15.5;
    const score = (owner === team ? -5 : owner < 0 ? 2 : 4) + Math.random() * 3 - range * .18 - (enemyBase ? 5 : 0);
    if (score > best) { chosen = p; best = score; }
  }
  return chosen || { x: 0, z: 0 };
}

export function botInput(match, actor, dt) {
  if(currentStage!==stage)buildGrid();
  const level=match.options?.difficulty??1;
  const mind = actor.mind;
  mind.routeTime -= dt;
  mind.thinkTime -= dt;
  mind.goalTime -= dt;
  if (mind.goalTime <= 0 || Math.hypot(mind.goal.x - actor.x, mind.goal.z - actor.z) < 1.1) {
    mind.goal = destination(match, actor);
    mind.goalTime = 4 + Math.random() * 2.6;
    mind.routeTime = 0;
  }
  if (mind.thinkTime <= 0) {
    mind.thinkTime = [.45,.21,.105][level] + Math.random() * .19;
    mind.enemy = null;
    let nearest = actor.gun===1?6.5:[7.4,9.8,11.7][level];
    for (const other of match.players) {
      if (actor.team === other.team || other.dead > 0 || other.shield > 0) continue;
      const dist = Math.hypot(other.x - actor.x, other.z - actor.z);
      if (dist > nearest || (other.diving && dist > 3.3)) continue;
      if (occluded(actor.x, actor.y + .91, actor.z, other.x, other.y + .75, other.z)) continue;
      mind.enemy = other;
      nearest = dist;
    }
  }
  if (mind.routeTime <= 0) {
    mind.routeTime = .15;
    mind.next = waypoint(actor, mind.goal);
  }
  const enemy = mind.enemy;
  const dx = mind.next.x - actor.x, dz = mind.next.z - actor.z;
  const distance = Math.hypot(dx, dz) || 1;
  const sweep = Math.sin(match.time * 2.2 + actor.id * 3);
  const desired = enemy
    ? Math.atan2(enemy.x - actor.x, actor.z - enemy.z) + sweep * [.198,.112,.064][level]
    : Math.atan2(dx, -dz) + sweep * .49;
  const turn=dt*[3.1,4.3,6.8][level];
  const yaw = actor.yaw + clamp(angleDiff(actor.yaw, desired), -turn, turn);
  if (actor.ink < 12) mind.refilling = true;
  if (actor.ink > 68) mind.refilling = false;
  const own = match.paint.at(actor.x, actor.z) === actor.team;
  const dive = mind.refilling && own;
  const pace=[.61,.76,.89][level];
  const aim = enemy ? Math.atan2(enemy.y - actor.y - .03, Math.hypot(enemy.x - actor.x, enemy.z - actor.z)) : -.21;
  const aligned = Math.abs(angleDiff(yaw, desired)) < .55;
  return {
    x: dx / distance * pace, z: dz / distance * pace,
    yaw, pitch: aim, dive,
    shoot: !mind.refilling && aligned && Math.sin(match.time * 2.8 + actor.id) > [-.33,-.69,-.94][level],
    bomb: Boolean(enemy && aligned && actor.cooldown <= 0 && Math.random() < [.003,.007,.017][level]),
    rush: actor.charge>=100&&Boolean(enemy||actor.ink<34),
    jump: Boolean(level===2&&enemy&&actor.grounded&&!dive&&Math.random()<.009)
  };
}
