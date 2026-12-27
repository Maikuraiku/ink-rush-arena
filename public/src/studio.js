import * as T from '../vendor/three.module.js';
import { addCoast, lighting, Toys } from './scenery.js';
import { Mochi, loadMochi } from './toy.js';
import { clamp } from './court.js';

export class Display {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({canvas, alpha:false, antialias:true, powerPreference:'high-performance'});
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.info.autoReset = true;
    this.size = { w:0, h:0, dpr:1 };
    this.quality = 1;
    this.renderTime = 0;
    this.samples = 0;
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if(!w||!h)return;
    const dpr = Math.max(.6, Math.min(devicePixelRatio, 1.65, Math.sqrt(2280000 / (w*h))) * this.quality);
    if (w === this.size.w && h === this.size.h && this.size.dpr === dpr) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.size = {w,h,dpr};
  }
  sample(dt) {
    if (dt > 4 || dt <= 0) return;
    this.samples++;
    this.renderTime += dt;
    if (this.samples < 16 && this.renderTime<1.6) return;
    const average=this.renderTime/this.samples;
    if (average>.036 && this.quality>.6) {
      this.quality = Math.max(.6, this.quality - (average>.075?.26:.126));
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
  draw(scene, camera) { this.renderer.render(scene, camera); }
}

function pedestal() {
  const toy = new Toys();
  const colors = ['#163b68','#19bdbd','#fff7d9','#ffbc5e','#fff8e9'];
  for (const [i, radius, y, h] of [[0,1.6,-.455,.39],[1,1.65,-.295,.18],[2,1.7,-.20,.088],[3,1.7,-.131,.054],[4,1.69,-.055,.11]]) {
    toy.add('drum',colors[i],0,y,0,radius*2,h,radius*2);
  }
  const plinth = toy.build(true);
  const ring = new T.Mesh(new T.RingGeometry(1.4,1.48,64), new T.MeshBasicMaterial({color:0x66dfda}));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .003;
  plinth.add(ring);
  return plinth;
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
        float edge=pow(1.-abs(norm.z),1.62);
        float shine=smoothstep(.971,.982,dot(norm,normalize(vec3(-.49,.59,.63))));
        float tiny=smoothstep(.994,.997,dot(norm,normalize(vec3(-.18,.75,.69))));
        vec3 soap=mix(vec3(.12,.92,.88),vec3(1.,.5,.77),1.-smoothstep(-.83,.06,norm.y));
        vec3 c=mix(soap,vec3(1.),clamp(shine+tiny+edge*.73,0.,1.));
        gl_FragColor=vec4(c,clamp(.105+edge+shine+tiny,0.,.98));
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
  scene.add(pedestal(), actor.root);
  const bubbles = new T.InstancedMesh(new T.SphereGeometry(1,20,14),bubbleMaterial(),12);
  bubbles.frustumCulled=false;
  const transform=new T.Object3D();
  scene.add(bubbles);
  let yaw = -.34, target = -.34, action = -100, last = 0, dressing=false;
  function resize() {
    display.resize();
    const {w,h}=display.size;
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
  }
  resize();
  return {
    resize,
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
      updateCoast(time);
      yaw += (target-yaw)*(1-Math.exp(-dt*11));
      const hop = clamp((time-action)*1.9, 0,1);
      actor.root.rotation.y = yaw + Math.sin(time*.88)*.065;
      actor.bounce = Math.sin(hop*Math.PI)*(dressing?.078:actor.hat?.12:.22);
      actor.animate(time, {idle:true});
      for (let i=0;i<bubbles.count;i++) {
        const side=i%2?1:-1;
        const x=side*(1.24+(i%5)*.33)+.11*Math.sin(time*.72+i);
        const y=(time*(.13+i%3*.025)+i*1.612)%5.6-1.45;
        const radius=.052+(i*13%7)*.028;
        transform.position.set(x,y,-.54-(i%4)*.39);
        transform.scale.setScalar(radius);
        transform.updateMatrix();
        bubbles.setMatrixAt(i,transform.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
      display.draw(scene,camera);
    }
  };
}
