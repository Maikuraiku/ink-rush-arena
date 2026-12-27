import { PALETTE, COURTS, WIDTH, LENGTH, COLS, ROWS, CELLS, elevation, covers, clamp, springs, stage, decks, upperAt } from './court.js';
import { BOMB_RELOAD,RUSH_TIME } from './match.js';
import { sound } from './effects.js';
import { GUNS } from './gear.js';

const $=id=>document.getElementById(id);

export class Hud {
  constructor(id, touch) {
    this.id=id;
    this.touch=touch;
    this.map=$('map');
    this.ctx=this.map.getContext('2d');
    this.floor=document.createElement('canvas');
    this.floor.width=COLS;
    this.floor.height=ROWS;
    this.tiles=this.floor.getContext('2d');
    this.pixels=this.tiles.createImageData(COLS,ROWS);
    this.fills=[[53,71,83],[16,213,193],[255,85,123]];
    this.relief=new Uint8Array(COLS*ROWS);
    for(let i=0;i<this.relief.length;i++) {
      const x=((i%COLS+.5)/COLS-.5)*WIDTH;
      const z=((Math.floor(i/COLS)+.5)/ROWS-.5)*LENGTH;
      this.relief[i]=Math.round(elevation(x,z)*16);
    }
    this.saved=-1;
    this.nextMap=0;
    this.lastCount=null;
    this.still=matchMedia('(prefers-reduced-motion: reduce)');
    $('shout').dataset.stage=COURTS[stage];
    this.lastSec=-1;
    this.hitUntil=0;
    this.hurtUntil=0;
    this.tipUntil=0;
    this.instructions=touch?'左で移動　右で視点操作　照準ボタンで連射':'マウスで狙い、左クリックで連射';
    $('game').classList.toggle('touch',touch);
    $('game').classList.toggle('second',id>=2);
    $('shout').hidden=$('toast').hidden=true;
    $('danger').hidden=true;
  }
  hit(now) { this.hitUntil=now+155; }
  hurt(source,now) {
    if(![0,1,2,3].includes(source))return;
    this.threat=source;
    this.hurtUntil=now+910;
  }
  notify(text, now, duration=1400) {
    $('toast').hidden=false;
    $('toast').textContent=text;
    this.tipUntil=now+duration;
  }
  drawMap(match,now) {
    if(this.nextMap>now&&!match.finished)return;
    this.nextMap=now+107;
    const me=match.players[this.id];
    const upper=upperAt(me.x,me.z,me.y);
    if(this.saved!==match.paint.version||this.high!==upper||match.finished) {
      this.high=upper;
      this.saved=match.paint.version;
      const data=this.pixels.data, grid=match.paint.grid;
      const levels=match.paint.layout.levels;
      for(let i=0;i<CELLS;i++){
        const height=levels[i+CELLS],low=grid[i],high=grid[i+CELLS];
        // Solid slopes have a single surface. On overlaps show the local
        // level, with fine hatching to represent the other route.
        const both=height>=0&&levels[i]>=0;
        const stripe=(i%COLS+Math.floor(i/COLS))%5;
        const focus=both?(match.finished?stripe<3:(upper?stripe!==0:stripe===0)):height>=0;
        const owner=focus?high:low;
        const rgb=this.fills[owner],j=i*4;
        const hill=owner?0:focus?28+Math.round(height*8):this.relief[i];
        data[j]=rgb[0]+hill;data[j+1]=rgb[1]+hill;data[j+2]=rgb[2]+hill;data[j+3]=255;
      }
      this.tiles.putImageData(this.pixels,0,0);
    }
    const g=this.ctx, w=this.map.width,h=this.map.height;
    g.save();g.translate(w/2,h/2);
    if(this.id>=2)g.rotate(Math.PI);
    g.drawImage(this.floor,-w/2,-h/2,w,h);
    g.scale(w/WIDTH,h/LENGTH);
    g.lineWidth=.13;
    g.strokeStyle='#ffda86';
    for(const b of decks)g.strokeRect(b.x-b.w*.5,b.z-b.d*.5,b.w,b.d);
    g.strokeStyle='#12212a';
    for(const b of covers) {
      g.globalAlpha=b.upper===upper?.96:.61;
      g.fillStyle=b.h<1?'#a3adb1':'#cfdae0';
      g.fillRect(b.x-b.w*.5,b.z-b.d*.5,b.w,b.d);
      g.strokeRect(b.x-b.w*.5,b.z-b.d*.5,b.w,b.d);
    }
    g.globalAlpha=1;
    if(!match.finished)for(const pad of springs){
      g.fillStyle='#ffcf3b';g.strokeStyle='#2a2320';g.lineWidth=.25;
      g.beginPath();g.arc(pad.x,pad.z,.89,0,Math.PI*2);g.fill();g.stroke();
    }
    if(!match.finished)for(const p of match.players) {
      if(p.dead>0||(p.diving&&p.team!==me.team))continue;
      g.save();g.translate(p.x,p.z);g.rotate(p.yaw);
      g.beginPath();
      if(p.id===this.id) {
        g.moveTo(0,-2.2);g.lineTo(1.53,1.39);g.lineTo(0,.87);g.lineTo(-1.53,1.39);g.closePath();
      } else g.arc(0,0,1.04,0,Math.PI*2);
      g.fillStyle=p.id===this.id?'#fffbe7':PALETTE[p.team];g.fill();
      g.strokeStyle='#142d4a';g.lineWidth=.47;g.stroke();
      g.restore();
    }
    g.restore();
  }

  draw(match, now) {
    const me=match.players[this.id];
    const seconds=match.remaining;
    if(seconds!==this.lastSec) {
      this.lastSec=seconds;
      $('clock').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      $('clock').classList.toggle('last',seconds<=10);
      if(seconds===30){
        this.notify('ラスト30秒！',now,1450);
        if(!this.still.matches)$('clock').animate([{scale:'1.24',color:'#ffe36a'},{scale:'1'}],{duration:590});
      }
      if(seconds>0&&seconds<=5)sound.play('tick');
    }
    this.drawMap(match,now);
    for(const team of [0,1]) {
      const prefix=team?'peach':'mint';
      const percent=match.paint.percent(team).toFixed(1)+'%';
      if($(prefix+'-score').textContent!==percent) {
        $(prefix+'-score').textContent=percent;
        $(prefix+'-line').style.width=percent;
      }
    }
    $('hp').style.transform='scaleX('+clamp(me.hp/100,0,1)+')';
    $('ink').style.transform='scaleX('+clamp(me.ink/100,0,1)+')';
    $('hit-edge').style.opacity=String(Math.min(1,me.hurt*.93));
    const danger=$('danger');
    danger.hidden=me.dead>0||now>=this.hurtUntil;
    if(!danger.hidden) {
      const opp=match.players[this.threat];
      const direction=Math.atan2(opp.x-me.x,me.z-opp.z)-me.yaw;
      danger.style.transform='translate(-50%,-50%) rotate('+direction+'rad)';
      danger.style.opacity=String(Math.min(1,(this.hurtUntil-now)*.003));
    }
    $('bomb-ready').textContent=me.cooldown>0?Math.ceil(me.cooldown)+'s':'ボム';
    $('bomb').style.setProperty('--ready',(1-me.cooldown/BOMB_RELOAD)*360+'deg');
    $('bomb').classList.toggle('reloading',me.cooldown>0);
    const charged=me.charge>=100,active=me.rush>0;
    if(charged&&!this.charged&&me.dead<=0){
      this.notify(this.touch?'雷マークでソーダラッシュ！':this.pad?'Y でソーダラッシュ！':'E でソーダラッシュ！',now,1790);
      sound.play('refill');
    }
    this.charged=charged;
    $('rush').classList.toggle('charged',charged);
    $('rush').classList.toggle('active',active);
    $('rush').style.setProperty('--charge',360*(active?me.rush/RUSH_TIME:me.charge/100)+'deg');
    $('rush-ready').textContent=active?Math.ceil(me.rush)+'s':charged?'MAX':Math.floor(me.charge)+'%';
    $('ink-amount').textContent=active?'∞':Math.round(me.ink)+'%';
    $('reticle').hidden=me.diving||me.dead>0||match.time<0;
    $('reticle').classList.toggle('empty',me.ink<GUNS[me.gun].cost);
    $('reticle').classList.toggle('tagged',now<this.hitUntil);
    $('reticle').classList.toggle('wide',me.gun===1);
    $('reticle').classList.toggle('jet',me.gun===2);
    const countdown=Math.ceil(-match.time);
    let text='';
    if(match.time<0) {
      text=String(Math.max(1,countdown));
      if(countdown!==this.lastCount){
        sound.play('tick');this.lastCount=countdown;
      }
    } else if(match.time<.75) {
      text='GO!';
      if(this.lastCount!==0) {
        sound.play('go');this.lastCount=0;
        this.notify(stage===2?'星で空中デッキへ！ 潜ると通過できます':stage===1?'左右の坂から橋へ！ 隣の橋にはジャンプで移動':this.pad?'右スティックで狙い、RT 長押しで連射':this.instructions,now,3000);
      }
    } else if(me.dead>0)text='復活まで '+Math.ceil(me.dead);
    $('shout').hidden=!text;
    if(text!==$('shout').textContent) {
      $('shout').textContent=text;
      $('shout').classList.toggle('respawn',me.dead>0);
      $('shout').classList.toggle('opening',match.time<0);
      if(text&&!me.dead&&!this.still.matches) {
        $('shout').animate([{scale:'.71',rotate:'-7deg'},{scale:'1.09',rotate:'2deg'},{scale:'1',rotate:'0deg'}],
          {duration:275,easing:'ease-out'});
      }
    }
    if(me.ink<Math.max(6,GUNS[me.gun].cost) && me.dead<=0 && !me.diving) {
      this.notify(this.touch?'自分の色でしずくボタンを長押し':this.pad?'自分の色で LT を長押ししてインク補充':'自分の色で Shift を長押ししてインク補充',now,450);
    }
    if(now>=this.tipUntil || me.dead>0)$('toast').hidden=true;
  }
}
