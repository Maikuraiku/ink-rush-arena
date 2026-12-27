import * as T from '../vendor/three.module.js';
import { PALETTE, clamp } from './court.js';
import { Toys } from './scenery.js';
import { weatherShader } from './radiance.js';
import { HATS,hatId } from './wardrobe.js';

const palettes = [
  { Soda: '#00b5aa', DeepSoda: '#026476', Foam: '#a6ffeb' },
  { Soda: '#ed4160', DeepSoda: '#ab243f', Foam: '#ffd0c2' }
];

let template,hats;
const materials = [new Map(), new Map()];
const kits = new Map();
function attachment(gun,team) {
  const key=gun*2+team;
  if(kits.has(key))return kits.get(key).clone();
  const t=new Toys(),cream='#f4f0df',dark='#192931',body=PALETTE[team];
  const metal='#c3cfd1',gold='#e69d26',rubber='#11171b';
  const band=(color,z,d,length,x=0,y=0)=>t.add('drum',color,x,y,z,d,length,d,Math.PI/2);
  if(gun===1) {
    t.add('round',cream,0,0,0,.79,.365,.23);
    t.add('round',dark,0,0,.088,.765,.316,.105);
    t.add('round',body,0,0,.135,.738,.292,.111);
    t.add('strip',dark,0,0,.19,.713,.219,.031);
    for(let i=-2;i<=2;i++) {
      const x=i*.137;
      band(metal,.22,.124,.043,x);
      band(gold,.251,.115,.029,x);
      band(rubber,.267,.078,.012,x);
      band(body,.274,.038,.003,x);
      for(const j of [-1,1])t.add('hex',metal,x,.129*j,.193,.024,.013,.024,Math.PI/2);
    }
    t.add('strip',metal,0,.176,.05,.52,.046,.093);
    t.add('strip',gold,0,.189,.065,.374,.037,.092);
  } else {
    band(dark,.224,.236,.65);
    band(cream,.192,.262,.40);
    band(metal,-.02,.285,.036);
    for(let j=0;j<3;j++){
      band(gold,.147+j*.077,.276,.047);
      band(metal,.147+j*.077,.279,.008);
    }
    band(dark,.403,.323,.072);
    band(body,.49,.31,.16);
    band(metal,.568,.316,.026);
    band(dark,.597,.277,.032);
    band(gold,.616,.203,.029);
    band(rubber,.634,.143,.012);
    band(body,.642,.074,.004);
    for(let i=0;i<10;i++){
      const a=i*Math.PI*.2;
      t.add('box',dark,Math.sin(a)*.16,Math.cos(a)*.16,.41,.038,.025,.085,0,0,-a);
    }
    t.add('round',dark,0,.176,-.21,.096,.126,.14);
    band(gold,-.18,.161,.315,0,.28);
    band(dark,-.014,.146,.035,0,.28);
    band('#214e59',.006,.103,.01,0,.28);
  }
  const part=t.build();
  part.material.roughness=.29;
  part.material.metalness=.39;
  kits.set(key,part);
  return part.clone();
}
// Keep Blender's material slots editable in the source file. At run time
// pack the enamel into one vertex-coloured mesh per joint. Both teams share
// the positions, normals and indices, including the baked crevice shading.
const teamMeshes = new WeakMap();
function packEnamel(root) {
  const keep = new Set(['Visor','EyeLight','Spark']);
  const material = new T.MeshStandardMaterial({vertexColors:true,roughness:.34});
  material.name = 'Glaze';
  for (const joint of root.children) {
    const shells = joint.children.filter(child => child.isMesh && !keep.has(child.material.name));
    if (!shells.length) continue;
    const g = T.mergeGeometries(shells.map(child => child.geometry));
    const shade = g.getAttribute('color');
    const profile = new Uint8Array(g.getAttribute('position').count*3);
    const properties = new T.BufferAttribute(profile,3,true);
    const variants = palettes.map((palette,team) => {
      const mesh = team ? new T.BufferGeometry() : g;
      mesh.setIndex(g.getIndex());
      mesh.setAttribute('position',g.getAttribute('position'));
      mesh.setAttribute('normal',g.getAttribute('normal'));
      mesh.setAttribute('finishData',properties);
      const pixels = new Uint8Array(g.getAttribute('position').count*3);
      let i=0;
      for (const child of shells) {
        const enamel = palette[child.material.name];
        const rgb = enamel ? new T.Color(enamel) : child.material.color;
        const end = i+child.geometry.getAttribute('position').count;
        const mat=child.material;
        const type=mat.name==='Canvas'?255:(mat.roughness>.49||mat.metalness>.45?128:0);
        for (;i<end;i++) {
          if(!team){
            profile[i*3]=Math.round(255*mat.roughness);
            profile[i*3+1]=Math.round(255*mat.metalness);
            profile[i*3+2]=type;
          }
          pixels[i*3] = Math.round(255*rgb.r*(shade?.getX(i)??1));
          pixels[i*3+1] = Math.round(255*rgb.g*(shade?.getY(i)??1));
          pixels[i*3+2] = Math.round(255*rgb.b*(shade?.getZ(i)??1));
        }
      }
      mesh.setAttribute('color',new T.BufferAttribute(pixels,3,true));
      return mesh;
    });
    for (const mesh of variants) teamMeshes.set(mesh,variants);
    for (const child of shells) {
      joint.remove(child);
      child.geometry.dispose();
    }
    joint.add(new T.Mesh(g,material));
  }
}

export async function loadMochi() {
  const url = new URL('../assets/mochi.glb?v=quay1', import.meta.url);
  const hatUrl=new URL('../assets/hats.glb', import.meta.url);
  const loader=new T.GLTFLoader();
  const [body,styles]=await Promise.all([loader.loadAsync(url.href),loader.loadAsync(hatUrl.href)]);
  template=body.scene;
  packEnamel(template);
  hats=HATS.map(({key})=>key?styles.scene.getObjectByName(key):null);
  if(hats.slice(1).some(hat=>!hat))throw new Error('Missing wearable');
  for (const child of template.children) {
    if (!child.name) throw new Error('Missing mascot part');
  }
}

// The packed draw keeps the Blender roughness/metalness per vertex. The
// extra lobe is the transparent varnish above the coloured base coat.
function paintwork(shader){
  weatherShader(shader,true);
  shader.vertexShader='attribute vec3 finishData; varying vec3 varnish;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      varnish=finishData;`);
  shader.fragmentShader='varying vec3 varnish;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    float wear=clamp((dirt.g-.264)*5.,0.,1.);
    float grain=clamp((dirt.b-.27)*1.65,-.24,.39);
    roughnessFactor=clamp(varnish.r+grain+.093*salt+wear*.15,.123,.88);
    float fabric=step(.85,varnish.b);
    float stitch=sin(buildPoint.x*731.+buildPoint.z*190.)*sin(buildPoint.y*755.);
    diffuseColor.rgb*=1.-.112*salt+.064*wear+fabric*(.078*stitch-.119);
  `).replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    metalnessFactor=varnish.g;
  `).replace('#include <opaque_fragment>',`
    float lacquer=1.-step(.28,varnish.b);
    float cosA=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float edge=pow(1.-cosA,4.75);
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      vec3 highlight=getIBLRadiance(normalize(vViewPosition),normal,.108+wear*.125);
      float dielectric=(.044+.66*edge)*lacquer;
      outgoingLight=mix(outgoingLight,highlight,dielectric);
    #endif
    #include <opaque_fragment>
  `);
}

function glass(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 gaze=normalize(vViewPosition);
    float fresnel=pow(1.-clamp(dot(gaze,normal),0.,1.),3.9);
    vec3 glassTint=mix(vec3(.002,.007,.013),vec3(.004,.027,.045),smoothstep(-.7,.28,-normal.y));
    vec3 outer=outgoingLight;
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      outer=getIBLRadiance(gaze,normal,.058);
    #endif
    vec3 ar=mix(vec3(.44,.76,.97),vec3(.59,.53,.91),fresnel);
    float gain=(.165+.67*fresnel)*(.74+.35*smoothstep(-.38,.4,normal.y));
    outgoingLight=glassTint+.115*outgoingLight+ar*outer*gain;
    #include <opaque_fragment>
  `);
}

function lightUp(shader) {
  shader.vertexShader='varying vec2 led;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    led=position.xy*134.;
  `);
  shader.fragmentShader='varying vec2 led;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float glow = smoothstep(-.77,.29,normal.y);
    float dots=1.-smoothstep(.27,.5,length(fract(led)-.5));
    float matrix=mix(.66+.43*dots,1.,smoothstep(.23,.94,length(fwidth(led))));
    outgoingLight = mix(vec3(.018,.66,.88),vec3(.42,1.6,1.74),glow)*matrix;
    #include <opaque_fragment>
  `);
}

function finish(material, team) {
  const cache = materials[team];
  if (cache.has(material)) return cache.get(material);
  const m = material.clone();
  const color = palettes[team][m.name];
  if (color) m.color.set(color);
  m.metalness = Math.min(m.metalness, .08);
  if(m.name==='Glaze')m.onBeforeCompile=paintwork;
  if (m.name === 'EyeLight') {
    m.onBeforeCompile = lightUp;
  } else if (m.name === 'Spark') {
    m.emissive.set('#ffffff');
    m.emissiveIntensity = .94;
  } else if (m.name === 'Visor') {
    m.roughness = .105;
    m.onBeforeCompile = glass;
  } else if (m.name !== 'Rubber') {
    m.roughness = m.name === 'Glaze' ? .325 : .36;
  }
  if(m.name==='Citrus gold') {m.metalness=.50;m.roughness=.237;}
  if(m.name==='Glacier') {m.metalness=.19;m.roughness=.146;}
  if(m.name==='Sailor'||m.name==='Raspberry')m.roughness=.61;
  cache.set(material, m);
  return m;
}

export class Mochi {
  constructor(team = 0) {
    this.root = new T.Group();
    this.puppet = template.clone(true);
    this.root.add(this.puppet);
    this.parts = {};
    for (const name of ['BootL', 'BootR', 'Paw', 'Blaster', 'Coat', 'Eyes', 'Helmet']) {
      const node = this.puppet.getObjectByName(name);
      if (!node) throw new Error('Mochi part missing: ' + name);
      this.parts[name] = node;
    }
    const { Helmet, Eyes } = this.parts;
    Helmet.attach(Eyes);
    this.home = Object.fromEntries(Object.entries(this.parts).map(([key, node]) => [key, node.position.clone()]));
    this.puppet.traverse(node => {
      if (!node.isMesh) return;
      node.userData.base = node.material;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    this.setTeam(team);
    this.kick = 0;
    this.bounce = 0;
    this.gunTip = new T.Vector3();
  }

  setTeam(team) {
    const previous=this.gun||0;
    this.extra?.removeFromParent();
    this.accessory?.removeFromParent();
    this.team = team;
    this.puppet.traverse(node => {
      if (!node.isMesh) return;
      const variants = teamMeshes.get(node.geometry);
      if (variants) node.geometry = variants[team];
      node.material = finish(node.userData.base, team);
    });
    this.setGun(previous);
    if(this.accessory)this.parts.Helmet.add(this.accessory);
  }

  setHat(value) {
    this.accessory?.removeFromParent();
    this.hat=hatId(value);
    this.accessory=hats[this.hat]?.clone(true);
    if(!this.accessory)return;
    this.accessory.position.set(0,2.032-this.home.Helmet.y,.018);
    this.accessory.traverse(node=>{if(node.isMesh){node.castShadow=true;node.material=finish(node.material,this.team);}});
    this.parts.Helmet.add(this.accessory);
  }

  setGun(gun) {
    this.extra?.removeFromParent();
    this.gun=gun;
    this.extra=null;
    if(!gun)return;
    const p=this.home.Blaster;
    this.extra=attachment(gun,this.team);
    this.extra.position.set(-.612-p.x,.836-p.y,.949-p.z);
    this.parts.Blaster.add(this.extra);
  }

  animate(time, motion = {}) {
    const { BootL, BootR, Helmet, Paw, Blaster, Eyes } = this.parts;
    const { step = 0, speed = 0, grounded = true, pitch = 0, idle = false, diving = false } = motion;
    this.puppet.visible = !diving;
    if (diving) return;
    const walk = Math.min(1, speed / 3);
    const stride=grounded?Math.sin(step)*walk:0;
    const rise=grounded?0:clamp((motion.vy||0)/9,-1,1);
    const tuck=grounded?0:1-.55*Math.abs(rise);
    const bob = Math.sin(time * 2.6);
    const blinkAt = (time + this.team * .6) % 4.9;
    const blink = Math.max(0,1-Math.abs(blinkAt-3.34)/.103,
      blinkAt>3.42 && idle ? 1-Math.abs(blinkAt-3.61)/.089 : 0);
    Eyes.scale.y = 1 - .96*blink;
    Eyes.position.x = idle ? .015*Math.sin(time*1.85) : 0;
    const lift=Math.abs(stride)*.057+(idle?.021:.014)*(1+bob);
    this.puppet.position.y=lift+this.bounce;
    this.puppet.rotation.z = -.075*stride-.11*tuck + (idle ? Math.sin(time * 1.75) * .031 : 0);
    this.puppet.rotation.x=walk*.138-(grounded?0:.106+rise*.19);
    Helmet.rotation.z = idle ? -.078 + .046 * Math.sin(time * 1.5) : -.04 * stride;
    Helmet.rotation.x = idle ? -.06 + bob * .018 : -pitch * .45;
    Helmet.rotation.y = idle ? Math.sin(time * .9) * .061 : 0;
    if(this.accessory){
      const sway=this.hat===1||this.hat===5?.104:.037;
      this.accessory.rotation.z=sway*(idle?.61*Math.sin(time*3.3):walk*Math.sin(step-.7));
      this.accessory.rotation.x=.05*walk*Math.cos(step*2);
    }
    for (const [side, boot] of [[1, BootL], [-1, BootR]]) {
      boot.rotation.z=idle?-this.puppet.rotation.z:0;
      boot.rotation.x=grounded?side*.74*stride:side*(.56+.32*tuck)+rise*.23;
      const plant=idle?lift+side*.235*this.puppet.rotation.z+.003:0;
      boot.position.y = this.home[side === 1 ? 'BootL' : 'BootR'].y + Math.max(0,side*stride*.122)+tuck*(side>0?.20:.11)-plant;
    }
    Paw.rotation.x=idle?-.09+bob*.08:.67*stride-.39*rise;
    const wave = Math.max(0, Math.sin(time * 1.17 - .68)) ** 4;
    Paw.rotation.z = idle ? .24 + wave * (1.20 + .29 * Math.sin(time * 14)) : .12+.81*tuck;
    Paw.position.z = this.home.Paw.z + (idle ? .155*wave : 0);
    Blaster.rotation.x = idle ? -.105 + bob * .045 : -clamp(pitch, -.48, .62) - this.kick * .26;
    Blaster.position.z = this.home.Blaster.z - this.kick * .11;
  }

  followSlope(dx,dz) {
    // Rotate the terrain slope into the animated toy's local axes.
    const a=this.root.rotation.y,c=Math.cos(a),s=Math.sin(a);
    const across=dx*c-dz*s,forward=dx*s+dz*c;
    for(const boot of [this.parts.BootL,this.parts.BootR]) {
      boot.position.y+=clamp(boot.position.x*across+.038*forward,-.14,.14);
      boot.rotation.z=.50*Math.atan(across);
      boot.rotation.x-=.75*Math.atan(forward);
    }
  }

  nozzle() {
    const p = this.home.Blaster;
    return this.parts.Blaster.localToWorld(this.gunTip.set(-.612 - p.x, .836 - p.y, [.978,1.21,1.594][this.gun]-p.z));
  }
}
