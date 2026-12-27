import * as T from '../vendor/three.module.js';
import { addCoast, lighting, Toys } from './scenery.js';
import { WIDTH, LENGTH, COLS, ROWS, covers, elevation, PALETTE, hash, clamp, stage } from './court.js';
import { Mochi } from './toy.js';
import { GUNS, aimScale } from './gear.js';
import { bubbleShield, FoamRings } from './foam.js';
import { addLagoon } from './lagoon.js';
import { Bombs } from './bombs.js';

const cream = '#fff8de', navy = '#344d6d', lemon = '#ffbd42';
const TAU = Math.PI * 2;

function courtTexture() {
  const c = document.createElement('canvas');
  const unit = 38;
  c.width = WIDTH*unit;
  c.height = LENGTH*unit;
  const g = c.getContext('2d');
  g.scale(unit,unit);
  g.fillStyle='#9eb7c4';
  g.fillRect(0,0,WIDTH,LENGTH);
  const tiles = stage===2?['#666eaa','#727bb2','#7376ac','#7272ac','#686ca0']:
    stage===1?['#c7cde5','#d9d7ed','#d9d9ec','#dbdaec','#c9d3e4']:['#e0dccb','#dedccb','#dedacd','#e4e2d4','#e2e1d4'];
  if(stage===2){g.fillStyle='#4d4788';g.fillRect(0,0,WIDTH,LENGTH);}
  for (let iz=0;iz<LENGTH/2;iz++) for (let ix=0;ix<WIDTH/2;ix++) {
    const x=ix*2,z=iz*2;
    const high=elevation(x-WIDTH/2+1,z-LENGTH/2+1)>.39;
    g.fillStyle=high?['#f9dfac','#ffcfb2','#9687ce'][stage]:tiles[Math.floor(hash(ix,iz)*tiles.length)];
    g.fillRect(x+.017,z+.018,1.967,1.967);
    g.fillStyle=high?'#eac884':'#bdc6c5';
    g.fillRect(x+.13,z+.13,.057,.057);
    g.fillRect(x+1.81,z+1.81,.057,.057);
    g.strokeStyle=stage===2?'#f1cbff5e':'#ffffff8a';g.lineWidth=.035;
    g.strokeRect(x+.044,z+.044,1.91,1.91);
  }
  g.translate(WIDTH/2,LENGTH/2);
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
  // Interpolate a compact two-channel territory mask, then sharpen the boundary.
  // Only changed cells have to be copied from the simulation to the GPU.
  material.onBeforeCompile=shader=>{
    shader.uniforms.inkField={value:field};
    shader.uniforms.mintColor={value:new T.Color(PALETTE[0])};
    shader.uniforms.peachColor={value:new T.Color(PALETTE[1])};
    shader.fragmentShader=`
      uniform sampler2D inkField;
      uniform vec3 mintColor;
      uniform vec3 peachColor;
      float hashPoint(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 units=vec2(${COLS}.0,${ROWS}.0);
      vec2 p=vMapUv*units;
      vec2 flow=vec2(sin(p.y*2.4 + p.x*.42),cos(p.x*2.1 - p.y*.31))*.125;
      vec2 uv=vMapUv + flow/units;
      vec2 mask=texture2D(inkField,uv).rg*.48;
      vec2 dx=vec2(.68/units.x,0.);
      vec2 dz=vec2(0.,.68/units.y);
      mask+=.13*(texture2D(inkField,uv-dx).rg + texture2D(inkField,uv+dx).rg +
                  texture2D(inkField,uv-dz).rg + texture2D(inkField,uv+dz).rg);
      float strength=mask.x+mask.y;
      float aa=max(.035, min(.22,fwidth(strength)*.6));
      float coverage=smoothstep(.40-aa,.40+aa,strength);
      float side=smoothstep(-.043,.043,mask.g-mask.r);
      vec3 wet=mix(mintColor,peachColor,side);
      float border=1.-smoothstep(.42,.67,strength);
      float seam=(1.-smoothstep(0.,.24,abs(mask.g-mask.r)))*.18;
      wet*=vec3(1.-border*.28-seam);
      wet+=vec3(.29,.26,.25)*max(0.,smoothstep(.5,.65,strength)-smoothstep(.65,.77,strength));
      vec2 cell=floor(p*.88);
      float glint=hashPoint(cell);
      vec2 sparkle=fract(p*.88)-vec2(.29+.41*glint,.24+.42*hashPoint(cell+1.));
      float shine=1.-smoothstep(.075,.12,length(sparkle*vec2(.76,1.65)));
      wet+=vec3(.38,.43,.40)*shine*step(.883,glint)*smoothstep(.12,.70,strength);
      diffuseColor.rgb=mix(diffuseColor.rgb,wet,coverage);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.435,coverage);
    `);
  };
  const ground=new T.Mesh(plane,material);
  ground.receiveShadow=true;
  scene.add(ground);
  material.addEventListener('dispose',()=>field.dispose());
  return paint=>{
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

function props(scene,centre) {
  const t=new Toys();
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
  }
  for(const box of covers) {
    const {x,y,z,w,d,h,kind}=box;
    const mid=y+h/2;
    if(kind==='rail') {
      t.add('round',lemon,x,mid,z,w,h,d);
      t.add('round',cream,x,y+h-.047,z,w+.02,.124,d+.02);
      t.add('round',navy,x,y+.104,z,w+.04,.18,d+.04);
      for (const side of [-1,1]) {
        const alongX=w>d, len=alongX?w:d;
        for(let j=-len/2+.30;j<len/2-.1;j+=.55) {
          const u=alongX?j:w*.505*side, v=alongX?d*.505*side:j;
          t.add('box','#b06f4c',x+u,mid+.038,z+v,.175,.42,.046,0,alongX?0:Math.PI/2,-.36);
        }
      }
      continue;
    }
    const shop=kind==='stall';
    const color=stage===2?(shop?'#4b3995':(z>0?'#3385cc':'#ca5393')):
      stage===1?(shop?'#e17baf':(z>0?'#7161c8':'#516bb7')):
      shop?'#8393db':(z>0?'#3db8c1':'#ed7c8c');
    t.add('round',color,x,mid-.06,z,w,h-.13,d);
    t.add('round',navy,x,y+.109,z,w+.05,.21,d+.05);
    t.add('round',cream,x,y+h-.155,z,w+.10,.24,d+.10);
    t.add('round',shop?'#ff986c':color,x,y+h-.018,z,w-.10,.106,d-.10);
    for(const face of [-1,1]) {
      const zz=z+face*(d/2+.012);
      if(shop) {
        t.add('round','#295677',x,mid-.012,zz,w*.78,h*.54,.062);
        const count=Math.floor(w/.43);
        for(let i=0;i<count;i++){
          const px=x+((i+.5)/count-.5)*w*.71;
          t.add('drum', ['#ffca47','#ff6c88','#62e5cd'][i%3],px,mid-.10,zz+face*.038,.22,.46,.155);
          t.add('drum',cream,px,mid+.127,zz+face*.038,.221,.047,.155);
        }
        for(let i=0;i<7;i++)t.add('round',i%2===0?'#ff757e':cream,
          x+((i+.5)/7-.5)*w,y+h-.28,zz+face*.077,w/7+.016,.31,.19);
      } else {
        t.add('round',cream,x,mid,zz,w*.59,h*.33,.05);
        for(let n=-1;n<=1;n++)t.add('drum',n===0?lemon:color,
          x+n*w*.135,mid,zz+face*.043,.155,.053,.155,Math.PI/2);
      }
      const xx=x+face*(w/2+.024);
      t.add('round',cream,xx,mid+.1,z,.081,.22,d*.59);
      t.add('round',navy,xx+face*.035,mid+.1,z,.074,.091,d*.42);
    }
  }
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
  scene.add(fixtures);
  return fixtures.material.onBeforeCompile;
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

function avatar(id, localId) {
  const team = id<2?0:1;
  const group = new T.Group(), actor = new Mochi(team);
  actor.root.scale.setScalar(.715);
  group.add(actor.root);
  const ring = new T.Mesh(new T.RingGeometry(.46,.54,32),new T.MeshBasicMaterial({color:PALETTE[team],depthWrite:false,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.03;
  group.add(ring);
  const shadow = new T.Mesh(new T.CircleGeometry(.45,28),new T.MeshBasicMaterial({color:0x173453,transparent:true,opacity:.21,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.026;
  group.add(shadow);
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
  return {group,actor,ring,shadow,swimmer,tag,shield,wake:0};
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
    const cutAway=props(this.scene,this.playerView);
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
          copy.onBeforeCompile=cutAway;
          this.foreground.set(node.material,copy);
        }
        node.material=this.foreground.get(node.material);
      });
    });
    this.spots=[];
    this.ripples=new FoamRings(this.scene);
    this.bombs=new Bombs(this.scene);
    this.drops=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshStandardMaterial({roughness:.26}),410);
    this.drops.frustumCulled=false;
    this.drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.scene.add(this.drops);
    this.matrix=new T.Object3D();
    this.tint=new T.Color();
    this.aim=new T.Vector3();
    this.follow=new T.Vector3();
    this.yaw=0;
    this.first=true;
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

  placeCamera(me, aim, dt) {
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
    const cx=x-fx*back,cz=z-fz*back;
    camera.position.set(cx,Math.max(elevation(cx,cz)+.52,this.follow.y+height),cz);
    // Aim at the middle of the actual spray trajectory at its usual combat range.
    const gun=GUNS[me.gun];
    const slope=pitch*aimScale(me.gun);
    const travel=[.282,.249,.285][me.gun];
    const reach=.4+Math.cos(slope)*gun.speed*travel;
    const targetY=this.follow.y-.18+Math.sin(slope)*gun.speed*travel+gun.loft*travel-.5*gun.gravity*travel*travel;
    camera.lookAt(x+fx*reach,targetY,z+fz*reach);
    camera.updateMatrixWorld();
    this.playerView.set(x,me.y+(me.diving?.24:.83),z).applyMatrix4(camera.matrixWorldInverse).negate();
  }

  draw(match, aim, now, dt) {
    const time=now*.001, me=match.players[this.localId];
    this.scenery(time);
    this.lagoon(time);
    this.transfer(match.paint);
    this.placeCamera(me,aim,dt);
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
      r.ring.visible=!ghost&&p.grounded;
      r.shadow.visible=!ghost&&p.grounded;
      r.ring.scale.setScalar(p.diving?.76:1);
      if(r.tag){
        const view=this.aim.set(p.x,p.y+2.1,p.z).applyMatrix4(this.camera.matrixWorldInverse);
        r.tag.visible=!p.diving&&!ghost&&view.z<-3.6;
      }
    }
    this.ripples.update(dt);
    let n=0;
    const droplet=(x,y,z,sx,sy,sz,team,yaw=0)=>{
      if(n>=this.drops.instanceMatrix.count)return;
      const m=this.matrix;
      m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(0,yaw,0);m.updateMatrix();
      this.drops.setMatrixAt(n,m.matrix);
      this.drops.setColorAt(n++,this.tint.set(PALETTE[team]));
    };
    this.bombs.begin();
    for(const shot of match.shots) {
      if(shot.bomb)this.bombs.draw(shot,time);
      else {
        const tip=this.runners[shot.owner].actor.nozzle();
        const grip=clamp(1-(GUNS[shot.gun].life-shot.life)/.066,0,1);
        droplet(shot.x+(tip.x-shot.x)*grip,shot.y+(tip.y-shot.y)*grip,shot.z+(tip.z-shot.z)*grip,
          .119,.122,shot.gun===2?.52:shot.gun===1?.175:.291,shot.team,Math.atan2(shot.vx,shot.vz));
      }
    }
    for(let i=this.spots.length-1;i>=0;i--) {
      const p=this.spots[i];p.life-=dt;
      if(p.life<=0) { this.spots.splice(i,1);continue; }
      p.dy-=dt*15;p.x+=p.dx*dt;p.y+=p.dy*dt;p.z+=p.dz*dt;
      const r=p.r*p.life/p.max;
      droplet(p.x,p.y,p.z,r,r*1.23,r,p.team);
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
