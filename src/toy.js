import * as T from '../vendor/three.module.js';
import { PALETTE, clamp } from './court.js';
import { Toys } from './scenery.js';
import { HATS,hatId } from './wardrobe.js';

const palettes = [
  { Soda: '#08cfc2', DeepSoda: '#0084a7', Foam: '#a6ffeb' },
  { Soda: '#ff587d', DeepSoda: '#c72b5e', Foam: '#ffd0c2' }
];

let template,hats;
const materials = [new Map(), new Map()];
const kits = new Map();
function attachment(gun,team) {
  const key=gun*2+team;
  if(kits.has(key))return kits.get(key).clone();
  const t=new Toys(),cream='#fff7d7',dark='#193955',body=PALETTE[team];
  if(gun===1) {
    // A row of five short candy-coloured spray nozzles.
    t.add('round',cream,0,0,0,.79,.365,.23);
    t.add('round',body,0,0,.1,.72,.28,.16);
    for(let i=-2;i<=2;i++) {
      t.add('drum','#193955',i*.137,0,.191,.117,.128,.117,Math.PI/2);
      t.add('drum','#d9ff67',i*.137,0,.257,.077,.023,.077,Math.PI/2);
    }
    t.add('round','#c7ff63',0,.176,.05,.4,.053,.115);
  } else {
    t.add('drum',dark,0,0,.224,.236,.65,.236,Math.PI/2);
    t.add('drum',cream,0,0,.192,.262,.40,.262,Math.PI/2);
    for(let j=0;j<3;j++)t.add('drum','#ffba3c',0,0,.147+j*.077,.277,.046,.277,Math.PI/2);
    t.add('drum',body,0,0,.49,.31,.21,.31,Math.PI/2);
    t.add('drum',dark,0,0,.61,.181,.045,.181,Math.PI/2);
    t.add('drum','#ffdb43',0,0,.635,.124,.019,.124,Math.PI/2);
    t.add('round',dark,0,.176,-.21,.096,.126,.14);
    t.add('drum','#ffcb49',0,.28,-.18,.161,.315,.161,Math.PI/2);
    t.add('drum',dark,0,.28,-.014,.118,.035,.118,Math.PI/2);
  }
  const part=t.build();
  kits.set(key,part);
  return part.clone();
}
export async function loadMochi() {
  const url = new URL('../assets/mochi.glb', import.meta.url);
  const hatUrl=new URL('../assets/hats.glb', import.meta.url);
  const loader=new T.GLTFLoader();
  const [body,styles]=await Promise.all([loader.loadAsync(url.href),loader.loadAsync(hatUrl.href)]);
  template=body.scene;
  hats=HATS.map(({key})=>key?styles.scene.getObjectByName(key):null);
  if(hats.slice(1).some(hat=>!hat))throw new Error('Missing wearable');
  for (const child of template.children) {
    if (!child.name) throw new Error('Missing mascot part');
  }
}

function finish(material, team) {
  const cache = materials[team];
  if (cache.has(material)) return cache.get(material);
  const m = material.clone();
  const color = palettes[team][m.name];
  if (color) m.color.set(color);
  if (m.name === 'EyeLight' || m.name === 'Spark') {
    m.emissive.copy(m.color);
    m.emissiveIntensity = .52;
  } else if (m.name === 'Visor') {
    m.roughness = .26;
    m.color.set('#172d4b');
  }
  m.metalness = Math.min(m.metalness, .08);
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
      node.receiveShadow = false;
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
    this.accessory.traverse(node=>{if(node.isMesh)node.castShadow=true;});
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
    const stride = Math.sin(step) * walk;
    const bob = Math.sin(time * 2.6);
    const blinkAt = (time + this.team * .6) % 4.9;
    Eyes.scale.y = 1 - .96 * Math.max(0, 1 - Math.abs(blinkAt - 3.34) / .103);
    this.puppet.position.y = (Math.abs(stride) * .057 + (idle ? .03 : .014) * (1 + bob)) + this.bounce;
    this.puppet.rotation.z = -.057 * stride + (idle ? Math.sin(time * 1.75) * .031 : 0);
    this.puppet.rotation.x = walk * .10 + (grounded ? 0 : -.09);
    Helmet.rotation.z = idle ? -.078 + .046 * Math.sin(time * 1.5) : -.04 * stride;
    Helmet.rotation.x = idle ? -.06 + bob * .018 : -pitch * .45;
    Helmet.rotation.y = idle ? Math.sin(time * .9) * .061 : 0;
    if(this.accessory){
      const sway=this.hat===1||this.hat===5?.104:.037;
      this.accessory.rotation.z=sway*(idle?.61*Math.sin(time*3.3):walk*Math.sin(step-.7));
      this.accessory.rotation.x=.05*walk*Math.cos(step*2);
    }
    for (const [side, boot] of [[1, BootL], [-1, BootR]]) {
      boot.rotation.x = grounded ? side * .67 * stride : side * .50;
      boot.position.y = this.home[side === 1 ? 'BootL' : 'BootR'].y + Math.max(0, side * stride * .115);
    }
    Paw.rotation.x = idle ? -.09 + bob * .08 : .57 * stride;
    const wave = Math.max(0, Math.sin(time * 1.17 - .68)) ** 4;
    Paw.rotation.z = idle ? .24 + wave * (1.64 + .37 * Math.sin(time * 14)) : .12;
    Blaster.rotation.x = idle ? -.105 + bob * .045 : -clamp(pitch, -.48, .62) - this.kick * .26;
    Blaster.position.z = this.home.Blaster.z - this.kick * .11;
  }

  nozzle() {
    const p = this.home.Blaster;
    return this.parts.Blaster.localToWorld(this.gunTip.set(-.612 - p.x, .836 - p.y, [.978,1.21,1.594][this.gun]-p.z));
  }
}
