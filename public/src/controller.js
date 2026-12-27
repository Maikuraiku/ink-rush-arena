import { clamp } from './court.js';
import { idle } from './match.js';

const $=id=>document.getElementById(id);
const validKeys = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyF','ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight']);
export class Controller {
  constructor(el, yaw, touch, pause) {
    this.el=el;
    this.touch=touch;
    this.sensitivity=1;
    this.pad=null;
    this.padActive=false;
    this.yaw=yaw;
    this.pitch=-.115;
    this.jump=0;
    this.bomb=0;
    this.active=true;
    this.locked=false;
    this.disposed=false;
    this.keys=new Set();
    this.drag=new Map();
    this.abort=new AbortController();
    this.stick=$('stick');
    this.thumb=this.stick.firstElementChild;
    this.reset();
    el.classList.toggle('touch',touch);
    const on=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:this.abort.signal});

    on(window,'keydown',e=>{
      if(!this.active || e.altKey || e.ctrlKey || e.metaKey)return;
      if(e.code==='Escape'){e.preventDefault();if(!e.repeat)pause();return;}
      if(!validKeys.has(e.code))return;
      this.padMode(false);
      e.preventDefault();
      this.keys.add(e.code);
      if(!e.repeat) {
        if(e.code==='Space')this.jump++;
        if(e.code==='KeyQ')this.bomb++;
        if(e.code==='KeyE')this.rush=true;
      }
    });
    on(window,'keyup',e=>this.keys.delete(e.code));
    on(window,'blur',()=>{this.reset();if(this.active)pause();});
    on(document,'pointerlockchange',()=>{
      const was=this.locked;
      this.locked=document.pointerLockElement===el;
      if(was && !this.locked && this.active && !this.disposed)pause();
    });
    on(document,'mousemove',e=>{
      if(!this.active || !this.locked || (Math.abs(e.movementX)+Math.abs(e.movementY)>900))return;
      this.turn(e.movementX,e.movementY,.00275);
    });
    const stopMouse=e=>{if(e.button===0&&e.pointerType!=='touch')this.mouseShoot=false;};
    on(document,'mouseup',stopMouse);
    on(document,'pointerup',stopMouse);
    on(el,'contextmenu',e=>e.preventDefault());

    on(el,'pointerdown',e=>{
      if(!this.active || e.target.closest('#menu'))return;
      this.padMode(false);
      if(e.pointerType!=='touch' && e.pointerType!=='pen') {
        if(this.touch){this.touch=false;el.classList.remove('touch');}
        if(e.target.closest('#bomb')) { this.bomb++;return; }
        if(e.target.closest('#rush')) { this.rush=true;return; }
        if(e.button!==0 && e.button!==2)return;
        e.preventDefault();
        if(e.button===0) this.mouseShoot=this.tapShoot=true;
        if(!this.touch&&!this.locked)this.capture();
        this.drag.set(e.pointerId,{kind:'look',x:e.clientX,y:e.clientY});
        if(!this.locked)el.setPointerCapture?.(e.pointerId);
        return;
      }
      e.preventDefault();
      if(!this.touch){this.touch=true;el.classList.add('touch');}
      const button=e.target.closest('.ability');
      let kind=button?.id;
      if(!kind)kind=e.clientX<el.clientWidth*.44?'stick':'look';
      if(kind==='jump')this.jump++;
      if(kind==='bomb')this.bomb++;
      if(kind==='rush')this.rush=true;
      if(kind==='dive')this.dive=true;
      if(kind==='fire')this.firing=this.tapShoot=true;
      el.setPointerCapture?.(e.pointerId);
      const point={kind,x:e.clientX,y:e.clientY};
      if(kind==='stick') {
        const r=this.stick.getBoundingClientRect();
        if(Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)<r.width*.77) {
          point.x=r.x+r.width/2;point.y=r.y+r.height/2;
        } else {
          this.stick.style.left=(point.x-r.width/2)+'px';
          this.stick.style.top=(point.y-r.height/2)+'px';
        }
        this.moveThumb(point,e);
      }
      this.drag.set(e.pointerId,point);
    });
    on(el,'pointermove',e=>{
      if(!this.active || this.locked)return;
      const point=this.drag.get(e.pointerId);
      if(!point)return;
      if(point.kind==='stick'){this.moveThumb(point,e);return;}
      if(point.kind==='look' || point.kind==='fire') {
        const factor=e.pointerType==='mouse'?.006:clamp(3.8/Math.min(el.clientWidth,el.clientHeight),.006,.0105);
        this.turn(e.clientX-point.x,e.clientY-point.y,factor);
        point.x=e.clientX;point.y=e.clientY;
      }
    });
    const release=e=>{
      const point=this.drag.get(e.pointerId);
      if(!point)return;
      this.drag.delete(e.pointerId);
      if(point.kind==='stick')this.centerThumb();
      if(point.kind==='dive')this.dive=false;
      if(point.kind==='fire')this.firing=false;
      if(e.pointerType==='mouse' && e.type!=='lostpointercapture')this.mouseShoot=false;
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])on(el,name,release);
  }
  padMode(active) {
    if(active===this.padActive)return;
    this.padActive=active;
    if(active&&this.touch){this.touch=false;this.el.classList.remove('touch');}
    this.el.classList.toggle('pad',active);
    $('bomb-key').textContent=active?'RB':'Q';
    $('rush-key').textContent=active?'Y':'E';
  }
  setPad(pad) {
    this.pad=pad;
    if(!pad){this.padMode(false);return;}
    if(!pad.active||!this.active)return;
    this.padMode(true);
    if(pad.jump)this.jump++;
    if(pad.bomb)this.bomb++;
    if(pad.rush)this.rush=true;
  }
  turn(x,y,sensitivity) {
    sensitivity*=this.sensitivity;
    this.yaw+=x*sensitivity;
    this.pitch=clamp(this.pitch-y*sensitivity*.80,-.83,.50);
  }
  moveThumb(p,e) {
    const reach=this.stick.clientWidth*.355;
    const dx=e.clientX-p.x, dy=e.clientY-p.y;
    const length=Math.max(Math.hypot(dx,dy),reach);
    this.moveX=dx/length;
    this.moveY=dy/length;
    this.thumb.style.transform='translate('+(this.moveX*reach)+'px,'+(this.moveY*reach)+'px)';
  }
  centerThumb() {
    this.moveX=this.moveY=0;
    this.thumb.style.transform='';
    this.stick.style.left=this.stick.style.top='';
  }
  reset() {
    this.pad=null;
    this.keys.clear();this.drag.clear();this.centerThumb();
    this.jump=this.bomb=0;this.rush=false;
    this.mouseShoot=false;this.dive=false;this.firing=false;this.tapShoot=false;
  }
  capture() {
    if(this.touch || !this.active || this.locked || this.padActive || document.body.classList.contains('pad-nav'))return;
    if(!this.el.requestPointerLock || !navigator.userActivation?.isActive)return;
    try { this.el.requestPointerLock()?.catch(()=>{}); } catch {}
  }
  suspend() {
    this.active=false;this.reset();
    if(document.pointerLockElement===this.el)document.exitPointerLock();
  }
  resume() { this.active=true;this.capture(); }
  updateAngles(dt) {
    if(!this.active)return;
    const pressed=key=>Number(this.keys.has(key));
    if(this.padActive&&this.pad) {
      const {yaw,pitch}=this.pad;
      this.yaw+=yaw*(1.48+Math.abs(yaw)*1.99)*dt*this.sensitivity;
      this.pitch-=pitch*(.85+Math.abs(pitch)*1.18)*dt*this.sensitivity;
    }
    this.yaw+=(pressed('ArrowRight')-pressed('ArrowLeft'))*dt*2.76;
    this.pitch=clamp(this.pitch+(pressed('ArrowUp')-pressed('ArrowDown'))*dt*1.63,-.83,.5);
    if(Math.abs(this.yaw)>Math.PI*2)this.yaw=Math.atan2(Math.sin(this.yaw),Math.cos(this.yaw));
  }
  read() {
    if(!this.active)return {...idle(this.yaw),pitch:this.pitch};
    const pressed=key=>Number(this.keys.has(key));
    const right=pressed('KeyD')-pressed('KeyA')+this.moveX+(this.pad?.right||0);
    const forward=pressed('KeyW')-pressed('KeyS')-this.moveY+(this.pad?.forward||0);
    const scale=Math.max(1,Math.hypot(right,forward));
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    return {
      x:(right*cos+forward*sin)/scale,
      z:(right*sin-forward*cos)/scale,
      yaw:this.yaw,pitch:this.pitch,
      jump:this.jump>0,bomb:this.bomb>0,rush:this.rush,
      dive:this.dive||this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||Boolean(this.pad?.dive),
      shoot:this.firing||this.mouseShoot||this.tapShoot||this.keys.has('KeyF')||Boolean(this.pad?.shoot)
    };
  }
  consume() { this.jump=0;this.bomb=0;this.tapShoot=this.rush=false; }
  dispose() {
    this.disposed=true;
    this.suspend();
    this.abort.abort();
    this.padMode(false);
    this.el.classList.remove('touch');
  }
}
