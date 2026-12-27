// World coordinates are metres. The two starts face each other along the z axis.
export const WIDTH = 30;
export const LENGTH = 42;
export const CELL = 0.25;
export const COLS = WIDTH / CELL;
export const ROWS = LENGTH / CELL;
export const RADIUS = 0.43;
export const ROUND_TIME = 90;
export const PALETTE = ['#12d6c4', '#ff5277'];
export const NAMES = ['ミント', 'ピーチ'];
export const COURTS = ['ソーダピア','夕凪マリーナ','星降るラグーン'];
export let stage = 0;
export const springs=[];
export const SPRING_RADIUS=1.02;
export const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
export const lerp = (a, b, weight) => a + (b - a) * weight;
export function angleDiff(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export function elevation(x, z) {
  // The middle is a low, four-sided ramp. The outer banks make two raised flank routes.
  const ax = Math.abs(x), az = Math.abs(z);
  if(stage===2) {
    // Two east–west ridges leave a protected channel in the middle.
    return clamp(Math.min((4.2-Math.abs(az-6.4))/2.35,(10.5-ax)/3.5),0,1)*1.82;
  }
  if(stage===1) {
    const piers=clamp(Math.min((4.55-Math.abs(ax-6.4))/2.95,(11.5-az)/4.5),0,1);
    return piers*1.72;
  }
  const plaza = clamp(Math.min((6.5 - ax) / 2.5, (7 - az) / 3), 0, 1) * 1.35;
  const terrace = clamp(Math.min((ax - 8) / 3, (11 - az) / 4), 0, 1) * 1.1;
  return Math.max(plaza, terrace);
}

export const covers = [];
function pair(x, z, w, d, h, kind) {
  for (const sign of [1, -1]) {
    covers.push({ x: x * sign, z: z * sign, w, d, h, y: elevation(x, z), kind });
  }
}

// One arena is active per page. Select it before constructing a match or its renderer.
export function setStage(value) {
  stage=value===1||value===2?value:0;
  covers.length=0;
  springs.length=0;
  if(stage===2) {
    pair(-4.62,14.65,3.15,1.6,1.82,'cooler');
    pair(5.75,13.25,2.05,2.1,1.74,'stall');
    pair(-10.85,11.85,3.35,1.12,.82,'rail');
    pair(4.25,6.75,2.65,1.4,1.3,'cooler');
    pair(-4.9,5.9,1.36,2.37,.82,'rail');
    pair(-12.2,5.45,2.06,2.4,1.8,'cooler');
    pair(-8.4,.84,2.1,1.75,1.6,'stall');
    pair(2.7,.85,1.5,1.32,1.3,'cooler');
    pair(12.5,.88,1.29,2.6,.81,'rail');
    for(const sign of [-1,1]) {
      springs.push({x:-1.54*sign,z:12.45*sign},{x:-5.35*sign,z:.12*sign});
    }
  }else if(stage===1) {
    pair(4.0,14.45,2.8,1.55,1.7,'cooler');
    pair(-6.0,15.1,3.3,1.2,.8,'rail');
    pair(-1.0,11.75,1.45,2.3,1.1,'cooler');
    pair(10.6,13.4,2.55,2.05,1.85,'stall');
    pair(-12.55,6.2,2.15,2.4,1.78,'cooler');
    pair(-6.4,4.6,2.52,1.52,1.56,'stall');
    pair(6.4,1.4,2.5,1.1,.75,'rail');
    pair(12.75,1.65,1.25,3.75,.80,'rail');
    pair(.65,3.85,1.78,1.62,1.35,'cooler');
  } else {
    pair(-4.6,14.35,3.2,2.15,1.8,'cooler');
    pair(5.8,15.1,3.1,1.3,.82,'rail');
    pair(1.4,10.9,3.05,1.6,1.55,'stall');
    pair(-10.3,13.1,2.6,2.2,1.85,'cooler');
    pair(7.4,7.7,1.25,3.0,1.54,'cooler');
    pair(-3.4,8.2,2.6,1.1,.79,'rail');
    pair(-12.1,3.1,2.1,2.1,1.85,'stall');
    pair(2.45,1.9,2.3,1.16,1.14,'cooler');
    pair(-7.35,1.6,1.2,2.4,.82,'rail');
  }
}
setStage(0);

export function inside(box, x, z, margin = 0) {
  return Math.abs(x - box.x) < box.w / 2 + margin && Math.abs(z - box.z) < box.d / 2 + margin;
}

export function surface(x, z, upTo = Infinity) {
  let floor = elevation(x, z);
  for (const box of covers) {
    const top = box.y + box.h;
    if (top <= upTo && inside(box, x, z)) floor = Math.max(floor, top);
  }
  return floor;
}

export function cellIndex(x, z) {
  const col = Math.floor((x + WIDTH / 2) / CELL);
  const row = Math.floor((z + LENGTH / 2) / CELL);
  return col >= 0 && row >= 0 && col < COLS && row < ROWS ? row * COLS + col : -1;
}

export function spawnFor(id) {
  const side = id < 2 ? 1 : -1;
  return { x: (id % 2 ? 1.54 : -1.54) * side, z: 17.75 * side, yaw: side === 1 ? 0 : Math.PI };
}

export function resolveMovement(actor, dx, dz) {
  // Slide along vertical cover. A well-timed jump clears the lower striped barriers.
  let x = clamp(actor.x + dx, -WIDTH / 2 + RADIUS, WIDTH / 2 - RADIUS);
  let z = clamp(actor.z + dz, -LENGTH / 2 + RADIUS, LENGTH / 2 - RADIUS);
  for (const box of covers) {
    if (actor.y >= box.y + box.h - .048) continue;
    const gapX = box.w / 2 + RADIUS - Math.abs(x - box.x);
    const gapZ = box.d / 2 + RADIUS - Math.abs(z - box.z);
    if (gapX <= 0 || gapZ <= 0) continue;
    if (gapX < gapZ) x += Math.sign(x - box.x || 1) * gapX;
    else z += Math.sign(z - box.z || 1) * gapZ;
  }
  actor.x = x;
  actor.z = z;
}

export function occluded(x, y, z, targetX, targetY, targetZ) {
  const distance = Math.hypot(targetX - x, targetZ - z);
  const steps = Math.ceil(distance / .36);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (surface(lerp(x, targetX, t), lerp(z, targetZ, t)) > lerp(y, targetY, t)) return true;
  }
  return false;
}

export function hash(a, b = 0) {
  let v = Math.imul(a + 37, 741103597) ^ Math.imul(b + 3, 1597334677);
  v = Math.imul(v ^ (v >>> 16), 2246822507);
  return ((v ^ (v >>> 13)) >>> 0) / 4294967296;
}
