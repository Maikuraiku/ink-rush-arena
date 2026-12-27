import * as T from '../vendor/three.module.js';
import { hash } from './court.js';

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
    for (let i = 0; i < count; i++) rgb.toArray(flat, i * 3);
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
    this.add('drum', color, 0, 0, 0, radius * 2, length, radius * 2);
    const mid = p.add(q).multiplyScalar(.5);
    this.pieces.at(-1).applyQuaternion(rotation).translate(mid.x, mid.y, mid.z);
  }

  build(cast = true, unlit = false) {
    const g = T.mergeGeometries(this.pieces);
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

function skyDome() {
  return new T.Mesh(new T.SphereGeometry(170, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog:false,
    uniforms:{dusk:{value:0},night:{value:0},clock:{value:0}},
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform float dusk;
      uniform float night;
      uniform float clock;
      float randomAt(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main() {
        vec3 d=normalize(direction);
        float t=pow(clamp((d.y+.035)*2.06,0.,1.),.76);
        vec3 c=mix(vec3(.70,.94,.98),vec3(.019,.43,1.),t);
        c+=vec3(.21,.17,.09)*pow(max(0.,dot(d,normalize(vec3(-.6,.4,-.7)))),7.);
        vec3 evening=mix(vec3(1.,.58,.32),vec3(.80,.17,.36),smoothstep(-.04,.19,d.y));
        evening=mix(evening,vec3(.10,.08,.42),smoothstep(.07,.39,d.y));
        float sun=distance(d,normalize(vec3(.29,.119,-1.)));
        evening+=vec3(.79,.46,.20)*exp(-6.*sun);
        evening=mix(evening,vec3(1.,1.,.8),1.-smoothstep(.048,.051,sun));
        c=mix(c,evening,dusk);
        if(night>.5) {
          vec2 dome=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)));
          float haze=sin(5.*dome.x+sin(1.7*dome.x)+d.y*3.)*.025;
          c=mix(vec3(.19,.102,.46),vec3(.017,.028,.196),smoothstep(-.04,.21,d.y+haze));
          c=mix(c,vec3(.003,.008,.041),smoothstep(.14,.65,d.y));
          float moon=length(d-normalize(vec3(.39,.138,-1.)));
          c+=vec3(.18,.33,.46)*exp(-moon*13.);
          c=mix(c,vec3(1.,.949,.71),1.-smoothstep(.037,.04,moon));
          vec2 stars=dome*24.;
          vec2 cell=floor(stars);
          float h=randomAt(cell);
          vec2 offset=fract(stars)-.18-.64*vec2(randomAt(cell+2.7),randomAt(cell+9.9));
          float sz=.016+h*h*.03;
          float glint=1.-smoothstep(.0,sz+.012,length(offset));
          if(h>.94)glint+=.73*(1.-smoothstep(.0,.12,abs(offset.x)+abs(offset.y)+42.*abs(offset.x*offset.y)));
          c+=vec3(.75,.91,1.)*glint*(.62+.38*sin(clock*2.+h*42.))*step(.54,h);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
}

function waterPlane() {
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 },dusk:{value:0},night:{value:0} },
    vertexShader: `
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float clock;
      uniform float dusk;
      uniform float night;
      void main(){
        vec2 p=world.xz;
        float t=clock*.72;
        p+=.17*vec2(sin(p.y*1.1+sin(p.x*.63)+t),sin(p.x*.76-p.y*1.34-t*.75));
        float ripple=sin(p.x*1.7+t+sin(p.y*3.))+sin(p.y*4.3-t)+sin(p.x*.6+p.y*8.2+t);
        float depth=smoothstep(12.,110.,length(p-cameraPosition.xz));
        vec3 base=mix(vec3(.021,.70,.70),vec3(.018,.45,.77),depth*1.4);
        base=mix(base,vec3(.9,1.,.99),.62*smoothstep(2.37,2.54,ripple));
        base+=vec3(.07,.06,.04)*smoothstep(.9,1.5,ripple);
        vec2 dir=normalize(p-cameraPosition.xz);
        vec3 eve=mix(vec3(.08,.39,.59),vec3(.36,.17,.63),.45+depth*.53);
        float glitter=smoothstep(.35,1.7,ripple)*smoothstep(.87,1.,dot(dir,normalize(vec2(.29,-1.))));
        eve+=vec3(.85,.41,.14)*glitter+vec3(.31,.18,.19)*smoothstep(2.12,2.41,ripple);
        vec3 horizon=mix(vec3(.71,.92,.98),vec3(1.,.55,.34),dusk);
        vec3 water=mix(base,eve,dusk);
        if(night>.5) {
          float city=pow(.5+.5*sin(27.*dir.x+ripple*.56+cos(5.*dir.y)),6.);
          water=mix(vec3(.009,.032,.19),vec3(.066,.21,.40),.52+.15*ripple);
          water+=vec3(.4,.2,.39)*city*smoothstep(.61,1.94,ripple);
          water+=vec3(.28,.71,.75)*smoothstep(2.27,2.64,ripple);
          horizon=vec3(.15,.095,.34);
        }
        gl_FragColor=vec4(mix(water,horizon,smoothstep(55.,126.,length(world-cameraPosition))),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(320, 320), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -1.6;
  return mesh;
}

function palm(t, x, y, z, size, seed) {
  const lean = .21 * Math.sin(seed * 2);
  const top = [x + lean * size, y + size, z];
  t.beam('#bf8a61', [x, y, z], top, size * .047);
  for (let j = 0; j < 8; j++) {
    const a = j * TAU / 8 + seed;
    const length = size * (.63 + hash(seed, j) * .23);
    const up = j % 2 ? .26 : -.28;
    t.add('ball', j % 2 ? '#42cfa0' : '#18b2a1', top[0] + Math.sin(a) * length * .38,
      top[1] + up * size * .25, z + Math.cos(a) * length * .38, size * .23, size * .097, length, -up, a);
  }
  for (let j = -1; j <= 1; j++) t.add('ball', '#fab354', top[0]+j*size*.067, top[1]-.1*size, z+.06*size, size*.135, size*.148, size*.13);
}

function tower(t, x, z, scale = 1) {
  t.add('ball', '#78c6a1', x, -1.3, z, 12 * scale, 3.3 * scale, 10 * scale);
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
  t.add('cone', coral, x, 10.14 * scale, z, 3.35 * scale, 1.42 * scale, 3.35 * scale);
  t.add('ball', '#ffd861', x, 10.98 * scale, z, .49 * scale, .64 * scale, .49 * scale);
  palm(t,x-3.28*scale,.05,z,3.8*scale,12);
}

function wheel(radius) {
  const base = new Toys();
  for (const dir of [-1,1]) base.beam(ivory, [dir*radius*.54, -radius*1.18, .34], [0,0,.34], .25);
  base.add('drum', '#ff9094', 0,-radius*1.25,0,radius*1.65,.9,4);
  const group = new T.Group();
  group.add(base.build(false));
  const rim = new Toys();
  rim.add('hoop', '#fff4dc', 0,0,0,radius*2.21,radius*2.21,2.1);
  rim.add('hoop', '#f7a3aa', 0,0,-.18,radius*1.91,radius*1.91,1.5);
  for (let i=0;i<12;i++) {
    const a=i*TAU/12;
    rim.beam('#ecf7f8', [0,0,0], [Math.sin(a)*radius, Math.cos(a)*radius,0], .068);
  }
  rim.add('drum', '#fcc35c', 0,0,.46,radius*.40,1,radius*.40,Math.PI/2);
  rim.add('drum', ivory, 0,0,1,radius*.235,.21,radius*.235,Math.PI/2);
  const rotator=rim.build(false);
  const garland=new Toys();
  for(let i=0;i<60;i++) {
    const a=i*TAU/60;
    garland.add('ball',['#ffda75','#7effee','#ff96de'][Math.floor(i/5)%3],
      Math.sin(a)*radius,Math.cos(a)*radius,.31,.175,.175,.175);
  }
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    garland.beam(i%2?'#ff8bb5':'#6dedff',[0,0,.16],[.78*radius*Math.sin(a),.78*radius*Math.cos(a),.16],.035);
  }
  const lamps=garland.build(false,true);
  lamps.visible=false;
  rotator.add(lamps);
  group.add(rotator);
  const cabins=[];
  for (let i=0;i<12;i++) {
    const pod = new Toys();
    pod.add('round', colors[i%colors.length], 0,-.44,0,1.35,1.23,1.14);
    pod.add('round', '#407d9d', 0,-.31,0,1.38,.51,1.16);
    pod.add('round', ivory, 0,.037,0,1.44,.17,1.24);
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
  t.add('ball', c,0,0,0,3.4,3.88,3.4);
  t.add('drum',ivory,0,0,0,3.412,.42,3.412);
  t.add('cap',c,0,-1.39,0,1.48,1.4,1.48,Math.PI);
  for(const s of [-1,1])t.beam('#9c726a',[.49*s,-1.84,0],[.36*s,-2.76,0],.037);
  t.add('round','#ffbc67',0,-2.82,0,1.05,.66,.85);
  return t.build(false);
}

export function addCoast(scene, lobby) {
  const sky=skyDome(), water=waterPlane();
  scene.add(sky, water);
  scene.fog = new T.Fog('#b1e5f6', lobby ? 10 : 25, lobby ? 68 : 110);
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
  const clouds=new Toys();
  for(let i=0;i<33;i++) {
    const a=i*TAU/33, r=66+hash(42,i)*22;
    const x=Math.sin(a)*r,z=Math.cos(a)*r,y=5+hash(i,16)*18;
    for(let j=-2;j<=2;j++) {
      const size=4+hash(i,j+42)*5;
      clouds.add('ball','#fffdf2',x+j*4,y+(2-Math.abs(j))*1.14,z, size*1.73,size*.75,size);
    }
  }
  const cloudBank=clouds.build(false,true);
  scene.add(cloudBank,windows.build(false,true));
  if(lobby) {
    tower(features, 9.9,-16, .85);
    features.add('ball','#ffe7af',6.9,-1.53,-8.6,4.55,.83,3.85);
    features.add('ball','#ffe5ae',-12,-1.53,-9,5.22,.84,3.65);
    palm(features, 6.9,-1.7,-8.6, 4.8, 42);
    palm(features, -12,-1.8,-9, 5.1, 5);
  } else {
    tower(features, 18.5,-32,1.16);
    tower(features,-27,25,.97);
    for (let i=0;i<14;i++) {
      const x=(i%2?1:-1)*(23.4+hash(i,1)*4);
      const z=-20+Math.floor(i/2)*6.5;
      features.add('ball','#ffe2a0',x,-1.49,z,5.55,1.25,6);
      palm(features,x,-1.15,z,3.8+hash(i,12)*2.8,i);
    }
  }
  for (let i=0;i<10;i++) {
    const a=i*TAU/10+.19;
    const x=Math.cos(a)*(lobby?18:31),z=Math.sin(a)*(lobby?19:35);
    features.add('ball',ivory,x,-1.41,z,3.1,.87,1.56);
    features.add('drum',navy,x,.12,z,.054,3.2,.054);
    features.add('cone',colors[i%6],x+.31,.47,z,1.42,2.49,.39,0,0,.19);
  }
  scene.add(backdrop.build(false),features.build(false));
  const ferris = wheel(lobby?4.21:7.3);
  ferris.group.position.set(lobby?-6.08:-11.7,lobby?3.95:7.39,lobby?-28:-33);
  ferris.group.rotation.y=.23;
  scene.add(ferris.group);
  const floats = [[lobby?-11.4:-3.5,lobby?4.7:5.08,-17,'#ff857e'],[lobby?4.6:6.1,lobby?4.5:7.8,-23,'#ffd260'],[-29,7.9,13,'#fb8696'],[13,10.5,31,'#ffc859']]
    .map(([x,y,z,c],i) => {
      const object=balloon(c);
      object.position.set(x,y,lobby?z:z*1.9);
      object.scale.setScalar(lobby?.57:.97);
      scene.add(object);
      return {object,x,y,i};
    });
  const run=time=>{
    sky.material.uniforms.clock.value=water.material.uniforms.clock.value=time;
    ferris.update(time);
    for (const {object,x,y,i} of floats) {
      object.position.x=x+Math.sin(time*.22+i)*.85;
      object.position.y=y+Math.sin(time*.48+i)*.36;
    }
    cloudBank.rotation.y=Math.sin(time*.027)*.14;
  };
  run.setTime=mode=>{
    const on=mode===1,night=mode===2;
    sky.material.uniforms.dusk.value=water.material.uniforms.dusk.value=+on;
    sky.material.uniforms.night.value=water.material.uniforms.night.value=+night;
    scene.fog.color.set(night?'#654e9d':on?'#f8a99b':'#b1e5f6');
    cloudBank.material.color.set(on?'#ffb7ae':'#ffffff');
    cloudBank.visible=!night;
    ferris.lamps.visible=night;
  };
  return run;
}

export function lighting(scene, lobby) {
  const sun = new T.DirectionalLight(0xfff1d1, 2.16);
  sun.position.set(lobby?-4:-14, lobby?7:29, lobby?4:9);
  sun.castShadow = true;
  const span=lobby?3.3:26;
  Object.assign(sun.shadow.camera, {left:-span,right:span,top:span,bottom:-span,near:.1,far:lobby?24:75});
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0003;
  sun.shadow.normalBias = lobby?.014:.025;
  const fill=new T.HemisphereLight(0xe5f8ff, 0xffdfd2, 1.8);
  const rim=new T.DirectionalLight(0xbdeeff,1.1);
  rim.position.set(2,3,-6);
  scene.add(fill,sun,sun.target,rim);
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
    sun.color.set(on?'#ffc08c':'#fff1d1');
    sun.intensity=on?1.87:2.05;
    sun.position.set(lobby?-4:-14, lobby?7:on?17:29, lobby?4:on?-17:9);
    fill.color.set(on?'#f9e2ff':'#e5f8ff');
    fill.groundColor.set(on?'#eccfff':'#ffdfd2');
    fill.intensity=on?1.63:1.73;
    rim.color.set(on?'#aeafff':'#bdeeff');
    rim.intensity=on?1.21:.97;
  };
  return sun;
}
