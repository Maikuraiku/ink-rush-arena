import * as T from '../vendor/three.module.js';
import { addCoast, lighting, Toys, bunting } from './scenery.js';
import { WIDTH, LENGTH, COLS, ROWS, covers, elevation, surface, PALETTE, hash, clamp, stage } from './court.js';
import { Mochi } from './toy.js';
import { GUNS, aimScale } from './gear.js';
import { bubbleShield, FoamRings } from './foam.js';
import { addLagoon } from './lagoon.js';
import { Bombs } from './bombs.js';
import { coatCourt } from './ink.js';
import { Stickers } from './stickers.js';
import { Splashes } from './splashes.js';

const cream = '#fff8de', navy = '#344d6d', lemon = '#ffbd42';
const TAU = Math.PI * 2;
const foamTint=new T.Color('#f7fff9');

// The floor texture also carries stationary contact shadows in its alpha.
// A fresh coat of soda takes the same shading as the uncovered tiles.
function contactShadows(g) {
  g.save();
  g.globalCompositeOperation='destination-out';
  g.fillStyle='#000';
  for(const {x,z,w,d,h} of covers) {
    for(let j=1;j<=11;j++) {
      const reach=.006*j*j*(.60+h*.25);
      g.globalAlpha=.079-.0051*j;
      g.beginPath();
      g.roundRect(x-w/2-reach,z-d/2-reach,w+2*reach,d+2*reach,.135+reach);
      g.fill();
    }
  }
  for(let j=0;j<10;j++){
    const k=.034*j;
    g.strokeStyle='#000';
    g.globalAlpha=.064-.0051*j;
    g.lineWidth=.06+2*k;
    g.strokeRect(-WIDTH*.5,-LENGTH*.5,WIDTH,LENGTH);
  }
  g.restore();
}

function tile(g,x,z,high,color,seed) {
  const edge=stage===2?'#423979':high?'#a6865c':'#667b91';
  g.fillStyle=edge;
  g.fillRect(x,z,2,2);
  const glaze=g.createLinearGradient(x+.1,z,x+1.7,z+2.2);
  glaze.addColorStop(0,color);glaze.addColorStop(1,stage===2?(high?'#8b77c7':'#52547d'):high?(stage===1?'#eca278':'#e4bf89'):(stage===1?'#bbb9cf':'#bccdd7'));
  g.fillStyle=glaze;
  g.fillRect(x+.011,z+.011,1.975,1.975);
  g.fillStyle='#fffdfa89';
  g.fillRect(x+.024,z+.028,1.931,.026);
  g.fillRect(x+.024,z+.028,.026,1.922);
  g.fillStyle='#33496931';
  g.fillRect(x+.052,z+1.95,1.912,.031);
  g.fillRect(x+1.948,z+.049,.031,1.90);
  for(const [u,v] of [[.119,.119],[1.881,1.881]]) {
    g.fillStyle='#f1fcff8a';g.beginPath();g.arc(x+u,z+v+.017,.040,0,TAU);g.fill();
    g.fillStyle='#33486464';g.beginPath();g.arc(x+u,z+v,.036,0,TAU);g.fill();
  }
  g.fillStyle=stage===2?'#fffaff0d':'#324a600c';
  for(let k=0;k<10;k++) {
    g.fillRect(x+.15+1.67*hash(seed,k),z+.14+1.7*hash(k,seed),.024,.024);
  }
  if(high) {
    g.fillStyle='#ffffffe0';
    for(let j=0;j<5;j++)g.fillRect(x+.23+j*.109,z+1.765,.061,.044);
  }
}

function tractionLines(g) {
  for (const dir of [-1,1]) {
    g.save();g.scale(dir,dir);
    g.fillStyle=stage===2?'#a3b1ff91':'#21405c34';
    g.fillRect(-14.78,-20.4,.28,40.8);
    for(let j=-20;j<=20;j++) {
      g.fillStyle=j%4===0?'#ffca42':'#fbfff0b9';
      g.fillRect(-14.755,j,.223,.088);
    }
    g.fillStyle=stage===2?'#e3f5ff42':'#ffffff66';
    for(let j=-16;j<=16;j+=4) {
      g.save();g.translate(-13.9,j);g.rotate(Math.PI*.5);
      g.font='1000 .24px Nunito, sans-serif';g.fillText('SODA   •   02',-.68,0);
      g.restore();
    }
    for(const x of [-5.64,5.64]){
      g.save();g.translate(x,16.47);
      g.rotate(-Math.sign(x)*.25);
      g.fillStyle='#ffffffc7';
      for(let j=0;j<7;j++)g.fillRect(-.71+j*.22,.17,.094,.218);
      g.restore();
    }
    g.restore();
  }
}

function courtTexture() {
  const c = document.createElement('canvas');
  const unit = 48;
  c.width = WIDTH*unit;
  c.height = LENGTH*unit;
  const g = c.getContext('2d');
  g.scale(unit,unit);
  g.fillStyle='#9eb7c4';
  g.fillRect(0,0,WIDTH,LENGTH);
  const tiles = stage===2?['#666eaa','#727bb2','#7376ac','#7272ac','#686ca0']:
    stage===1?['#c7cde5','#d9d7ed','#d9d9ec','#dbdaec','#c9d3e4']:['#e5e2d6','#e3dfd0','#d4d9dc','#e3e1da','#d4dfe1'];
  if(stage===2){g.fillStyle='#4d4788';g.fillRect(0,0,WIDTH,LENGTH);}
  for (let iz=0;iz<LENGTH/2;iz++) for (let ix=0;ix<WIDTH/2;ix++) {
    const x=ix*2,z=iz*2;
    const high=elevation(x-WIDTH/2+1,z-LENGTH/2+1)>.39;
    const color=high?['#f9dfac','#ffcfb2','#9687ce'][stage]:tiles[Math.floor(hash(ix,iz)*tiles.length)];
    tile(g,x,z,high,color,ix*67+iz);
  }
  g.translate(WIDTH/2,LENGTH/2);
  tractionLines(g);
  g.strokeStyle='#fffdf6';g.lineWidth=.13;
  g.strokeRect(-WIDTH/2+.76,-LENGTH/2+.76,WIDTH-1.52,LENGTH-1.52);
  g.setLineDash([.4,.25]);
  g.beginPath();g.moveTo(-14.25,0);g.lineTo(14.25,0);g.stroke();g.setLineDash([]);
  g.lineWidth=.105;
  for(const radius of [2.63,2.92]) {
    g.beginPath();g.arc(0,0,radius,0,TAU);g.stroke();
  }
  g.save();
  g.rotate(-.14);
  g.font='1000 1.12px Nunito, sans-serif';
  g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#fffcf3';g.fillText(['SODA','SUN','STAR'][stage],0,-.42);g.fillText(['PIER','SET','POP'][stage],0,.5);
  g.restore();
  for(const team of [0,1]) {
    g.save();
    if(team)g.rotate(Math.PI);
    g.strokeStyle=PALETTE[team];g.lineWidth=.14;
    g.beginPath();g.roundRect(-3.65,16.15,7.3,3.6,1.72);g.stroke();
    for(const x of [-6.75,6.75]) {
      for(let j=0;j<3;j++) {
        const z=11+j*.55;
        g.beginPath();g.moveTo(x-.57,z+.28);g.lineTo(x,z);g.lineTo(x+.57,z+.28);g.stroke();
      }
    }
    g.restore();
  }
  contactShadows(g);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function courtFloor(scene) {
  const plane=new T.PlaneGeometry(WIDTH,LENGTH,COLS,ROWS);
  plane.rotateX(-Math.PI/2);
  const pos=plane.getAttribute('position');
  for(let i=0;i<pos.count;i++)pos.setY(i,elevation(pos.getX(i),pos.getZ(i)));
  plane.computeVertexNormals();
  const data=new Uint8Array(COLS*ROWS*4);
  const field=new T.DataTexture(data,COLS,ROWS);
  field.minFilter=T.LinearFilter;field.magFilter=T.LinearFilter;
  field.needsUpdate=true;
  const material=new T.MeshStandardMaterial({map:courtTexture(),roughness:.81,metalness:0});
  const seconds=coatCourt(material,field);
  const ground=new T.Mesh(plane,material);
  ground.receiveShadow=true;
  scene.add(ground);
  material.addEventListener('dispose',()=>field.dispose());
  return (paint,time=0)=>{
    seconds.value=time;
    if(!paint.changed.size)return;
    for(const i of paint.changed) {
      const row=Math.floor(i/COLS), col=i%COLS;
      const j=((ROWS-1-row)*COLS+col)*4;
      data[j]=paint.grid[i]===1?255:0;
      data[j+1]=paint.grid[i]===2?255:0;
    }
    paint.changed.clear();
    field.needsUpdate=true;
  };
}

function obstacle(t,decals,box) {
  const {x,y,z,w,d,h,kind}=box;
  const mid=y+h/2;
  const accent=stage===2?'#93caff':stage===1?'#ff885e':'#34cebf';
  if(kind==='rail') {
    const paint=stage===2?'#ff8c39':'#ffb832';
    t.add('round',paint,x,mid,z,w,h,d);
    t.add('round',cream,x,y+h-.047,z,w+.02,.124,d+.02);
    t.add('round',navy,x,y+.104,z,w+.04,.18,d+.04);
    const alongX=w>d, len=alongX?w:d;
    for(const side of [-1,1]) {
      const u=alongX?0:side*(w*.5+.008), v=alongX?side*(d*.5+.008):0;
      const a=alongX?0:Math.PI/2;
      t.add('round','#223a54',x+u,mid+.034,z+v,len*.83,h*.54,.044,0,a);
      for(let j=-len*.362;j<len*.38;j+=.395) {
        const xx=alongX?j:side*(w*.5+.035), zz=alongX?side*(d*.5+.035):j;
        t.add('box',lemon,x+xx,mid+.031,z+zz,.19,h*.49,.026,0,a,-.38);
      }
      const xx=alongX?side*(w*.5+.004):0,zz=alongX?0:side*(d*.5+.004);
      const yaw=alongX?Math.PI/2:0;
      t.add('round','#e37b31',x+xx,mid+.03,z+zz,.56,.22,.037,0,yaw);
      t.add('box',cream,x+xx*1.041,mid+.03,z+zz*1.041,.33,.092,.025,0,yaw);
    }
    decals.add(8,x,y+h+.020,z,len*.51,.358,alongX?0:Math.PI/2,-Math.PI/2);
    return;
  }
  const shop=kind==='stall';
  const variant=z>0?0:1;
  const body=stage===2?(shop?'#443b90':(z>0?'#407dde':'#c5529c')):
    stage===1?(shop?'#cf72aa':(z>0?'#7758bd':'#526bb2')):
    shop?'#6379b0':(z>0?'#29aebb':'#e36778');
  const dark=stage===2?'#262655':'#254568';
  const trim=stage===2?'#e497ff':stage===1?'#ffc451':'#f96b6f';
  const lid=shop?(stage===2?'#713db2':'#ff8a5a'):body;
  t.add('round',body,x,mid-.067,z,w,h-.13,d);
  t.add('round',navy,x,y+.108,z,w+.048,.213,d+.048);
  t.add('round',dark,x,y+h-.242,z,w+.048,.17,d+.048);
  t.add('round',cream,x,y+h-.145,z,w+.10,.213,d+.10);
  t.add('round',lid,x,y+h-.019,z,w-.10,.112,d-.10);
  const width=Math.min(w*.77,d*1.46);
  decals.add(shop?7:variant+2,x,y+h+.044,z,width,width*.50,z>0?0:Math.PI,-Math.PI/2,-.11);
  for(const face of [-1,1]) {
    const zz=z+face*(d/2+.012),yaw=face>0?0:Math.PI;
    if(shop) {
      t.add('round',dark,x,mid-.019,zz,w*.819,h*.620,.108);
      decals.add(9,x,mid-.028,zz+face*.061,w*.80,h*.608,yaw);
      const count=Math.max(3,Math.floor(w/.41));
      for(let i=0;i<count;i++) {
        const px=x+((i+.5)/count-.5)*w*.692;
        const paint=['#ffc52a','#ff5376','#26dccc','#fb873b'][(i+variant)%4];
        const yy=mid-.057;
        const zc=zz+face*.149;
        t.add('rod',paint,px,yy,zc,.206,.449,.181);
        t.add('rod',cream,px,yy+.22,zc,.21,.033,.19);
        t.add('rod','#b7e2e7',px,yy-.224,zc,.211,.034,.19);
        t.add('box',cream,px,yy+.021,zc+face*.092,.167,.137,.015,0,yaw,.19);
        t.add('bead',paint,px,yy+.021,zc+face*.104,.081,.081,.014);
      }
      t.add('round',cream,x,mid-.321,zz+face*.157,w*.783,.086,.249);
      t.add('box',accent,x,mid-.361,zz+face*.158,w*.758,.036,.234);
      const countBars=w>2.5?9:7;
      for(let i=0;i<countBars;i++) {
        const x0=x+((i+.5)/countBars-.5)*w;
        const colour=i%2===0?trim:cream;
        t.add('box',colour,x0,y+h-.185,zz+face*.144,w/countBars+.007,.106,.351,face*.44);
        t.add('round',colour,x0,y+h-.313,zz+face*.287,w/countBars+.007,.208,.102);
      }
      for(const sign of [-1,1]) t.add('rod',cream,x+sign*w*.418,mid-.033,zz+face*.052,.048,h*.536,.048);
    } else {
      const span=Math.min(w*.52,h*1.041);
      decals.add(variant,x,mid-.009,zz+face*.004,span,span*.52,yaw);
      for(const side of [-1,1]) {
        const lockX=x+side*w*.311;
        t.add('round',dark,lockX,y+h-.295,zz+face*.047,.15,.311,.113);
        t.add('round',cream,lockX,y+h-.29,zz+face*.092,.126,.232,.061);
        t.add('box',lemon,lockX,y+h-.318,zz+face*.128,.091,.07,.028);
        t.add('bead',dark,lockX,y+.31,zz+face*.006,.069,.069,.035);
      }
      t.add('box',accent,x,y+.201,zz+face*.006,w*.788,.029,.022);
    }
    const xx=x+face*(w/2+.024);
    t.add('round',dark,xx,mid+.119,z,.074,.274,d*.63);
    t.add('round',cream,xx+face*.038,mid+.112,z,.081,.181,d*.57);
    t.add('round',navy,xx+face*.074,mid+.104,z,.065,.081,d*.405);
    const sw=Math.min(d*.55,.71);
    decals.add(shop?10:2+variant,xx+face*.005,mid-.208,z,sw,sw*.50,face*Math.PI*.5,0,.082);
  }
}

function props(scene,centre,splashes) {
  const t=new Toys();
  const decals=new Stickers();
  t.add('box','#458bb0',0,-.69,0,WIDTH+1.06,1.2,LENGTH+1.06);
  t.add('box',cream,0,-.23,0,WIDTH+1.1,.14,LENGTH+1.1);
  // Edge panels follow the bank profile. Each end has a launch gate facing the centre.
  for(const half of [-1,1]) {
    for(let i=0;i<LENGTH;i++){
      const z=-LENGTH/2+i+.5, x=half*(WIDTH/2+.10);
      const y=elevation(x,z);
      t.add('box',i%2?'#5ba1b5':'#659bb2',x,y/2-.2,z,.54,y+.64,1.01);
      t.add('box',cream,x,y+.17,z,.56,.12,1.017);
      if(i%3===1)t.add('round',lemon,x,y+.28,z,.24,.42,.27);
    }
    const end=half*(LENGTH/2+.16),team=half===1?0:1;
    const gate=half*(LENGTH/2+7.5);
    t.add('round',PALETTE[team],0,.24,end,WIDTH+.6,.62,.63);
    t.add('box',cream,0,.58,end,WIDTH+.65,.13,.64);
    t.add('round','#468fb6',0,-.67,gate,31,1.24,3.9);
    t.add('round',cream,0,-.086,gate,31.16,.34,4.10);
    for(const side of [-1,1]){
      t.add('drum','#29a0ad',side*4.75,1.7,gate,.46,3.4,.46);
      t.add('ball',lemon,side*4.75,3.43,gate,.59,.59,.59);
      for(let j=0;j<2;j++){
        const x=half*(8+j*4);
        const pZ=side*(LENGTH/2+7.5);
        t.add('drum',cream,x,1.08,pZ,.14,3.5,.14);
        t.add('cone',j?'#ff7488':'#ffd555',x,2.95,pZ,3.6,.88,3.6);
        t.add('drum',cream,x,2.48,pZ,3.60,.16,3.6);
        t.add('ball',navy,x,3.41,pZ,.21,.21,.21);
      }
    }
    for(let i=-4;i<=4;i++){
      t.add('round',i%2===0?PALETTE[team]:cream,i,3.17,gate,1.02,.45,.48);
    }
    for(const side of [-1,1]){
      const x=side*4.75;
      t.add('rod',cream,x,4.05,gate,.116,1.42,.116);
      t.add('nut',lemon,x,4.81,gate,.286,.286,.286);
      t.add('pennant',PALETTE[team],x+side*.62,4.33,gate,1.13,1.246,.174,0,0,-side*Math.PI/2);
      t.add('round',navy,x,1.73,gate,.568,.58,.568);
      t.add('box',cream,x,1.73,gate,.571,.24,.571);
    }
    if(stage!==2)bunting(t,[-4.68,3.04,gate],[4.68,3.04,gate],.61,16,.51);
    decals.add(4+stage,0,3.927,gate-half*.43,4.66,2.33,half>0?Math.PI:0);
    for(let x=-14;x<=14;x+=4){
      t.add('rod',navy,x,.32,gate-half*1.47,.12,.68,.12);
      t.add('nut',cream,x,.66,gate-half*1.47,.248,.25,.248);
    }
    t.add('rod',cream,0,.54,gate-half*1.47,.08,28.14,.08,0,0,Math.PI/2);
  }
  for(const box of covers)obstacle(t,decals,box);
  const fixtures=t.build();
  // Keep the local player in view behind cover or another mascot. Only geometry
  // between the camera and the player's centre is cut away.
  fixtures.material.onBeforeCompile=shader=>{
    shader.uniforms.playerView={value:centre};
    shader.fragmentShader='uniform vec3 playerView;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if (vViewPosition.z < playerView.z - .2) {
        vec2 offset = vViewPosition.xy * playerView.z / max(vViewPosition.z, .03) - playerView.xy;
        float radius = length(offset * vec2(1.,.83));
        float fade = (1.-smoothstep(.96,1.63,radius)) * smoothstep(.2,.54,playerView.z-vViewPosition.z);
        float pattern=fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
        if (fade > pattern) discard;
      }
    `);
  };
  const cutAway=fixtures.material.onBeforeCompile;
  fixtures.material.roughness=.43;
  fixtures.material.onBeforeCompile=shader=>{
    cutAway(shader);
    splashes.coat(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
      float horizon=smoothstep(.14,.82,normal.y);
      outgoingLight+=fresnel*vec3(.068,.123,.165)*(.40+.60*horizon);
      #include <opaque_fragment>
    `);
  };
  scene.add(fixtures);
  decals.mount(scene,shader=>{cutAway(shader);splashes.coat(shader);});
  return cutAway;
}

function runnerLabel(text,color) {
  const c=document.createElement('canvas');c.width=224;c.height=72;
  const g=c.getContext('2d');
  g.fillStyle='#183450';
  g.beginPath();g.roundRect(12,3,200,53,24);g.fill();
  g.fillStyle=color;g.beginPath();g.arc(41,29.5,11,0,TAU);g.fill();
  g.beginPath();g.moveTo(102,54);g.lineTo(122,54);g.lineTo(112,68);g.fill();
  g.font='1000 30px Nunito, "Yu Gothic UI", sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#fff9ea';g.fillText(text,126,32);
  const tag=new T.CanvasTexture(c);tag.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:tag,transparent:true,depthWrite:false}));
  sprite.scale.set(1.46,.47,1);
  return sprite;
}

// Project the ring onto the ramp mesh. A horizontal disc would disappear
// into the uphill half of each bank. The same draw carries a soft footprint.
function footprint(team) {
  const geometry=new T.PlaneGeometry(1.35,1.35,10,10);
  geometry.rotateX(-Math.PI/2);
  const pos=geometry.getAttribute('position');
  pos.setUsage(T.DynamicDrawUsage);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{color:{value:new T.Color(PALETTE[team])},flight:{value:0},size:{value:1}},
    vertexShader:`
      varying vec2 disc;
      void main(){
        disc=(uv*2.-1.)*.675;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 color;
      uniform float flight;
      uniform float size;
      varying vec2 disc;
      void main(){
        float r=length(disc)/size;
        float aa=clamp(fwidth(r)*.85,.006,.047);
        float band=1.-smoothstep(.021-aa,.021+aa,abs(r-.487));
        float edge=1.-smoothstep(.031-aa,.031+aa,abs(r-.487));
        float shade=(1.-smoothstep(.05,.5+flight*.09,r))*.52;
        vec3 c=mix(vec3(.012,.035,.085),color+vec3(.018),band);
        gl_FragColor=vec4(c,max(.77*edge*(1.-flight),shade*(1.-.71*flight)));
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  function place(p,actor) {
    const ground=elevation(p.x,p.z);
    const height=p.grounded?p.y:surface(p.x,p.z,p.y+.04);
    const box=height>ground+.115;
    const above=box?.076:.031;
    const airborne=Math.max(0,p.y-height);
    material.uniforms.flight.value=clamp(airborne*1.6,0,1);
    material.uniforms.size.value=p.diving?.72:1.;
    const dx=(elevation(p.x+.19,p.z)-elevation(p.x-.19,p.z))/.38;
    const dz=(elevation(p.x,p.z+.19)-elevation(p.x,p.z-.19))/.38;
    if(!box && p.grounded && !p.diving)actor.followSlope(dx,dz);
    for(let i=0;i<pos.count;i++) {
      const y=box?height:elevation(p.x+pos.getX(i),p.z+pos.getZ(i));
      pos.setY(i,y-p.y+above);
    }
    pos.needsUpdate=true;
  }
  return {mesh,place};
}

function avatar(id, localId) {
  const team = id<2?0:1;
  const group = new T.Group(), actor = new Mochi(team);
  actor.root.scale.setScalar(.715);
  group.add(actor.root);
  const foot=footprint(team);
  group.add(foot.mesh);
  const swimmer = new T.Group();
  const drops = new Toys();
  drops.add('ball',PALETTE[team],0,.105,0,.79,.32,1.04);
  for(const side of [-1,1])drops.add('cone',PALETTE[team],.19*side,.27,0,.22,.23,.24);
  swimmer.add(drops.build(false));
  group.add(swimmer);
  const friend=(localId<2)===(id<2);
  const tag=id===localId?null:runnerLabel(friend?'なかま':'ライバル', PALETTE[team]);
  if(tag){ tag.position.y=2.10;group.add(tag); }
  const shield=bubbleShield(team);
  shield.position.y=.88;
  group.add(shield);
  return {group,actor,foot,swimmer,tag,shield,wake:0};
}

export class Pier {
  constructor(display,localId,players) {
    this.display=display;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(58,1,.06,220);
    this.scenery=addCoast(this.scene,false);
    this.sun=lighting(this.scene,false);
    this.scenery.setTime(stage);
    this.sun.setTime(stage);
    this.transfer=courtFloor(this.scene);
    this.playerView=new T.Vector3();
    this.splashes=new Splashes(this.scene);
    const cutAway=props(this.scene,this.playerView,this.splashes);
    this.foreground=new Map();
    this.lagoon=addLagoon(this.scene);
    this.localId=localId;
    this.runners=[0,1,2,3].map(id=>avatar(id,localId));
    this.runners.forEach((r,id)=>{
      this.scene.add(r.group);
      r.actor.setGun(players?.[id]?.gun||0);
      r.actor.setHat(players?.[id]?.hat||0);
      if(id!==localId)r.actor.root.traverse(node=>{
        if(!node.isMesh||!node.material.isMeshStandardMaterial)return;
        if(!this.foreground.has(node.material)){
          const copy=node.material.clone();
          const surface=node.material.onBeforeCompile;
          const key=node.material.customProgramCacheKey();
          copy.onBeforeCompile=(shader,renderer)=>{
            surface(shader,renderer);
            cutAway(shader);
          };
          copy.customProgramCacheKey=()=>key+'/occluder';
          this.foreground.set(node.material,copy);
        }
        node.material=this.foreground.get(node.material);
      });
    });
    this.spots=[];
    this.ripples=new FoamRings(this.scene);
    this.bombs=new Bombs(this.scene);
    const liquid=new T.MeshStandardMaterial({roughness:.23});
    liquid.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 view=normalize(vViewPosition);
        float fade=pow(1.-max(0.,dot(normal,view)),2.5);
        float spot=smoothstep(.88,.965,dot(normal,normalize(vec3(-.44,.67,.61))));
        float dotLight=smoothstep(.978,.993,dot(normal,normalize(vec3(.18,.69,.73))));
        outgoingLight+=vec3(.91,.98,1.)*(fade*.26+spot*.73+dotLight*.95);
        outgoingLight+=diffuseColor.rgb*.22;
        #include <opaque_fragment>
      `);
    };
    this.drops=new T.InstancedMesh(new T.SphereGeometry(1,11,8),liquid,585);
    this.drops.frustumCulled=false;
    this.drops.count=0;
    this.drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.scene.add(this.drops);
    this.matrix=new T.Object3D();
    this.tint=new T.Color();
    this.aim=new T.Vector3();
    this.follow=new T.Vector3();
    this.yaw=0;
    this.first=true;
    this.still=matchMedia("(prefers-reduced-motion: reduce)");
    this.resize();
  }

  resize() {
    this.display.resize();
    const {w,h}=this.display.size;
    this.camera.aspect=w/h;
    this.camera.fov=w/h<.9?69:56;
    this.camera.updateProjectionMatrix();
  }

  effect(event) {
    const actor=this.runners[event.id]?.actor;
    if(event.type==='fire') { if(actor)actor.kick=1;return; }
    if(event.type==='blast'||event.type==='splash')this.splashes.burst(event);
    if(event.type==='blast') {
      this.ripples.emit(event.x,event.z,event.team,3.63,.39);
      this.ripples.emit(event.x,event.z,event.team,2.85,.48,true);
    }
    if(event.type==='spawn'||event.type==='pop')this.ripples.emit(event.x,event.z,event.team,1.82,.41);
    if(event.type==='rush')this.ripples.emit(event.x,event.z,event.team,2.1,.56);
    if(event.type==='spring')this.ripples.emit(event.x,event.z,event.team,1.72,.34);
    const size={pop:32,splash:5,blast:44,hit:9,spawn:14,rush:28,spring:17}[event.type]||0;
    for(let i=0;i<size && this.spots.length<350;i++) {
      const a=Math.random()*TAU, wide=size>20;
      const v=(.9+Math.random()*2.1)*(wide?2.45:1);
      const life=.21+Math.random()*(wide?.47:.19);
      this.spots.push({x:event.x,y:event.y,z:event.z,team:event.team,life,max:life,
        dx:Math.sin(a)*v,dz:Math.cos(a)*v,dy:1+Math.random()*(wide?5.5:2.6),
        r:(.04+Math.random()*.087)*(wide?1.47:1)});
    }
  }

  placeCamera(me, aim, dt, time) {
    const camera=this.camera;
    const x=me.x, z=me.z;
    const heading=aim.yaw, pitch=aim.pitch;
    const fx=Math.sin(heading), fz=-Math.cos(heading);
    const focusY=me.y+(me.diving?.76:1.02);
    const target=this.aim.set(x,focusY,z);
    if (this.first || this.follow.distanceTo(target)>5) {
      this.follow.copy(target);
      this.first=false;
    } else this.follow.lerp(target,1-Math.exp(-dt*21));
    this.follow.x=x;this.follow.z=z;
    const distance=camera.aspect<.85?5.95:5.46;
    const vertical=clamp(.43-pitch*aimScale(me.gun)*.85,.095,1.15);
    const height=distance*Math.sin(vertical),back=distance*Math.cos(vertical);
    // Finish the establishing shot before the last half-second of the
    // countdown. From there the gun trajectory alone determines the view.
    const intro=this.still.matches?0:T.MathUtils.smoothstep(-time,.56,2.78);
    const travelBack=back+intro*3.45,truck=intro*2.24;
    const cx=x-fx*travelBack-fz*truck,cz=z-fz*travelBack+fx*truck;
    camera.position.set(cx,Math.max(elevation(cx,cz)+.52,this.follow.y+height+intro*5.51),cz);
    // Aim at the middle of the actual spray trajectory at its usual combat range.
    const gun=GUNS[me.gun];
    const slope=pitch*aimScale(me.gun);
    const travel=[.282,.249,.285][me.gun];
    const reach=.4+Math.cos(slope)*gun.speed*travel;
    const targetY=this.follow.y-.18+Math.sin(slope)*gun.speed*travel+gun.loft*travel-.5*gun.gravity*travel*travel;
    camera.lookAt(x+fx*(reach+intro*5.),targetY+intro*.56,z+fz*(reach+intro*5.));
    camera.updateMatrixWorld();
    this.playerView.set(x,me.y+(me.diving?.24:.83),z).applyMatrix4(camera.matrixWorldInverse).negate();
  }

  draw(match, aim, now, dt) {
    const time=now*.001, me=match.players[this.localId];
    this.scenery(time);
    this.lagoon(time);
    this.transfer(match.paint,time);
    this.placeCamera(me,aim,dt,match.time);
    for (const p of match.players) {
      const r=this.runners[p.id];
      const ghost=p.dead>0;
      r.group.visible=!ghost||p.dead>.54;
      if(!r.group.visible)continue;
      const yaw=p.id===this.localId?aim.yaw:p.yaw;
      r.group.position.set(p.x,p.y,p.z);
      r.actor.root.visible=!ghost;
      if(r.actor.gun!==p.gun)r.actor.setGun(p.gun);
      r.actor.root.rotation.y=Math.PI-yaw;
      r.actor.kick=Math.max(0,r.actor.kick-dt*8.7);
      r.actor.animate(time+p.id,p);
      r.swimmer.visible=p.diving||ghost;
      r.swimmer.rotation.y=Math.PI-yaw;
      r.shield.visible=ghost||p.shield>0&&match.time>0;
      r.shield.material.uniforms.time.value=time;
      if(ghost) {
        const rise=2.45-p.dead;
        const scale=Math.min(.61,Math.max(.01,p.dead-.54)*1.65);
        r.shield.position.y=.99+rise*1.09;
        r.shield.scale.setScalar(scale);
        r.swimmer.position.y=r.shield.position.y-.19*scale;
        r.swimmer.scale.setScalar(scale*1.4);
      } else {
        r.shield.position.y=.88;r.shield.scale.setScalar(1+.017*Math.sin(8.4*time));
        r.swimmer.position.y=.023*Math.sin(time*16);
        r.swimmer.scale.set(1,1+.086*Math.sin(time*16),1+.1*Math.sin(time*12));
      }
      if(p.diving && time>r.wake){
        r.wake=time+(p.speed>1?.107:.42);
        this.ripples.emit(p.x,p.z,p.team,p.speed>1?.82:.68,.43,true);
      }
      if(p.rush>0&&!ghost&&time>(r.surge||0)){
        r.surge=time+.085;
        if(time>(r.fizz||0)){
          r.fizz=time+.39;
          this.ripples.emit(p.x,p.z,p.team,1.33,.45,true);
        }
        for(let i=0;i<3;i++){
          const a=Math.random()*TAU;
          this.spots.push({x:p.x+Math.sin(a)*.59,y:p.y+.13,z:p.z+Math.cos(a)*.59,team:p.team,
            life:.34,max:.34,dx:.4*Math.sin(a),dy:4+Math.random()*1.9,dz:.4*Math.cos(a),r:.086});
        }
      }
      r.foot.mesh.visible=!ghost;
      if(!ghost)r.foot.place(p,r.actor);
      if(r.tag){
        const view=this.aim.set(p.x,p.y+2.1,p.z).applyMatrix4(this.camera.matrixWorldInverse);
        r.tag.visible=!p.diving&&!ghost&&view.z<-3.6;
      }
    }
    this.ripples.update(dt);
    this.splashes.update(dt);
    let n=0;
    const droplet=(x,y,z,sx,sy,sz,team,yaw=0,pitch=0,foam=0)=>{
      if(n>=this.drops.instanceMatrix.count)return;
      const m=this.matrix;
      m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(-pitch,yaw,0,'YXZ');m.updateMatrix();
      this.drops.setMatrixAt(n,m.matrix);
      this.tint.set(PALETTE[team]);
      if(foam)this.tint.lerp(foamTint,foam);
      this.drops.setColorAt(n++,this.tint);
    };
    this.bombs.begin();
    for(const shot of match.shots) {
      if(shot.bomb)this.bombs.draw(shot,time);
      else {
        const tip=this.runners[shot.owner].actor.nozzle();
        const grip=clamp(1-(GUNS[shot.gun].life-shot.life)/.066,0,1);
        const x=shot.x+(tip.x-shot.x)*grip;
        const y=shot.y+(tip.y-shot.y)*grip;
        const z=shot.z+(tip.z-shot.z)*grip;
        const yaw=Math.atan2(shot.vx,shot.vz);
        const pitch=Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz));
        const length=shot.gun===2?.50:shot.gun===1?.183:.30;
        droplet(x,y,z,.123,.127,length,shot.team,yaw,pitch);
        if(grip<.56){
          const tail=(1-grip)*length/Math.max(.1,Math.hypot(shot.vx,shot.vy,shot.vz));
          for(let j=1;j<=2;j++) {
            const d=(.56+j*.67)*tail;
            const r=j===1?.072:.036;
            droplet(x-shot.vx*d,y-shot.vy*d,z-shot.vz*d,r,r,length*(j===1?.72:.36),
              shot.team,yaw,pitch,j===1?.07:.39);
          }
        }
      }
    }
    for(let i=this.spots.length-1;i>=0;i--) {
      const p=this.spots[i];p.life-=dt;
      if(p.life<=0) { this.spots.splice(i,1);continue; }
      p.dy-=dt*15;p.x+=p.dx*dt;p.y+=p.dy*dt;p.z+=p.dz*dt;
      const r=p.r*p.life/p.max;
      const tall=Math.min(.91,Math.abs(p.dy)*.16);
      droplet(p.x,p.y,p.z,r,r*(1.05+tall),r,p.team,0,0,i%6===1?.38:0);
    }
    this.drops.count=n;
    this.drops.instanceMatrix.needsUpdate=true;
    if(this.drops.instanceColor)this.drops.instanceColor.needsUpdate=true;
    this.display.draw(this.scene,this.camera);
  }

  dispose() {
    // Mascot geometry and its shared materials live for the lifetime of the application.
    for(const r of this.runners)r.group.remove(r.actor.root);
    for(const material of this.foreground.values())material.dispose();
    this.drops.dispose();
    this.splashes.spray.dispose();
    this.sun.shadow.dispose();
    this.scene.traverse(o=>{
      if(o.geometry && !o.isSprite)o.geometry.dispose();
      if(o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    this.scene.clear();
  }
}
