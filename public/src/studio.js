import * as T from '../vendor/three.module.js';
import { addCoast, lighting, Toys } from './scenery.js';
import { Mochi, loadMochi } from './toy.js';
import { clamp } from './court.js';
import { podium } from './podium.js';
import { Lens } from './lens.js';

export class Display {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({canvas, alpha:false, antialias:true, powerPreference:'high-performance'});
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.touch=matchMedia('(pointer:coarse)').matches;
    this.preset=0;
    this.lens=null;
    this.autoLite=false;
    this.size = { w:0, h:0, dpr:1 };
    this.quality = 1;
    this.renderTime = 0;
    this.samples = 0;
    this.resize();
  }
  setGraphics(value) {
    const preset=value===1||value===2?value:0;
    if(preset===this.preset)return;
    this.preset=preset;
    this.quality=1;
    this.good=this.samples=this.renderTime=0;
    this.autoLite=false;
    this.renderer.shadowMap.enabled=preset!==2;
    if(preset===2 || (!preset&&this.touch)){
      this.lens?.dispose();
      this.lens=null;
    }
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if(!w||!h)return;
    const high=this.preset===1, lite=this.preset===2;
    const limit=high?3200000:lite?1120000:2280000;
    const pixels=high?Math.max(devicePixelRatio,1.2):devicePixelRatio;
    const dpr = Math.max(.55,Math.min(pixels,lite?1:high?2:1.65,Math.sqrt(limit/(w*h)))*this.quality);
    if (w === this.size.w && h === this.size.h && this.size.dpr === dpr) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.size = {w,h,dpr};
  }
  sample(dt) {
    if (dt > .35 || dt <= 0) return;
    this.samples++;
    this.renderTime += dt;
    if (this.samples < 16 && this.renderTime<1.6) return;
    const average=this.renderTime/this.samples;
    const minimum=this.preset===1?.84:.60;
    if (average>.036 && this.quality>minimum) {
      this.quality = Math.max(minimum,this.quality - (average>.075?.26:.126));
      if(!this.preset && this.quality<.77)this.autoLite=true;
      this.resize();
    } else if(average<.0195&&this.quality<1) {
      if((this.good=(this.good||0)+1)>=12){
        this.good=0;
        this.quality=Math.min(1,this.quality+.075);
      }
      this.resize();
    }else this.good=0;
    this.samples = this.renderTime = 0;
  }
  draw(scene,camera) {
    this.renderer.info.reset();
    const effects=this.preset===1 || (!this.preset && !this.touch && (scene.userData.lobby || !this.autoLite));
    if(effects) {
      this.lens??=new Lens(this.renderer);
      this.lens.draw(scene,camera);
    } else {
      this.renderer.render(scene,camera);
    }
  }
}

function carouselPaint() {
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=1024;
  const c=sheet.getContext('2d');
  c.translate(512,512);
  const circle=(r,paint,start=0,end=Math.PI*2,width=0)=>{
    c.beginPath();c.arc(0,0,r,start,end);
    if(width){c.strokeStyle=paint;c.lineWidth=width;c.stroke();}
    else {c.fillStyle=paint;c.fill();}
  };
  const floor=c.createRadialGradient(-73,-110,82,0,0,514);
  floor.addColorStop(0,'#fff9e5');floor.addColorStop(.68,'#ffe8b7');
  floor.addColorStop(1,'#ffba62');
  circle(521,floor);
  circle(501,'#fff9db');
  circle(485,'#0ab5b8');
  circle(461,'#65ecda');
  circle(446,'#fff9dd');
  circle(428,'#f1ce87');
  circle(424,floor);
  const tau=Math.PI*2;
  c.lineCap='round';
  for(let i=0;i<48;i++) {
    const a=i*tau/48;
    if(i%6!==0)circle(468,'#e8fff6',a-.027,a+.027,8);
    if(i%6===0) {
      c.save();c.rotate(a);c.translate(0,463);
      circle(31,'#179ea5');circle(26,'#fff9d8');
      c.fillStyle='#ffad23';c.beginPath();
      for(let k=0;k<10;k++) {
        const r=k%2===0?21:10;
        c.lineTo(r*Math.sin(k*Math.PI/5),-r*Math.cos(k*Math.PI/5));
      }
      c.fill();c.restore();
    }
    if(i%6!==0 && i%6!==1)circle(398,'#fff9dc',a-.023,a+.023,6);
    if(i%6===1)circle(398,'#fff9dc',a-.201,a-.057,6);
  }
  circle(359,'#fffaf0',0,tau,4);
  circle(348,'#fffaf0',0,tau,2);
  const tex=new T.CanvasTexture(sheet);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}

function pedestal() {
  const t=new Toys();
  for (const [color,r,y,h] of [
    ['#203863',1.59,-.474,.38],['#119baa',1.665,-.304,.18],
    ['#ffe780',1.665,-.228,.06],['#ff8635',1.697,-.165,.106],
    ['#fff3bf',1.7,-.09,.088],['#fff1d5',1.653,-.031,.054]
  ]) t.add('disc',color,0,y,0,r*2,h,r*2);
  for(let i=0;i<64;i++) {
    const a=Math.PI*i/32;
    t.add('box',i%4===0?'#fff7bf':'#ffcc50',Math.sin(a)*1.697,-.164,Math.cos(a)*1.697,
      .084,.105,.018,0,a);
  }
  const base=t.build(false);
  base.material.roughness=.38;
  for(const [y,r,thickness,color] of [
    [-.046,1.65,.05,0xfff6db],[-.217,1.673,.035,0xffdc67],[-.393,1.612,.04,0x44d9ca]
  ]) {
    const trim=new T.Mesh(new T.TorusGeometry(r,thickness,9,96),
      new T.MeshStandardMaterial({color,roughness:.31,metalness:.06}));
    trim.rotation.x=-Math.PI/2;trim.position.y=y;base.add(trim);
  }
  const plate=new T.Mesh(new T.CircleGeometry(1.65,96),
    new T.MeshStandardMaterial({map:carouselPaint(),roughness:.61}));
  plate.receiveShadow=true;
  plate.rotation.x=-Math.PI/2;
  base.add(plate);

  const contact=new T.Mesh(new T.PlaneGeometry(2.24,1.74),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{rise:{value:0}},
    vertexShader:`
      varying vec2 sheet;
      void main(){
        sheet=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 sheet;
      uniform float rise;
      void main(){
        vec2 foot=vec2((abs(sheet.x)-.21)*4.4,(sheet.y+.073)*3.25);
        float shoe=1.-smoothstep(.18,1.21,length(foot));
        float base=1.-smoothstep(.0,.94,length(sheet));
        gl_FragColor=vec4(.015,.056,.105,(.20*base+.41*shoe)*exp(-6.*rise));
        #include <colorspace_fragment>
      }`
  }));
  contact.rotation.x=-Math.PI/2;
  contact.position.y=.004;
  base.add(contact);
  return {base, contact, tick(time,yaw,rise) {
    plate.rotation.z=-time*.031;
    contact.rotation.set(-Math.PI/2,yaw,0,'YXZ');
    contact.material.uniforms.rise.value=rise;
  }};
}

function glints() {
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      void main(){
        vec2 p=abs(v);
        float rays=sqrt(p.x*1.13)+sqrt(p.y);
        float spark=1.-smoothstep(.88,1.03,rays);
        float haze=exp(-dot(p,p)*8.);
        gl_FragColor=vec4(mix(vec3(1.,.77,.27),vec3(1.),spark),min(1.,spark+haze*.54));
        #include <colorspace_fragment>
      }`
  });
  const places=[[-1.00,1.73],[-1.24,1.50],[.91,1.88],[1.27,1.44],[.96,.66],
    [-.87,.43],[-1.36,.85],[-2.15,.24],[1.63,1.1],[-3.1,.075],[1.19,.48]];
  const stars=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,places.length);
  stars.frustumCulled=false;
  const transform=new T.Object3D();
  return {stars,update(time,hop){
    for(let i=0;i<places.length;i++){
      const [x,y]=places[i];
      const phase=time*1.87+3.73*i;
      const light=.5+.5*Math.sin(phase);
      const jump=Math.sin(hop*Math.PI);
      const size=(.083+.075*(i%3))*(light**4+.70*jump);
      transform.position.set(x*(1+jump*.10),y+.036*Math.cos(phase)+jump*.17,-.04);
      transform.scale.setScalar(size);
      transform.rotation.z=.29*Math.sin(phase+1.7);
      transform.updateMatrix();
      stars.setMatrixAt(i,transform.matrix);
    }
    stars.instanceMatrix.needsUpdate=true;
  }};
}

function bubbleMaterial() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite:false,
    vertexShader:`
      varying vec3 n;
      void main(){
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      void main(){
        vec3 norm=normalize(n);
        float edge=pow(1.-abs(norm.z),1.45);
        float shine=smoothstep(.969,.978,dot(norm,normalize(vec3(-.49,.59,.63))));
        float tiny=smoothstep(.994,.997,dot(norm,normalize(vec3(-.18,.75,.69))));
        float kiss=smoothstep(.939,.989,dot(norm,normalize(vec3(.50,-.75,.40))));
        float arc=smoothstep(.73,.89,-norm.x*.7+norm.y*.52);
        vec3 rainbow=.53+.47*cos(vec3(.02,2.12,4.20)+norm.z*9.+2.1*norm.y);
        vec3 soap=mix(vec3(.13,.96,1.),vec3(1.,.47,.75),1.-smoothstep(-.83,.06,norm.y));
        vec3 c=mix(soap,rainbow,.52);
        c=mix(c,vec3(1.),clamp(shine+tiny+edge*.88+arc*.44,0.,1.));
        gl_FragColor=vec4(c,clamp(.09+edge+shine+tiny+kiss*.55+arc*.54,0.,.99));
        #include <colorspace_fragment>
      }`
  });
}

export async function studio(display) {
  await loadMochi();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, .058, 220);
  const updateCoast = addCoast(scene,true);
  const light=lighting(scene,true);
  const actor=new Mochi();
  const plinth=pedestal(), glitter=glints();
  scene.add(plinth.base, actor.root, glitter.stars);
  const bubbles = new T.InstancedMesh(new T.SphereGeometry(1,20,14),bubbleMaterial(),12);
  bubbles.frustumCulled=false;
  const transform=new T.Object3D();
  scene.add(bubbles);
  let yaw = -.34, target = -.34, action = -100, last = 0, dressing=false;
  let awards=null, resultsPanel=null;
  function resize() {
    display.resize();
    const {w,h}=display.size;
    if(!w||!h)return;
    if(resultsPanel) {
      // Compose the two winners in the area beside (or above) the scorecard.
      const rect=resultsPanel.getBoundingClientRect();
      const side=rect.left+rect.width*.5>w*.56;
      const width=side?rect.left:w,height=side?h:rect.top;
      const scale=Math.min(Math.max(1,width)/5.30,Math.max(1,height)/3.48);
      const distance=h/(2*scale*Math.tan(Math.PI/10));
      camera.position.set(0,1.14+distance*.155,distance);
      camera.lookAt(0,1.16,0);
      camera.setViewOffset(w,h,Math.round(.5*(w-width)),Math.round(.5*h-.51*height),w,h);
      camera.updateProjectionMatrix();
      updateCoast.refresh();
      return;
    }
    const portrait = matchMedia('(max-width:719px) and (orientation:portrait), (max-aspect-ratio:9/10)').matches;
    const wide = w / h;
    const normal = portrait ? clamp(.42 * wide / .48,.31,h<710?.378:.413) : clamp(wide * .53,.44,.628);
    const ratio = dressing ? (portrait?Math.min(.404,wide*.91):Math.min(.652,wide*.52)):normal*(actor.hat?.946:1);
    const shiftX = portrait ? .5 : clamp(.74 - (wide-1.32)*.018,.69,.755);
    const shiftY = dressing ? (portrait?.265:.52) : (portrait ? (h<710?.488:.477) : .47)+(actor.hat?.015:0);
    const distance = 2.27 / ratio / (2 * Math.tan(18 * Math.PI / 180));
    camera.position.set(0,1.16+distance*.122,distance);
    camera.lookAt(0,1.15,0);
    camera.aspect = wide;
    camera.setViewOffset(w,h,Math.round(w*(.5-shiftX)),Math.round(h*(.5-shiftY)),w,h);
    camera.updateProjectionMatrix();
    updateCoast.refresh();
  }
  resize();
  return {
    resize,
    present(panel,players,stage) {
      resultsPanel=panel;
      if(panel) {
        awards??=podium(scene,plinth.contact);
        awards.setPlayers(players);
      }
      if(awards)awards.group.visible=!!panel;
      plinth.base.scale.set(panel?1.48:1,1,panel?1.24:1);
      plinth.contact.visible=actor.root.visible=!panel;
      glitter.stars.scale.setScalar(panel?1.39:1);
      this.setStage(stage);
      resize();
    },
    dressing(value) { dressing=value;target=-.34+Math.PI*2*Math.round(target/(2*Math.PI));resize(); },
    setHat(value) { if(value!==(actor.hat||0)){actor.setHat(value);action=last;resize();} },
    setGun(value) { if(value!==actor.gun){actor.setGun(value);action=last;} },
    setStage(value) {
      updateCoast.setTime(value);
      light.setTime(value);
    },
    setTeam(value) { actor.setTeam(value); action = last; target = -.36; },
    spin(amount) { target += amount; },
    greet() { action = last; target = -.34 + Math.PI*2*Math.round(target/(Math.PI*2)); },
    draw(time) {
      const dt = clamp(time-last,0,.1);
      last = time;
      updateCoast(time,display.renderer,camera,display.preset===2);
      yaw += (target-yaw)*(1-Math.exp(-dt*11));
      const hop = clamp((time-action)*1.9, 0,1);
      if(resultsPanel)awards.pose(time);
      else {
        actor.root.rotation.y = yaw + Math.sin(time*.88)*.065;
        actor.bounce = Math.sin(hop*Math.PI)*(dressing?.078:actor.hat?.12:.22);
        actor.animate(time, {idle:true});
      }
      plinth.tick(time,actor.root.rotation.y,actor.bounce);
      glitter.update(time,hop);
      for (let i=0;i<bubbles.count;i++) {
        const side=i%2?1:-1;
        const x=side*(1.24+(i%5)*.33)+.11*Math.sin(time*.72+i);
        const y=(time*(.13+i%3*.025)+i*1.612)%5.6-1.45;
        const radius=.052+(i*13%7)*.028;
        transform.position.set(resultsPanel?x*1.42:x,y,-.54-(i%4)*.39);
        transform.scale.setScalar(radius);
        transform.updateMatrix();
        bubbles.setMatrixAt(i,transform.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
      display.draw(scene,camera);
    }
  };
}
