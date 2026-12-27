import { CELL, COLS, ROWS, WIDTH, LENGTH, clamp, covers, hash, inside, cellIndex, stage } from './court.js';

const layouts = new Map();
function layout() {
  if(layouts.has(stage))return layouts.get(stage);
  const blocked = new Uint8Array(COLS * ROWS);
  let floorArea = 0;
  for (let i = 0; i < blocked.length; i++) {
    const x = ((i % COLS + .5) * CELL) - WIDTH / 2;
    const z = ((Math.floor(i / COLS) + .5) * CELL) - LENGTH / 2;
    blocked[i] = Number(covers.some(box => inside(box, x, z)));
    if (!blocked[i]) floorArea++;
  }
  layouts.set(stage,{blocked,floorArea});
  return layouts.get(stage);
}

// The same cells drive the map, the 3D material, the swim check and the result.
export class Paint {
  constructor() {
    this.layout=layout();
    this.grid = new Uint8Array(COLS * ROWS);
    this.counts = [0, 0];
    this.version = 0;
    this.changed = new Set();
  }

  at(x, z) {
    return (this.grid[cellIndex(x, z)] || 0) - 1;
  }

  update(i, value) {
    const old = this.grid[i];
    if (this.layout.blocked[i] || value === old) return false;
    if (old) this.counts[old - 1]--;
    if (value) this.counts[value - 1]++;
    this.grid[i] = value;
    this.changed.add(i);
    this.version++;
    return true;
  }

  stamp(x, z, radius, team) {
    const centerX = (x + WIDTH / 2) / CELL - .5;
    const centerZ = (z + LENGTH / 2) / CELL - .5;
    const reach = radius / CELL;
    const left = Math.max(0, Math.floor(centerX - reach - 1));
    const right = Math.min(COLS - 1, Math.ceil(centerX + reach + 1));
    const top = Math.max(0, Math.floor(centerZ - reach - 1));
    const bottom = Math.min(ROWS - 1, Math.ceil(centerZ + reach + 1));
    let gained = 0;
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const i = row * COLS + col;
        const r = Math.max(.65, reach + (hash(i, team) - .5) * Math.min(1.5, reach * .5));
        if ((col - centerX) ** 2 + (row - centerZ) ** 2 < r * r && this.update(i, team + 1)) gained++;
      }
    }
    return gained;
  }

  percent(team) {
    return clamp(this.counts[team] / this.layout.floorArea * 100, 0, 100);
  }

  // The last painted tile can decide a round. Never round a win into a tie.
  resultLabels() {
    const score=[this.percent(0),this.percent(1)];
    let digits=1;
    while(digits<3 && this.counts[0]!==this.counts[1] &&
          score[0].toFixed(digits)===score[1].toFixed(digits))digits++;
    return score.map(value=>value.toFixed(digits));
  }

  // Four two-bit cells fit into one byte. Full maps allow recovery from missed frames.
  pack() {
    if(this.packedVersion===this.version)return this.packed;
    const bytes = new Uint8Array(this.grid.length / 4);
    for (let i = 0; i < this.grid.length; i += 4) {
      bytes[i / 4] = this.grid[i] | this.grid[i + 1] << 2 | this.grid[i + 2] << 4 | this.grid[i + 3] << 6;
    }
    // Large swathes of one colour usually outweigh the irregular shoreline.
    // Use short runs only if they reduce total bandwidth for this particular frame.
    const runs=[];
    for(let i=0;i<bytes.length;) {
      let end=i+1;
      while(end<bytes.length&&end-i<255&&bytes[end]===bytes[i])end++;
      runs.push(end-i,bytes[i]);
      i=end;
    }
    this.packedVersion=this.version;
    this.packed=runs.length+3<bytes.length?'~'+btoa(String.fromCharCode(...runs)):btoa(String.fromCharCode(...bytes));
    return this.packed;
  }

  unpack(encoded) {
    if (typeof encoded !== 'string' || !encoded.length || encoded.length > this.grid.length / 3) return false;
    let bytes;
    try {
      if(encoded.startsWith('~')) {
        const runs=atob(encoded.slice(1));
        if(runs.length%2)return false;
        bytes='';
        for(let i=0;i<runs.length;i+=2) {
          const length=runs.charCodeAt(i);
          if(!length||bytes.length+length>this.grid.length/4)return false;
          bytes+=runs[i+1].repeat(length);
        }
      } else bytes=atob(encoded);
    } catch { return false; }
    if (bytes.length !== this.grid.length / 4) return false;
    for (let i = 0; i < bytes.length; i++) {
      const b=bytes.charCodeAt(i);
      if(b & (b>>1) & 0x55)return false;
    }
    for (let i = 0; i < bytes.length; i++) {
      const byte = bytes.charCodeAt(i);
      for (let j = 0; j < 4; j++) {
        const value = (byte >> (j * 2)) & 3;
        if (value <= 2) this.update(i * 4 + j, value);
      }
    }
    return true;
  }
}
