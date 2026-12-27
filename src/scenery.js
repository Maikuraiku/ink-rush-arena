import * as T from '../vendor/three.module.js';
import { hash } from './court.js';
import { regatta, grandstands, fireworks } from './festival.js';
import { skyDome, waterPlane, shoreReflection } from './horizon.js';

const TAU = Math.PI * 2;
const colors = ['#ff737f', '#46d5cf', '#ffc55b', '#a698ed', '#ed8eca', '#80dcc5'];
const ivory = '#fff6d9';
const navy = '#285471';
const coral = '#ff637a';
const mint = '#25c8c0';

// Bake stage decorations into a single draw call per material, independent of object count.
const primitives = new Map();
function shape(type) {
  if (primitives.has(type)) return primitives.get(type);
  const create = {
    box: () => new T.BoxGeometry(),
    nut: () => new T.SphereGeometry(.5, 9, 6),
    bead: () => new T.SphereGeometry(.5, 6, 4),
    rod: () => new T.CylinderGeometry(.5,.5,1,8),
    pennant: () => new T.ConeGeometry(.52,1,3),
    cloud: () => new T.SphereGeometry(.5, 14, 8),
    balloon: () => new T.SphereGeometry(.5, 32, 18),
    blade,
    disc: () => new T.CylinderGeometry(.5,.5,1,96),
    round: () => new T.RoundedBoxGeometry(1, 1, 1, 1, .112),
    ball: () => new T.SphereGeometry(.5, 16, 10),
    drum: () => new T.CylinderGeometry(.5, .5, 1, 24),
    cap: () => new T.CylinderGeometry(.34, .5, 1, 20),
    cone: () => new T.ConeGeometry(.5, 1, 20),
    hoop: () => new T.TorusGeometry(.445, .055, 8, 36)
  };
  const g = create[type]();
  primitives.set(type, g);
  return g;
}

export class Toys {
  constructor() { this.pieces = []; }

  add(type, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const primitive = shape(type);
    const g = primitive.index ? primitive.toNonIndexed() : primitive.clone();
    g.clearGroups();
    g.deleteAttribute('uv');
    const rgb = new T.Color(color);
    const count = g.attributes.position.count;
    const flat = new Float32Array(count * 3);
    const shades=primitive.userData.shades;
    const white=type==='balloon'?new T.Color('#fff2c3'):null;
    const pos=g.getAttribute('position');
    if(type==='blade'){
      g.userData.sway=new Float32Array(count);
      for(let i=0;i<count;i++)g.userData.sway[i]=pos.getZ(i)**2;
    }
    let stripe=false;
    for (let i=0; i<count; i++) {
      if(type==='balloon' && i%3===0) {
        const x=pos.getX(i)+pos.getX(i+1)+pos.getX(i+2);
        const z=pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2);
        stripe=Math.sin(Math.atan2(x,z)*4.)>0;
      }
      const light=shades?.[i]??1;
      const ink=stripe?white:rgb;
      flat[i*3]=ink.r*light;
      flat[i*3+1]=ink.g*light;
      flat[i*3+2]=ink.b*light;
      if(type==='cloud') {
        const sun=T.MathUtils.smoothstep(pos.getY(i)-pos.getX(i)*.31,-.36,.20);
        flat[i*3]*=.59+.44*sun;
        flat[i*3+1]*=.86+.17*sun;
        flat[i*3+2]*=1.-.09*sun;
      }
    }
    g.setAttribute('color', new T.BufferAttribute(flat, 3));
    g.scale(w, h, d);
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')));
    g.translate(x, y, z);
    this.pieces.push(g);
  }

  beam(color, a, b, radius) {
    const p = new T.Vector3(...a), q = new T.Vector3(...b);
    const axis = q.clone().sub(p);
    const length = axis.length();
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), axis.normalize());
    this.add('rod', color, 0, 0, 0, radius * 2, length, radius * 2);
    const mid = p.add(q).multiplyScalar(.5);
    this.pieces.at(-1).applyQuaternion(rotation).translate(mid.x, mid.y, mid.z);
  }

  build(cast = true, unlit = false) {
    const g = T.mergeGeometries(this.pieces);
    if(this.pieces.some(p=>p.userData.sway)){
      const sway=new Float32Array(g.getAttribute('position').count);
      let first=0;
      for(const p of this.pieces){
        if(p.userData.sway)sway.set(p.userData.sway,first);
        first+=p.getAttribute('position').count;
      }
      g.setAttribute('sway',new T.BufferAttribute(sway,1));
    }
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    const m = unlit ? new T.MeshBasicMaterial({vertexColors:true}) :
      new T.MeshStandardMaterial({vertexColors:true,roughness:.72});
    const mesh = new T.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = cast;
    return mesh;
  }
}

function blade() {
  // Central ridge, paired leaflets and two notches on either edge.
  const pos=[], shades=[];
  const row=(u,width)=>{
    const y=.294*Math.sin(Math.PI*u)-.19*u;
    const x=.11*u*u;
    return [[x-width, y-width*.53, u], [x,y,u], [x+width,y-width*.54,u]];
  };
  const triangle=(a,b,c,v)=>{
    pos.push(...a,...b,...c,...c,...b,...a);
    shades.push(v,v,v,v*.67,v*.67,v*.67);
  };
  let prev=row(0,.01);
  for (const [u,w] of [[.22,.104],[.43,.146],[.48,.075],[.49,.142],[.65,.12],[.71,.06],[.72,.099],[.91,.057],[1,.003]]) {
    const next=row(u,w);
    for(let k=0;k<2;k++) {
      const tone=(.62+.35*u)*(k?.88:1.09);
      triangle(prev[k],next[k],prev[k+1],tone);
      triangle(next[k],next[k+1],prev[k+1],tone);
    }
    prev=next;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  g.userData.shades=shades;
  return g;
}

function palm(t, x, y, z, size, seed) {
  const bend = .19 * Math.sin(seed * 2);
  const trunk=u=>[x+size*bend*u*u,y+size*u,z+size*u*.04];
  const top=trunk(1);
  for(let i=0;i<5;i++) {
    t.beam(i%2?'#d58450':'#dc9860',trunk(i/5-.013),trunk(i/5+.2),size*(.054-i*.004));
    t.beam('#f7bf75',trunk(i/5+.164),trunk(i/5+.196),size*(.056-i*.004));
  }
  for(let j=0;j<9;j++) {
    const a=j*TAU/9+seed;
    const length=size*(.54+hash(seed,j)*.25);
    const up=j%3===1?.43:j%2===1?-.26:-.06;
    const paint=['#0abb93','#71de78','#0dc5aa','#4ddc85'][j%4];
    t.add('blade',paint,...top,length,length,length,-up,a,.13*Math.sin(j+seed));
  }
  for(let j=-1;j<=1;j++)t.add('nut','#ffad3a',top[0]+j*size*.071,
    top[1]-.066*size,top[2]+.054*size,size*.143,size*.151,size*.135);
}

// Each strand is added to the static scenery batch.
export function bunting(t, from, to, sag, count, size) {
  const a=new T.Vector3(...from), b=new T.Vector3(...to);
  const angle=Math.atan2(a.z-b.z,b.x-a.x);
  const at=u=>{
    const v=a.clone().lerp(b,u);
    v.y-=4*u*(1-u)*sag;
    return v.toArray();
  };
  for(let i=0;i<count;i++) {
    const u=(i+.5)/count;
    t.beam(ivory,at(i/count),at((i+1)/count),.017*size);
    const [x,y,z]=at(u);
    const tilt=Math.atan2((b.y-a.y)+8*sag*(u-.5),a.distanceTo(b));
    t.add('pennant',[coral,'#ffca28',mint,ivory,'#ff9a66'][i%5],
      x,y-size*.345,z,size*.87,size*.75,size*.096,Math.PI,angle,-tilt);
  }
}

function coveClouds() {
  const clouds=new Toys();
  for(let i=0;i<19;i++) {
    const a=i*TAU/19+.07, r=67+hash(42,i)*17;
    const x=Math.sin(a)*r,z=Math.cos(a)*r,y=6+hash(i,16)*14;
    for(let j=-3;j<=3;j++) {
      const size=(3.6+hash(i,j+42)*4.9)*(1.22-.17*Math.abs(j));
      clouds.add('cloud','#fcffff',x+Math.cos(a)*j*3.7,y+size*.20,z-Math.sin(a)*j*3.7,
        size*1.54,size*.94,size*.86,0,a);
    }
    clouds.add('cloud','#e5f8ff',x,y-1.15,z,25,2.05,7,0,a);
    clouds.add('cloud','#ffffff',x+12*Math.cos(a),y+.6,z-12*Math.sin(a),3.1,1.54,1.6,0,a);
  }
  const m=clouds.build(false,true);
  m.material.fog=false;
  return m;
}

function tower(t, x, z, scale = 1) {
  t.add('ball', '#78c6a1', x, -1.3, z, 12 * scale, 3.3 * scale, 10 * scale);
  t.add('drum',navy,x,-.56,z,4.9*scale,2.28,4.9*scale);
  t.add('drum',ivory,x,.50,z,4.97*scale,.23,4.97*scale);
  for (let i = 0; i < 6; i++) {
    const w = (3.0 - i * .21) * scale;
    t.add('drum', i % 2 ? coral : ivory, x, (.95 + i * 1.21) * scale, z, w, 1.25 * scale, w);
  }
  for (const [y, w, h, color] of [[7.68,3.3,.36,navy],[8.55,2.08,1.65,'#ffde80'],[9.46,2.8,.28,ivory]]) {
    t.add('drum',color,x,y*scale,z,w*scale,h*scale,w*scale);
  }
  for (let j = 0; j < 8; j++) {
    const a = j * TAU / 8;
    t.add('drum', navy, x + Math.sin(a) * 1.085 * scale, 8.54 * scale,
      z + Math.cos(a) * 1.085 * scale, .106 * scale, 1.67 * scale, .106 * scale);
  }
  for(const s of [-1,1])for(let i=0;i<3;i++) {
    const depth=(1.36-i*.21)*scale;
    const y=(2.18+i*2.42)*scale;
    t.add('drum',ivory,x,y,z+depth*s,.58*scale,.132*scale,.58*scale,Math.PI/2);
    t.add('drum',navy,x,y,z+(depth+.081*scale)*s,.386*scale,.053*scale,.386*scale,Math.PI/2);
  }
  t.add('cone', coral, x, 10.14 * scale, z, 3.35 * scale, 1.42 * scale, 3.35 * scale);
  t.add('ball', '#ffd861', x, 10.98 * scale, z, .49 * scale, .64 * scale, .49 * scale);
  palm(t,x-3.28*scale,.05,z,3.8*scale,12);
}

function wheelLights(radius) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=96;
  const c=tile.getContext('2d');
  const glow=c.createRadialGradient(48,48,0,48,48,48);
  for (const [t,a] of [[0,1],[.13,.99],[.19,.63],[.32,.28],[.54,.097],[1,0]]) {
    glow.addColorStop(t,'rgba(255,255,255,'+a+')');
  }
  c.fillStyle=glow;c.fillRect(0,0,96,96);
  const pieces=[];
  const make=(x,y,z,size,color)=>{
    const quad=new T.PlaneGeometry(size,size);
    quad.translate(x,y,z);
    const rgb=new T.Color(color);
    const colors=new Float32Array(12);
    for(let k=0;k<4;k++)rgb.toArray(colors,k*3);
    quad.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(quad);
  };
  for(let i=0;i<60;i++){
    const a=i*TAU/60;
    make(Math.sin(a)*radius,Math.cos(a)*radius,.51,radius*.214,
      ['#ffe26e','#83fff6','#ff85ca'][Math.floor(i/5)%3]);
  }
  make(0,0,1.34,radius*.97,'#ffb630');
  const mesh=new T.Mesh(T.mergeGeometries(pieces),new T.MeshBasicMaterial({
    vertexColors:true,map:new T.CanvasTexture(tile),transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,fog:false
  }));
  for(const piece of pieces)piece.dispose();
  return mesh;
}

function wheel(radius) {
  const base = new Toys();
  for (const dir of [-1,1]) base.beam(ivory, [dir*radius*.54, -radius*1.18, .34], [0,0,.34], .25);
  base.add('round', '#ff9094', 0,-radius*1.25,0,radius*1.65,.9,4);
  base.add('round',ivory,0,-radius*1.16,0,radius*1.70,.225,4.05);
  for(const side of [-1,1]) {
    const x=side*radius*.707;
    base.add('drum','#149dbb',x,-radius*.94,1.42,.137,radius*.524,.137);
    base.add('nut','#ffbf47',x,-radius*.67,1.42,.294,.294,.294);
    bunting(base,[x,-radius*.69,1.42],[side*radius*1.94,-radius*.298,1.42],
      radius*.217,12,radius*.103);
    base.add('rod',navy,side*radius*1.94,-radius*.86,1.42,.10,radius*1.2,.10);
  }
  const group = new T.Group();
  group.add(base.build(false));
  const rim = new Toys();
  rim.add('hoop', '#fff4dc', 0,0,0,radius*2.21,radius*2.21,2.1);
  rim.add('hoop', '#f7a3aa', 0,0,-.18,radius*1.91,radius*1.91,1.5);
  for (let i=0;i<12;i++) {
    const a=i*TAU/12;
    rim.beam('#ecf7f8', [0,0,0], [Math.sin(a)*radius, Math.cos(a)*radius,0], .068);
  }
  rim.add('drum', '#fd9447', 0,0,.46,radius*.45,1,radius*.45,Math.PI/2);
  rim.add('drum', ivory, 0,0,1,radius*.385,.21,radius*.385,Math.PI/2);
  rim.add('drum', '#ffbd36', 0,0,1.11,radius*.326,.14,radius*.326,Math.PI/2);
  for(let j=0;j<8;j++) {
    const a=j*TAU/8;
    rim.beam(ivory,[0,0,1.18],[Math.sin(a)*radius*.165,Math.cos(a)*radius*.165,1.18],radius*.008);
  }
  rim.add('nut',ivory,0,0,1.21,radius*.075,radius*.075,.155);
  const rotator=rim.build(false);
  const garland=new Toys();
  for(let i=0;i<60;i++) {
    const a=i*TAU/60;
    garland.add('bead',['#ffda75','#7effee','#ff96de'][Math.floor(i/5)%3],
      Math.sin(a)*radius,Math.cos(a)*radius,.31,.175,.175,.175);
  }
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    garland.beam(i%2?'#ff8bb5':'#6dedff',[0,0,.16],[.78*radius*Math.sin(a),.78*radius*Math.cos(a),.16],.035);
  }
  const lamps=garland.build(false,true);
  lamps.add(wheelLights(radius));
  lamps.material.fog=false;
  lamps.visible=false;
  rotator.add(lamps);
  group.add(rotator);
  const cabins=[];
  for (let i=0;i<12;i++) {
    const pod = new Toys();
    pod.add('round', colors[i%colors.length], 0,-.44,0,1.35,1.23,1.14);
    pod.add('round', '#326788', 0,-.31,0,1.37,.56,1.16);
    pod.add('round', ivory, 0,.037,0,1.46,.16,1.23);
    pod.add('round', colors[i%6], 0,.15,0,1.29,.128,1.08);
    for(const side of [-1,1]) {
      pod.add('box',ivory,side*.236,-.31,.59,.062,.528,.04);
      pod.add('round','#80ddeb',side*.406,-.25,.59,.204,.276,.038,0,0,-.12);
    }
    pod.add('nut',ivory,0,-.82,.571,.187,.187,.057);
    const mesh=pod.build(false);
    cabins.push(mesh); group.add(mesh);
  }
  return {group, lamps, update(t) {
    rotator.rotation.z = t*.075;
    cabins.forEach((pod, i)=>{
      const a = i*TAU/12 - rotator.rotation.z;
      pod.position.set(Math.sin(a)*radius, Math.cos(a)*radius, .14);
    });
  }};
}

function balloon(c) {
  const t = new Toys();
  t.add('balloon', c,0,0,0,3.4,3.97,3.4);
  t.add('drum',c,0,-.17,0,3.438,.378,3.44);
  t.add('drum',ivory,0,.014,0,3.455,.074,3.455);
  t.add('cap',c,0,-1.54,0,1.32,1.17,1.32,Math.PI);
  t.add('drum',ivory,0,-2.1,0,.965,.14,.965);
  for(const s of [-1,1])for(const face of [-1,1]){
    t.beam('#93475a',[.39*s,-1.91,.33*face],[.37*s,-2.94,.33*face],.034);
  }
  t.add('round','#e8873e',0,-2.97,0,1.06,.66,.85);
  t.add('round','#ffcf70',0,-2.71,0,1.17,.192,.96);
  t.add('nut',ivory,0,-3,.426,.28,.26,.082);
  return t.build(false);
}

export function addCoast(scene, lobby) {
  scene.userData.lobby=lobby;
  const sky=skyDome(lobby), water=waterPlane(lobby);
  scene.add(sky, water);
  scene.fog = new T.Fog('#96dcf6', lobby ? 13 : 28, lobby ? 80 : 115);
  const backdrop=new Toys();
  const features=new Toys();
  const windows=new Toys();
  const distance=lobby?38:59;
  for (let i=0;i<34;i++) {
    const a=i*TAU/34, r=distance + hash(i,8)*24;
    const x=Math.sin(a)*r,z=Math.cos(a)*r,scale=5+hash(i,3)*13;
    backdrop.add('ball',i%2?'#83d4ba':'#70c3c2',x,-2.1,z,scale*1.7,scale*.66,scale);
    backdrop.add('ball','#ffe3aa',x,-2.5,z,scale*1.92,scale*.37,scale*1.18);
    if (i%3!==2) {
      // Buildings sit on a continuous quay down to the waterline.
      backdrop.add('box','#6391a8',x-.4,-1.25,z,11.22,2.24,4.72);
      backdrop.add('box',ivory,x-.4,-.21,z,11.5,.36,4.97);
      backdrop.add('box','#ffb063',x-.4,-.51,z,11.36,.22,4.76);
      for(let j=0;j<4;j++) {
        const h=2+hash(i,j)*5.35,xx=x-4+j*2.4;
        features.add('round',colors[(i+j)%6],xx,h*.5-.3,z,2.7,h,2.8);
        features.add('round',ivory,xx,h-.31,z,2.85,.42,3.05);
        if(j%2)features.add('box',ivory,xx-.45,h+.039,z,.76,.43,1.04);
        const face=Math.sign(-z)||1;
        for(let row=0;row<4&&h-row*1.16>1.6;row++)for(const side of [-1,1]) {
          const lit=hash(i+24,j*12+row*2+side)>.29;
          windows.add('box',lit?'#fff0b9':'#5288a9',xx+side*.553,h-1.18-row*1.16,z+face*1.408,.67,.57,.027);
        }
      }
    }
  }
  const skyShow=fireworks(lobby);
  scene.add(skyShow);
  const cloudBank=coveClouds();
  scene.add(cloudBank,windows.build(false,true));
  let grandstand;
  if(lobby) {
    tower(features, 9.9,-16, .85);
    features.add('ball','#ffe7af',6.9,-1.53,-8.6,4.55,.83,3.85);
    features.add('ball','#ffe5ae',-12,-1.53,-9,5.22,.84,3.65);
    palm(features, 6.9,-1.7,-8.6, 4.8, 42);
    palm(features, -12,-1.8,-9, 5.1, 5);
  } else {
    tower(features, 18.5,-32,1.16);
    tower(features,-27,25,.97);
    grandstand=grandstands(features,new Toys());
    scene.add(grandstand.mesh);
    for (let i=0;i<14;i++) {
      const x=(i%2?1:-1)*(23.4+hash(i,1)*4);
      const z=-20+Math.floor(i/2)*6.5;
      features.add('ball','#ffe2a0',x,-1.49,z,5.55,1.25,6);
      palm(features,x,-1.15,z,3.8+hash(i,12)*2.8,i);
    }
  }
  const regattaBatch=new Toys();
  regatta(regattaBatch,lobby);
  const boats=regattaBatch.build(false);
  const town=features.build(false);
  const seconds={value:0};
  town.material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=seconds;
    shader.vertexShader='attribute float sway; uniform float breeze;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wind=breeze*1.64+position.z*.75+position.x*.44;
      transformed.xy+=sway*vec2(.112*sin(wind),.109*cos(1.165*wind));
    `);
  };
  scene.add(backdrop.build(false),town,boats);
  const ferris = wheel(lobby?4.21:7.3);
  ferris.group.position.set(lobby?-6.08:-11.7,lobby?3.95:7.39,lobby?-28:-33);
  ferris.group.rotation.y=.23;
  scene.add(ferris.group);
  const floats = [[lobby?-8.77:-3.5,lobby?4.87:5.08,-17,'#ff566e'],[lobby?5.05:6.1,lobby?4.5:7.8,-23,'#ffb336'],[-29,7.9,13,'#fb8696'],[13,10.5,31,'#ffc859']]
    .map(([x,y,z,c],i) => {
      const object=balloon(c);
      object.position.set(x,y,lobby?z:z*1.9);
      object.scale.setScalar(lobby?.457:.97);
      scene.add(object);
      return {object,x,y,i};
    });
  let mirror;
  if(lobby) {
    scene.traverse(node=>{ if (node!==water) node.layers.enable(1); });
    mirror=shoreReflection(scene,water);
  }
  const run=(time,renderer,camera,lite=false)=>{
    sky.material.uniforms.clock.value=water.material.uniforms.clock.value=time;
    ferris.update(time);
    grandstand?.tick(time);
    seconds.value=time;
    boats.position.y=.047*Math.sin(time*1.42);
    boats.rotation.y=.0064*Math.sin(time*.244);
    skyShow.material.uniforms.time.value=time;
    for (const {object,x,y,i} of floats) {
      object.position.x=x+Math.sin(time*.22+i)*.58;
      object.rotation.y=.22*Math.sin(time*.46+i);
      object.position.y=y+Math.sin(time*.48+i)*.36;
    }
    cloudBank.rotation.y=Math.sin(time*.027)*.14;
    if(mirror && renderer) mirror(time,renderer,camera,lite);
  };
  run.refresh=()=>mirror?.refresh();
  run.setTime=mode=>{
    run.refresh();
    scene.userData.timeOfDay=mode;
    const on=mode===1,night=mode===2;
    sky.material.uniforms.dusk.value=water.material.uniforms.dusk.value=+on;
    sky.material.uniforms.night.value=water.material.uniforms.night.value=+night;
    scene.fog.color.set(night?'#654e9d':on?'#f8a99b':'#96dcf6');
    cloudBank.material.color.set(on?'#ffac98':'#ffffff');
    cloudBank.visible=!night;
    cloudBank.scale.y=lobby?.65:.94;
    ferris.lamps.visible=night;
    skyShow.visible=night && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  };
  return run;
}

export function lighting(scene, lobby) {
  const sun = new T.DirectionalLight(0xfff1d1, 2.16);
  sun.position.set(lobby?-4:-14, lobby?7:29, lobby?4:9);
  sun.castShadow = true;
  const span=lobby?3.3:26;
  Object.assign(sun.shadow.camera, {left:-span,right:span,top:span,bottom:-span,near:.1,far:lobby?24:75});
  const detail=lobby||matchMedia('(pointer:coarse)').matches?1024:1536;
  sun.shadow.mapSize.set(detail,detail);
  sun.shadow.bias = -.0003;
  sun.shadow.normalBias = lobby?.006:.020;
  const fill=new T.HemisphereLight(0xe5f8ff, 0xffdfd2, 1.8);
  const rim=new T.DirectionalLight(0xbdeeff,1.1);
  rim.position.set(2,3,-6);
  scene.add(fill,sun,sun.target,rim);
  for(const source of [fill,sun,rim])source.layers.enable(1);
  sun.setTime=mode=>{
    const on=mode===1;
    if(mode===2) {
      sun.color.set('#bddbff');
      sun.intensity=lobby?2.03:1.51;
      sun.position.set(lobby?-4:-17,lobby?6:25,lobby?3:15);
      fill.color.set('#b5beff');
      fill.groundColor.set('#eba1ec');
      fill.intensity=lobby?1.71:1.45;
      rim.color.set('#ff90de');
      rim.intensity=1.85;
      return;
    }
    sun.color.set(on?'#ffc381':'#fff0ce');
    sun.intensity=on?2.36:2.19;
    sun.position.set(lobby?-5:-17, lobby?6:on?20:27, lobby?4:on?-16:10);
    fill.color.set(on?'#fbe3ff':'#d5f6ff');
    fill.groundColor.set(on?'#dfb3fb':'#e6d6ea');
    fill.intensity=on?1.55:1.5;
    rim.color.set(on?'#ffa77f':'#b5eaff');
    rim.intensity=on?(lobby?2.34:1.20):1.16;
  };
  return sun;
}
