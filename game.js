/* Ink Rush · CHROMA YARD
 * InkGame.start(canvas, { role, onHud, onEnd, onSound, onNetwork })
 * Controller: receive(packet), setDiving(boolean), stop().
 * The host simulates the match. Every wire packet replaces the previous one.
 */
(() => {
  'use strict';

  const W = 1024, H = 608, CELL = 16, COLS = W / CELL, ROWS = H / CELL;
  const DURATION = 90, PAD = 80, RADIUS = 11, TAU = Math.PI * 2;
  const TEAM = [null,
    { ink: '#b4f522', light: '#e7ff8a', shade: '#6c9a16', dark: '#405005', name: 'LIME' },
    { ink: '#fc3eac', light: '#ffb8e2', shade: '#a91b72', dark: '#641143', name: 'PINK' }
  ];
  const runnerSheets = [null, null, null];
  if (window.Image) {
    const assetBase = document.currentScript?.src || document.baseURI;
    for (const team of [1, 2]) {
      const sheet = new Image();
      sheet.decoding = 'async';
      sheet.src = new URL('runner-' + (team === 1 ? 'lime' : 'pink') + '.png', assetBase).href;
      runnerSheets[team] = sheet;
    }
  }
  const barriers = [
    [134, 95, 101, 41, 'case'], [789, 472, 101, 41, 'case'],
    [134, 460, 121, 40, 'kerb'], [769, 108, 121, 40, 'kerb'],
    [294, 186, 43, 117, 'case'], [687, 305, 43, 117, 'case'],
    [355, 378, 122, 44, 'kerb'], [547, 186, 122, 44, 'kerb'],
    [435, 84, 53, 50, 'fan'], [536, 474, 53, 50, 'fan'],
    [471, 284, 82, 40, 'case']
  ].map(([x,y,w,h,kind]) => ({ x,y,w,h,kind }));
  const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
  const lerp = (a,b,t) => a + (b-a)*t;
  const angleMix = (a,b,t) => a + Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
  const round = v => Math.round(v * 10) / 10;
  const length = (x,y) => Math.hypot(x,y);
  const cellIndex = (x,y) => Math.floor(y / CELL)*COLS + Math.floor(x / CELL);
  function noise(a,b=0) {
    let n = Math.imul(a+1,374761393) + Math.imul(b+1,668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function surface(width,height) {
    const el=document.createElement('canvas');
    el.width=width; el.height=height;
    return el;
  }
  function rect(g,x,y,w,h,color) {
    g.fillStyle=color; g.fillRect(x,y,w,h);
  }
  function circle(g,x,y,r,color) {
    g.fillStyle=color; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
  }
  function poly(g,coords,color) {
    g.fillStyle=color; g.beginPath(); g.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2) g.lineTo(coords[i],coords[i+1]);
    g.closePath(); g.fill();
  }
  function line(g,x1,y1,x2,y2,color,width=1) {
    g.strokeStyle=color; g.lineWidth=width; g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke();
  }
  function ring(g,x,y,r,color,width=1) {
    g.strokeStyle=color; g.lineWidth=width; g.beginPath(); g.arc(x,y,r,0,TAU); g.stroke();
  }
  function label(g,text,x,y,size,color,align='center') {
    g.fillStyle=color; g.font='900 '+size+'px "Arial Black", Arial, sans-serif';
    g.textAlign=align; g.textBaseline='middle'; g.fillText(text,x,y);
  }
  function collision(x,y,r=RADIUS) {
    if(x-r<7 || x+r>W-7 || y-r<7 || y+r>H-7) return true;
    return barriers.some(b => {
      const dx=x-clamp(x,b.x,b.x+b.w), dy=y-clamp(y,b.y,b.y+b.h);
      return dx*dx+dy*dy <= r*r;
    });
  }
  function floorArt() {
    const art=surface(W+PAD*2,H+PAD*2), g=art.getContext('2d');
    g.translate(PAD,PAD);
    rect(g,-PAD,-PAD,W+PAD*2,H+PAD*2,'#242c30');
    for(let y=-PAD;y<H+PAD;y+=18) {
      line(g,-PAD,y,W+PAD,y,'#313b3e',2);
      line(g,-PAD,y+2,W+PAD,y+2,'#192025');
    }
    for(let x=-60;x<W+64;x+=100) {
      rect(g,x,-35,55,23,'#384348'); rect(g,x+5,-32,45,3,'#5d686b');
      rect(g,x+28,H+17,56,11,'#10181c');
      for(let i=0;i<4;i++) rect(g,x+i*14+5,H+18,2,9,'#526167');
    }
    rect(g,-9,-10,W+18,H+28,'#131a1e'); rect(g,-7,-8,W+14,H+17,'#687578');
    rect(g,0,0,W,H,'#aeb5b1');
    const slabs=['#aab1ae','#b2b8b4','#aeb5b1','#b6bcb6','#aeb3ae'];
    for(let y=0;y<H;y+=64) for(let x=0;x<W;x+=64) {
      rect(g,x,y,63,63,slabs[Math.floor(noise(x,y)*slabs.length)]);
      rect(g,x,y,63,1,'#c4c8c0');
      rect(g,x,y+63,64,1,'#909995');
      if(noise(y,x)>.36) {
        circle(g,x+5,y+5,1.1,'#798581');
        circle(g,x+58,y+58,.9,'#798581');
      }
    }
    for(let i=0;i<8200;i++) {
      const x=noise(i,11)*W,y=noise(i,12)*H;
      rect(g,x,y,noise(i,14)*2+.5,.7, i%2 ? '#5d676126':'#e5e5d751');
    }
    for(let i=0;i<38;i++) {
      const x=noise(i,91)*W,y=noise(i,92)*H,l=8+noise(i,90)*18;
      line(g,x,y,x+l,y+l*.22,'#67706b49',.9);
      line(g,x+l,y+l*.22,x+l+6,y+l*.15,'#67706b49',.8);
    }
    g.strokeStyle='#e4e4ce'; g.lineWidth=2; g.strokeRect(22,22,W-44,H-44);
    g.save(); g.setLineDash([11,9]); line(g,W/2,22,W/2,H-22,'#d9ddcd',3); g.restore();
    ring(g,W/2,H/2,96,'#dde0cd',2);
    ring(g,W/2,H/2,88,'#959f94',1);
    for(const side of [1,2]) {
      const x=side===1?78:W-78, c=TEAM[side];
      ring(g,x,H/2,61,'#727f79',3); ring(g,x,H/2,53,c.ink,6);
      ring(g,x,H/2,42,'#d2d7ca',2);
      for(let i=0;i<8;i++) {
        const a=i*TAU/8;
        line(g,x+Math.cos(a)*49,H/2+Math.sin(a)*49,x+Math.cos(a)*59,H/2+Math.sin(a)*59,'#333f3c',2);
      }
      label(g,side===1?'L':'P',x,H/2,30,'#6f7d73');
      for(let j=0;j<3;j++) {
        const dx=side===1?1:-1, ax=x+dx*(85+j*20);
        poly(g,[ax,H/2-8,ax+dx*8,H/2,ax,H/2+8,ax+dx*4,H/2+8,ax+dx*12,H/2,ax+dx*4,H/2-8],'#e3e5ca');
      }
    }
    g.save(); g.globalAlpha=.36;
    label(g,'CHROMA  /  YARD',W/2,47,19,'#434e4c');
    label(g,'INK  RUSH',W/2,H-41,22,'#58635e'); g.restore();
    for(let x=16;x<W-12;x+=17) for(const y of [1,H-7])
      poly(g,[x,y,x+8,y,x+4,y+6,x-4,y+6],x%3?'#5b6154':'#c4c979');
    for(let y=24;y<H-16;y+=48) {
      rect(g,-5,y,5,16,'#363f41'); rect(g,W,y,5,16,'#363f41');
    }
    for(const b of barriers) poly(g,[b.x,b.y+4,b.x+b.w,b.y,b.x+b.w+12,b.y+b.h+10,b.x+9,b.y+b.h+10], '#26333348');
    return art;
  }
  function obstacle(g,b) {
    const {x,y,w,h,kind}=b, lift=kind==='kerb'?9:kind==='fan'?15:17;
    const t=y-lift;
    rect(g,x-1,t-1,w+2,h+lift+2,'#3b4547');
    rect(g,x,t,w,h,kind==='case'?'#65777a':kind==='fan'?'#758788':'#d1cec0');
    rect(g,x,t,w,2,kind==='kerb'?'#e4e3d5':'#a6b2ac');
    rect(g,x,t+h,w,lift,kind==='kerb'?'#8b9089':'#45585c');
    rect(g,x,t+h,w,2,kind==='kerb'?'#b5b4a6':'#82908e');
    if(kind==='kerb') {
      g.save(); g.beginPath(); g.rect(x+3,t+h+2,w-6,lift-2); g.clip();
      for(let i=-10;i<w+10;i+=14)
        poly(g,[x+i,t+h,x+i+7,t+h,x+i+1,t+h+lift,x+i-6,t+h+lift],'#434942');
      g.restore();
      rect(g,x+5,t+5,w-10,2,'#a2a79b');
      rect(g,x+w*.34,t+4,2,h-7,'#adb0a5');
      rect(g,x+w*.7,t+4,2,h-7,'#adb0a5');
    } else if(kind==='fan') {
      const cx=x+w/2,cy=t+h/2;
      circle(g,cx,cy,20,'#465354'); circle(g,cx,cy,17,'#303d40');
      for(let i=0;i<5;i++) {
        const a=i/5*TAU;
        poly(g,[cx,cy,cx+Math.cos(a)*16,cy+Math.sin(a)*16,cx+Math.cos(a+.65)*12,cy+Math.sin(a+.65)*12],'#899894');
      }
      for(let r=5;r<20;r+=4) ring(g,cx,cy,r,'#53605f');
      circle(g,cx,cy,3,'#a3aba4');
    } else {
      g.strokeStyle='#384b50'; g.lineWidth=2; g.strokeRect(x+5,t+5,w-10,h-10);
      line(g,x+8,t+8,x+w-8,t+h-8,'#536568',4); line(g,x+w-8,t+8,x+8,t+h-8,'#536568',4);
      for(const px of [x+4,x+w-8]) for(const py of [t+4,t+h-8]) rect(g,px,py,4,4,'#b6bcb0');
      const sw=Math.min(w-15,30);
      rect(g,x+w/2-sw/2,t+h/2-5,sw,10,'#e2da96');
      for(let i=0;i<sw-6;i+=5) rect(g,x+w/2-sw/2+3+i,t+h/2-2,2,4,'#52594f');
      for(const px of [x+7,x+w-14]) rect(g,px,t+h+4,7,6,'#293b41');
    }
  }
  function start(canvas,options={}) {
    const g=canvas.getContext('2d'), base=floorArt(), paint=surface(W,H), pg=paint.getContext('2d');
    const role=options.role || 'solo', localId=role==='guest'?2:0;
    const sound=name=>options.onSound?.(name), send=packet=>options.onNetwork?.(packet);
    const grid=new Uint8Array(COLS*ROWS), blocked=new Uint8Array(grid.length), scores=[0,0,0];
    let paintable=0, dirty=null, elapsed=0, remaining=DURATION, finished=false, stopped=false;
    let lastHostSeq=-1,lastInputSeq=-1,inputSeq=0,hostSeq=0,lastNet=0,lastHud=0;
    let lastInputTime=0,lastSecond=DURATION,shotId=0,roundStart=performance.now(),touchDive=false;
    let localBlocked=false,soloPausedAt=null,firstFinalSeq=null,finalAck=false;
    const deliveryListeners=new Set();
    let pointer=null, pointerHeld=false, hasMouseAim=false, lastFrame=roundStart, raf=0, backgroundTimer=null;
    let screenW=0,screenH=0,scale=1,offsetX=0,offsetY=0,camX=W/2,camY=H/2,shake=0;
    let particles=[], shots=[], remoteInput=null, stickMove=null,stickAim=null;
    const keys=new Set(), listeners=[], actors=[], seenShot=new Set(), inputHistory=[];
    let correctionX=0,correctionY=0;
    for(let i=0;i<grid.length;i++) {
      const x=(i%COLS+.5)*CELL,y=(Math.floor(i/COLS)+.5)*CELL;
      blocked[i]=collision(x,y,.1)?1:0; if(!blocked[i]) paintable++;
    }
    function spawn(i) {
      const team=i<2?1:2;
      return {id:i,team,x:team===1?76:W-76,y:H/2+(i%2?29:-29),a:team===1?0:Math.PI,
        hp:3,ink:100,dead:0,shield:1.2,cd:0,dive:false,moving:false,
        tx:null,ty:null,ta:0,brain:null,wake:0,route:[],replan:0,focus:0,flash:0,step:0};
    }
    for(let i=0;i<4;i++) actors.push(spawn(i));
    function mark(x,y) {
      if(!dirty) dirty=[x,y,x,y];
      else {
        dirty[0]=Math.min(dirty[0],x); dirty[1]=Math.min(dirty[1],y);
        dirty[2]=Math.max(dirty[2],x); dirty[3]=Math.max(dirty[3],y);
      }
    }
    function setCell(i,team) {
      const old=grid[i]; if(old===team||blocked[i]) return;
      if(old) scores[old]--; if(team) scores[team]++;
      grid[i]=team; mark(i%COLS,Math.floor(i/COLS));
    }
    function splatter(x,y,r,team,seed) {
      const x0=clamp(Math.floor((x-r-5)/CELL),0,COLS-1),x1=clamp(Math.floor((x+r+5)/CELL),0,COLS-1);
      const y0=clamp(Math.floor((y-r-5)/CELL),0,ROWS-1),y1=clamp(Math.floor((y+r+5)/CELL),0,ROWS-1);
      for(let cy=y0;cy<=y1;cy++) for(let cx=x0;cx<=x1;cx++) {
        const i=cy*COLS+cx,dx=(cx+.5)*CELL-x,dy=(cy+.5)*CELL-y;
        if(dx*dx+dy*dy < (r+(noise(i,seed)-.5)*8)**2) setCell(i,team);
      }
    }
    for(const a of actors) splatter(a.x,a.y,36,a.team,8);
    function repaint() {
      if(!dirty) return;
      const x0=Math.max(0,dirty[0]-2),y0=Math.max(0,dirty[1]-2),x1=Math.min(COLS-1,dirty[2]+2),y1=Math.min(ROWS-1,dirty[3]+2);
      pg.save(); pg.beginPath(); pg.rect(x0*CELL,y0*CELL,(x1-x0+1)*CELL,(y1-y0+1)*CELL);
      pg.clip(); pg.clearRect(x0*CELL,y0*CELL,(x1-x0+1)*CELL,(y1-y0+1)*CELL);
      // Rounded puddles join across cell boundaries. The same seed draws on both peers.
      for(let cy=Math.max(0,y0-1);cy<=Math.min(ROWS-1,y1+1);cy++) for(let cx=Math.max(0,x0-1);cx<=Math.min(COLS-1,x1+1);cx++) {
        const i=cy*COLS+cx, t=grid[i]; if(!t) continue;
        const x=(cx+.5)*CELL,y=(cy+.5)*CELL,c=TEAM[t], n=noise(cx,cy);
        const interior=cx>0&&cx<COLS-1&&grid[i-1]===t&&grid[i+1]===t&&grid[i-COLS]===t&&grid[i+COLS]===t;
        if(interior) { rect(pg,x-8,y-8,16,16,c.ink); continue; }
        circle(pg,x+n*2-1,y+noise(i,9)*2-1,9+n*3.7,c.ink);
        if(cx+1<COLS&&grid[i+1]===t) rect(pg,x,y-6,17,12,c.ink);
        if(cy+1<ROWS&&grid[i+COLS]===t) rect(pg,x-6,y,12,17,c.ink);
        if(grid[i-COLS]!==t && n>.44) {
          circle(pg,x-5+n*8,y-14-n*3,1.5+n*1.6,c.ink);
          if(n>.7) circle(pg,x-10,y-4,1.3,c.light);
        }
      }
      for(let cy=y0;cy<=y1;cy++) for(let cx=x0;cx<=x1;cx++) {
        const i=cy*COLS+cx, t=grid[i]; if(!t) continue;
        const n=noise(i,17),x=cx*CELL+7,y=cy*CELL+7;
        if(n>.89) {
          pg.globalAlpha=.52; line(pg,x-2,y+1,x+2,y,TEAM[t].light,1.7); pg.globalAlpha=1;
        } else if(n<.05) circle(pg,x+2,y,1,'#28452a26');
      }
      pg.restore(); dirty=null;
    }
    function packedGrid() {
      let data='';
      for(let i=0;i<grid.length;i+=4) data+=String.fromCharCode(grid[i]|(grid[i+1]<<2)|(grid[i+2]<<4)|(grid[i+3]<<6));
      return btoa(data);
    }
    function syncGrid(data) {
      if(typeof data!=='string'||data.length!==Math.ceil(grid.length/4/3)*4) return;
      let bytes; try {bytes=atob(data);} catch {return;}
      if(bytes.length!==grid.length/4) return;
      for(let i=0;i<grid.length;i++) {
        const color=(bytes.charCodeAt(i>>2) >> ((i%4)*2)) & 3;
        if(color<3 && grid[i]!==color) setCell(i,color);
      }
    }
    function snapshot() {
      return {k:'world',s:++hostSeq,t:Math.max(0,Math.ceil(remaining*10)/10),end:finished,g:packedGrid(),
        ack:lastInputSeq,held:Math.round(clamp(performance.now()-lastInputTime,0,800)),
        a:actors.map(a=>[round(a.x),round(a.y),round(a.a*100)/100,a.hp,Math.round(a.ink),round(a.dead),round(a.shield),+a.dive,+a.moving,round(a.flash)]),
        b:shots.map(b=>[b.id,b.t,round(b.x),round(b.y),round(b.vx),round(b.vy),round(b.life)])};
    }
    function state() {
      const a=actors[localId];
      return {remaining:Math.max(0,Math.ceil(remaining)),lime:round(scores[1]/paintable*100),
        pink:round(scores[2]/paintable*100),ink:Math.round(a.ink),team:a.team===1?'lime':'pink',respawn:Math.ceil(a.dead),
        winner:finished?(scores[1]===scores[2]?'draw':scores[1]>scores[2]?'lime':'pink'):null};
    }
    function end() {
      if(finished||stopped) return; finished=true; remaining=0;
      if(role==='host') {
        const packet=snapshot();firstFinalSeq=packet.s;send(packet);
      }
      const result=state(); options.onHud?.(result); sound('end'); options.onEnd?.(result);
    }
    function burst(x,y,t,n,hard=false) {
      for(let i=0;i<n;i++) {
        const a=Math.random()*TAU,sp=(hard?42:18)+Math.random()*(hard?170:70);
        const life=.15+Math.random()*(hard?.48:.18);
        particles.push({x,y,t,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-12,life,max:life,r:1.6+Math.random()*(hard?6:3)});
      }
      if(particles.length>270) particles.splice(0,particles.length-270);
    }
    function receive(packet) {
      if(stopped||!packet||typeof packet!=='object') return;
      if(role==='host'&&packet.k==='result-ack'&&finished&&Number.isSafeInteger(packet.s)&&packet.s>=firstFinalSeq&&packet.s<=hostSeq) {
        finalAck=true;for(const deliver of deliveryListeners) deliver();return;
      }
      if(role==='guest'&&finished&&packet.k==='world'&&packet.end&&Number.isSafeInteger(packet.s)) {
        send({k:'result-ack',s:packet.s});return;
      }
      if(role==='host'&&packet.k==='input'&&Number.isSafeInteger(packet.s)&&packet.s>lastInputSeq) {
        const input=packet.v;
        if(!Array.isArray(input)||input.length!==5||!input.slice(0,3).every(Number.isFinite)) return;
        lastInputSeq=packet.s; lastInputTime=performance.now();
        remoteInput={x:clamp(input[0],-1,1),y:clamp(input[1],-1,1),a:clamp(input[2],-Math.PI,Math.PI),fire:!!input[3],dive:!!input[4]};
        return;
      }
      if(role!=='guest'||finished||packet.k!=='world'||!Number.isSafeInteger(packet.s)||packet.s<=lastHostSeq||
        !Number.isFinite(packet.t)||!Array.isArray(packet.a)||packet.a.length!==4||!Array.isArray(packet.b)) return;
      const first=lastHostSeq<0;
      lastHostSeq=packet.s; remaining=clamp(packet.t,0,DURATION); syncGrid(packet.g);
      for(let i=0;i<4;i++) {
        const p=packet.a[i],a=actors[i];
        if(!Array.isArray(p)||p.length<10||!p.every(Number.isFinite)) continue;
        if(!a.dead && p[5]>0) {burst(a.x,a.y,a.team,20,true); if(i===localId) sound('splat');}
        if(a.dead && p[5]<=0 && i===localId) sound('respawn');
        if(a.hp>p[3] && !p[5] && i===localId) {sound('hit'); shake=3;}
        a.tx=clamp(p[0],0,W); a.ty=clamp(p[1],0,H); a.ta=p[2];
        const reset=first||a.dead>0||p[5]>0||length(a.tx-a.x,a.ty-a.y)>90;
        if(reset) {a.x=a.tx;a.y=a.ty;a.a=a.ta;}
        [a.hp,a.ink,a.dead,a.shield]=p.slice(3,7); a.dive=!!p[7];a.moving=!!p[8];a.flash=p[9];
        if(i===localId) {
          if(reset) {correctionX=0;correctionY=0;}
          else reconcileGuest(a,packet.ack,packet.held);
        }
      }
      shots=packet.b.slice(0,64).filter(b=>Array.isArray(b)&&b.length===7&&b.every(Number.isFinite)&&TEAM[b[1]]).map(b=>{
        if(!seenShot.has(b[0])) {
          seenShot.add(b[0]); if(seenShot.size>512) seenShot.delete(seenShot.values().next().value);
          if(b[1]===actors[localId].team && length(b[2]-actors[localId].x,b[3]-actors[localId].y)<150) sound('shoot');
        }
        return {id:b[0],t:b[1],x:b[2],y:b[3],vx:b[4],vy:b[5],life:b[6]};
      });
      if(packet.end||packet.t<=0) {
        send({k:'result-ack',s:packet.s});end();
      }
    }
    function localInput() {
      const a=actors[localId]; let x=0,y=0;
      if(localBlocked) return {x:0,y:0,a:a.a,fire:false,dive:false};
      if(stickMove) {x=clamp((stickMove.x-stickMove.ox)/34,-1,1);y=clamp((stickMove.y-stickMove.oy)/34,-1,1);}
      if(keys.has('KeyA')||keys.has('ArrowLeft')) x--;
      if(keys.has('KeyD')||keys.has('ArrowRight')) x++;
      if(keys.has('KeyW')||keys.has('ArrowUp')) y--;
      if(keys.has('KeyS')||keys.has('ArrowDown')) y++;
      let angle=a.a;
      if(stickAim) {
        const dx=stickAim.x-stickAim.ox,dy=stickAim.y-stickAim.oy;
        if(length(dx,dy)>3) angle=Math.atan2(dy,dx);
      } else if(pointer&&hasMouseAim) {
        angle=Math.atan2((pointer.y-offsetY)/scale-a.y,(pointer.x-offsetX)/scale-a.x);
      } else if(length(x,y)>.15) angle=Math.atan2(y,x);
      return {x,y,a:angle,fire:pointerHeld||!!stickAim||keys.has('KeyF')||keys.has('KeyJ'),dive:touchDive||keys.has('Space')||keys.has('ShiftLeft')||keys.has('ShiftRight')};
    }
    function advancePosition(actor,input,dt) {
      const terrain=grid[cellIndex(actor.x,actor.y)],d=length(input.x,input.y);
      const speed=input.dive&&terrain===actor.team?210:terrain===3-actor.team?109:145;
      const factor=speed*dt/Math.max(1,d);
      const x=actor.x+input.x*factor,y=actor.y+input.y*factor;
      if(!collision(x,actor.y)) actor.x=x;
      if(!collision(actor.x,y)) actor.y=y;
    }
    function reconcileGuest(a,ack,held) {
      // Replay locally buffered input newer than the pose in the host's snapshot.
      const position={x:a.tx,y:a.ty,team:a.team},now=performance.now();
      const accepted=inputHistory.find(entry=>entry.seq===ack);
      if(accepted&&Number.isFinite(held)) {
        let from=clamp(accepted.time+held,now-500,now),input=accepted.input;
        function advanceTo(to) {
          while(from<to) {
            const step=Math.min(16,to-from);
            advancePosition(position,input,step/1000);from+=step;
          }
        }
        for(const entry of inputHistory) if(entry.seq>ack) {
          advanceTo(entry.time);input=entry.input;
        }
        advanceTo(now);
      }
      correctionX=position.x-a.x;correctionY=position.y-a.y;
    }
    const navSize=32,navW=W/navSize,navH=H/navSize,nav=new Uint8Array(navW*navH);
    for(let i=0;i<nav.length;i++) nav[i]=+!collision((i%navW+.5)*navSize,(Math.floor(i/navW)+.5)*navSize,RADIUS+2);
    function routeFor(a,targetX,targetY) {
      const nearest=(x,y)=>{
        let best=0,dist=Infinity;
        for(let i=0;i<nav.length;i++) if(nav[i]) {
          const d=((i%navW+.5)*navSize-x)**2+((Math.floor(i/navW)+.5)*navSize-y)**2;
          if(d<dist){best=i;dist=d;}
        }
        return best;
      };
      const start=nearest(a.x,a.y),dest=nearest(targetX,targetY),prev=new Int16Array(nav.length).fill(-1),queue=[start];
      prev[start]=start;
      for(let head=0;head<queue.length && prev[dest]<0;head++) {
        const i=queue[head];
        for(const n of [i-1,i+1,i-navW,i+navW]) {
          if(n<0||n>=nav.length||Math.abs(n%navW-i%navW)>1||!nav[n]||prev[n]>=0) continue;
          prev[n]=i; queue.push(n);
        }
      }
      const route=[]; let at=dest;
      while(at!==start&&prev[at]>=0) {route.push([(at%navW+.5)*navSize,(Math.floor(at/navW)+.5)*navSize]);at=prev[at];}
      return route.reverse();
    }
    function clearLine(x,y,tx,ty) {
      const d=length(tx-x,ty-y),steps=Math.ceil(d/13);
      for(let i=1;i<steps;i++) if(collision(lerp(x,tx,i/steps),lerp(y,ty,i/steps),2)) return false;
      return true;
    }
    function botInput(a,dt) {
      a.wake-=dt; a.replan-=dt;
      if(a.wake>0 && a.brain) return a.brain;
      a.wake=.11+Math.random()*.08;
      let target=null,nearest=237;
      for(const enemy of actors) if(enemy.team!==a.team && !enemy.dead && !enemy.shield && !enemy.dive) {
        const d=length(enemy.x-a.x,enemy.y-a.y);
        if(d<nearest&&clearLine(a.x,a.y,enemy.x,enemy.y)) {target=enemy;nearest=d;}
      }
      if(!a.route.length||a.replan<=0) {
        let best=null,value=-Infinity;
        for(let i=0;i<30;i++) {
          const x=36+Math.random()*(W-72),y=36+Math.random()*(H-72);
          if(collision(x,y,18)) continue;
          const d=length(x-a.x,y-a.y),t=grid[cellIndex(x,y)],towards=a.team===1?x/W:1-x/W;
          const v=(t===a.team?-.6:t===0?.65:.95)+towards*.25+Math.random()*.85-Math.abs(d-214)/490;
          if(v>value) {value=v;best={x,y};}
        }
        if(best) a.route=routeFor(a,best.x,best.y);
        a.replan=2.2+Math.random()*1.8;
      }
      while(a.route.length&&length(a.route[0][0]-a.x,a.route[0][1]-a.y)<13) a.route.shift();
      const wp=a.route[0]||[a.x+Math.cos(a.a)*20,a.y+Math.sin(a.a)*20];
      let dx=wp[0]-a.x,dy=wp[1]-a.y;
      if(target && nearest<100 && clearLine(a.x,a.y,a.x+(a.x-target.x)*.3,a.y+(a.y-target.y)*.3)) {
        dx=a.x-target.x;dy=a.y-target.y;
      }
      const d=length(dx,dy)||1,aim=target?Math.atan2(target.y-a.y,target.x-a.x):Math.atan2(dy,dx);
      if(a.ink<13) a.focus=startTime()+1.25;
      const rest=a.focus>startTime();
      a.brain={x:dx/d*.9,y:dy/d*.9,a:aim+Math.sin(elapsed*(target?3.2:4.1)+a.id)*(target?.11:.55),
        fire:!rest && Math.random()>(target?.09:.14),dive:rest};
      return a.brain;
    }
    function startTime() {return performance.now()/1000;}
    function fire(a) {
      const dir=a.a+(Math.random()-.5)*.072,dx=Math.cos(dir),dy=Math.sin(dir),x=a.x+dx*16,y=a.y+dy*16;
      a.ink=Math.max(0,a.ink-3.3); a.cd=.138;
      if(a.id===localId) {sound('shoot');shake=Math.max(shake,.7);}
      const id=++shotId;
      if(collision(x,y,3)) {splatter(a.x,a.y,13,a.team,id); burst(x,y,a.team,4); return;}
      shots.push({id,t:a.team,owner:a.id,x,y,vx:dx*501,vy:dy*501,life:.42+Math.random()*.06,travel:0});
      burst(x,y,a.team,2);
    }
    function moveActor(a,input,dt) {
      a.flash=Math.max(0,a.flash-dt); a.shield=Math.max(0,a.shield-dt);
      if(a.dead>0) {
        a.dead=Math.max(0,a.dead-dt);
        if(!a.dead) {
          Object.assign(a,spawn(a.id)); splatter(a.x,a.y,36,a.team,shotId);
          if(a.id===localId) sound('respawn');
        }
        return;
      }
      const own=grid[cellIndex(a.x,a.y)]===a.team;
      a.dive=!!input.dive&&own; a.cd=Math.max(0,a.cd-dt); a.a=input.a;
      advancePosition(a,input,dt);
      a.moving=length(input.x,input.y)>.12;a.step+=dt*(a.moving?12:3);
      if(input.fire&&!input.dive&&a.ink>=3.3&&a.cd<.001) fire(a);
      if(a.dive||!input.fire||input.dive||a.ink<3.3)
        a.ink=Math.min(100,a.ink+dt*(a.dive?40:own?15:8));
    }
    function hit(a,b) {
      a.hp--;a.flash=.15;burst(a.x,a.y,b.t,8);
      if(a.id===localId) {sound('hit');shake=3;}
      if(a.hp<=0) {
        a.dead=2.5;a.dive=false;a.moving=false;
        splatter(a.x,a.y,43,b.t,b.id);burst(a.x,a.y,b.t,34,true);
        if(a.id===localId||b.owner===localId) {sound('splat');shake=4;}
      }
    }
    function physics(dt,now) {
      for(const a of actors) {
        let input;
        if(a.id===localId) input=localInput();
        else if(role==='host'&&a.id===2) input=remoteInput && now-lastInputTime<800 ? remoteInput : {x:0,y:0,a:a.a};
        else input=botInput(a,dt);
        moveActor(a,input,dt);
      }
      for(let i=shots.length-1;i>=0;i--) {
        const b=shots[i],ox=b.x,oy=b.y;
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;b.travel+=length(b.x-ox,b.y-oy);
        let popped=collision(b.x,b.y,4)||b.life<=0;
        if(!popped) for(const a of actors) if(a.team!==b.t&&!a.dead&&!a.shield&&length(b.x-a.x,b.y-a.y)<(a.dive?10:16)) {
          hit(a,b);popped=true;break;
        }
        if(b.travel>14 && !popped) {splatter(b.x,b.y,11,b.t,b.id);b.travel=0;}
        if(popped) {
          splatter(ox,oy,23,b.t,b.id);burst(ox,oy,b.t,5);shots.splice(i,1);
        }
      }
    }
    function drawActor(a,now) {
      if(a.dead>0) return;
      const c=TEAM[a.team],local=a.id===localId, bob=Math.sin(a.step)*1.15;
      g.save();g.translate(a.x,a.y);
      g.fillStyle='#1b283d45';g.beginPath();g.ellipse(3,5,a.dive?13:14,a.dive?5:8,0,0,TAU);g.fill();
      if(a.dive) {
        const r=8+((now/240+a.id)%1)*9;
        g.strokeStyle=c.light;g.lineWidth=1.4;g.beginPath();g.ellipse(0,0,r,r*.65,0,0,TAU);g.stroke();
        g.rotate(a.a);poly(g,[9,0,-4,-5,-8,0,-4,5],c.dark);circle(g,2,-1,2,c.light);
        g.restore(); return;
      }
      if(local) {
        g.setLineDash([5,3]);ring(g,0,1,19,'#1a263acc',1.5);g.setLineDash([]);
        g.beginPath();g.arc(0,1,19,a.a-.34,a.a+.34);g.strokeStyle='#fffbe6';g.lineWidth=2;g.stroke();
      }
      const sheet=runnerSheets[a.team];
      if(sheet?.complete && sheet.naturalWidth>0 && sheet.naturalWidth===8*sheet.naturalHeight) {
        const cell=sheet.naturalHeight;
        const heading=((Math.round(a.a/(TAU/8))%8)+8)%8;
        const spriteSize=64.8, footOffset=spriteSize*110/160;
        const walkBob=a.moving?Math.abs(bob)*1.7:0;
        g.drawImage(sheet,heading*cell,0,cell,cell,-spriteSize/2,-footOffset-walkBob,spriteSize,spriteSize);
        if(a.flash>0) {
          g.globalAlpha=a.flash*3.8;ring(g,0,-13,15,'#fffcec',2);g.globalAlpha=1;
        }
      } else {
        g.save();g.translate(0,-3+bob*.4);g.rotate(a.a);
        g.lineCap='round';
        line(g,-5,-5,-9+(a.moving?bob*2:0),-8,'#283338',5);
        line(g,-5,5,-9-(a.moving?bob*2:0),8,'#283338',5);
        rect(g,-13,-6,9,12,'#26393a');rect(g,-12,-6,5,12,c.shade);rect(g,-12,-6,3,11,c.light);
        circle(g,0,0,10,'#253439');circle(g,0,-.8,8,c.ink);
        line(g,1,6,10,6,'#303a3b',5);
        rect(g,8,2,14,6,'#283338');rect(g,10,2,9,3,c.light);rect(g,18,1,4,8,'#405557');rect(g,19,2,3,5,c.ink);
        g.restore();
        g.save();g.translate(0,-10+bob*.6);g.rotate(a.a);
        circle(g,0,0,9.5,'#25363b');circle(g,-1,-1,8.1,a.flash>0?'#fff6df':c.ink);
        g.fillStyle='#33444b';g.beginPath();g.ellipse(4,-.4,4,6.7,0,0,TAU);g.fill();
        line(g,5,-3.9,5,-2.4,'#e9fff7',1.7);line(g,5,1.8,5,3.4,'#e9fff7',1.7);
        line(g,-4,-5,-1,-6,c.light,2);g.restore();
      }
      if(a.shield>0) {
        g.globalAlpha=.35+.2*Math.sin(now/75);ring(g,0,-4,16,c.light,1.4);g.globalAlpha=1;
      }
      if(local) {
        const tagY=sheet?.naturalWidth ? -46 : -34;
        rect(g,-12,tagY,24,9,'#172229');label(g,'YOU',0,tagY+5,8,'#eff5e8');
        poly(g,[-3,tagY+10,3,tagY+10,0,tagY+13],'#172229');
      } else if(a.hp<3) {
        const hpY=sheet?.naturalWidth ? -39 : -24;
        rect(g,-8,hpY,16,3,'#263234');rect(g,-8,hpY,16*a.hp/3,3,c.ink);
      }
      g.restore();
    }
    function camera(now) {
      const bounds=canvas.getBoundingClientRect();
      screenW=Math.max(1,bounds.width);screenH=Math.max(1,bounds.height);
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const pw=Math.round(screenW*dpr),ph=Math.round(screenH*dpr);
      if(canvas.width!==pw || canvas.height!==ph) { canvas.width=pw; canvas.height=ph; }
      // Wide view shows the full field. Small displays track the local runner.
      const full=Math.min(screenW/(W+40),screenH/(H+26));
      const readable=Math.min(screenW/470,screenH/365);
      scale=Math.max(full,Math.min(readable,1.05));
      const vw=screenW/scale,vh=screenH/scale,me=actors[localId];
      const tx=vw>=W+30?W/2:clamp(me.x,vw/2-15,W-vw/2+15);
      const ty=vh>=H+30?H/2:clamp(me.y,vh/2-15,H-vh/2+15);
      camX=lerp(camX,tx,.16);camY=lerp(camY,ty,.16);
      offsetX=screenW/2-camX*scale+Math.sin(now*.11)*shake*scale;
      offsetY=screenH/2-camY*scale+Math.cos(now*.13)*shake*scale;
      g.setTransform(dpr,0,0,dpr,0,0);rect(g,0,0,screenW,screenH,'#252e32');
      for(let y=-10;y<screenH+16;y+=16) line(g,0,y,screenW,y,'#2c363a');
      g.save();g.translate(offsetX,offsetY);g.scale(scale,scale);
    }
    function drawStick(s,color) {
      if(!s) return;
      circle(g,s.ox,s.oy,33,'#1d273854');ring(g,s.ox,s.oy,32,'#f4f8ee75',1.5);
      const dx=s.x-s.ox,dy=s.y-s.oy,k=Math.min(1,29/Math.max(1,length(dx,dy)));
      circle(g,s.ox+dx*k,s.oy+dy*k,12,color);
    }
    function draw(now) {
      repaint();camera(now);
      g.drawImage(base,-PAD,-PAD); g.drawImage(paint,0,0);
      const drawables=barriers.map(b=>[b.y+b.h,()=>obstacle(g,b)]);
      for(const a of actors) drawables.push([a.y,()=>drawActor(a,now)]);
      drawables.sort((a,b)=>a[0]-b[0]);for(const d of drawables) d[1]();
      g.lineCap='round';
      for(const b of shots) {
        line(g,b.x-b.vx*.023,b.y-b.vy*.023-4,b.x,b.y-4,TEAM[b.t].shade,6);
        line(g,b.x-b.vx*.017,b.y-b.vy*.017-5,b.x,b.y-5,TEAM[b.t].ink,5);
        circle(g,b.x+1,b.y-6,1.7,TEAM[b.t].light);
      }
      for(const p of particles) {
        g.globalAlpha=clamp(p.life/p.max*1.5,0,1);
        circle(g,p.x,p.y-3,Math.max(.35,p.r*Math.min(1,p.life/p.max+.2)),TEAM[p.t].ink);
      }
      g.globalAlpha=1;g.restore();
      if(pointer&&hasMouseAim&&!stickAim&&!finished) {
        const {x,y}=pointer;ring(g,x,y,7,'#19232add',2);ring(g,x,y,6,'#fbfff0',1);
        for(let i=0;i<4;i++) {
          const a=i*Math.PI/2;
          line(g,x+Math.cos(a)*8,y+Math.sin(a)*8,x+Math.cos(a)*12,y+Math.sin(a)*12,'#1b252b',2);
        }
        circle(g,x,y,1.5,TEAM[actors[localId].team].ink);
      }
      drawStick(stickMove,'#eef4e1a6');drawStick(stickAim,TEAM[actors[localId].team].ink);
    }
    function tick(now,visible) {
      if(stopped) return;
      refreshPause(now);
      if(soloPausedAt!==null) {
        lastFrame=now;
        if(visible&&!document.hidden) draw(now);
        return;
      }
      const dt=clamp((now-lastFrame)/1000,0,.09);lastFrame=now;elapsed+=dt;shake=Math.max(0,shake-8*dt);
      if(!finished) {
        if(role!=='guest') {
          remaining=Math.max(0,DURATION-(now-roundStart)/1000);
          const steps=Math.max(1,Math.ceil(dt/.02));
          for(let i=0;i<steps;i++) physics(dt/steps,now);
          if(!remaining) end();
        } else {
          const k=1-Math.exp(-dt*22);
          for(const a of actors) if(a.tx!==null) {
            if(a.id===localId&&!a.dead) {
              const input=localInput();advancePosition(a,input,dt);
              a.x+=correctionX*k;a.y+=correctionY*k;
              correctionX*=1-k;correctionY*=1-k;
              a.a=input.a;a.moving=length(input.x,input.y)>.12;
              a.dive=input.dive&&grid[cellIndex(a.x,a.y)]===a.team;
            } else {
              a.x=lerp(a.x,a.tx,k);a.y=lerp(a.y,a.ty,k);a.a=angleMix(a.a,a.ta,k);
            }
            a.step+=dt*(a.moving?12:3);
          }
          for(const b of shots) {b.x+=b.vx*dt; b.y+=b.vy*dt;b.life-=dt;}
          shots=shots.filter(b=>b.life>0&&!collision(b.x,b.y,2));
        }
        const secs=Math.ceil(remaining);
        if(secs!==lastSecond && secs>0 && secs<=5) sound('countdown');
        lastSecond=secs;
      }
      if(stopped) return;
      if(role==='host' && now-lastNet>(finished?750:125)) {send(snapshot());lastNet=now;}
      if(role==='guest' && !finished && now-lastNet>82) {
        const p=localInput();
        ++inputSeq;inputHistory.push({seq:inputSeq,time:now,input:p});
        if(inputHistory.length>32) inputHistory.shift();
        send({k:'input',s:inputSeq,v:[round(p.x),round(p.y),Math.round(p.a*1000)/1000,+p.fire,+p.dive]});lastNet=now;
      }
      if(now-lastHud>=75 && !finished) {options.onHud?.(state());lastHud=now;}
      for(const p of particles) {p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=70*dt;p.life-=dt;}
      particles=particles.filter(p=>p.life>0);
      if(visible) draw(now);
    }
    function frame(now) {
      tick(now,true);
      if(!stopped) raf=requestAnimationFrame(frame);
    }
    function listen(target,event,handler,opts) {
      target.addEventListener(event,handler,opts);listeners.push(()=>target.removeEventListener(event,handler,opts));
    }
    const position=event=>{
      const r=canvas.getBoundingClientRect();
      return {x:event.clientX-r.left,y:event.clientY-r.top};
    };
    const inputKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyF','KeyJ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space']);
    function modalOpen() {return !!document.querySelector?.('dialog[open]');}
    listen(window,'keydown',e=>{
      if(!inputKeys.has(e.code)||finished||modalOpen()||e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      if(e.code==='Space'&&e.target?.closest?.('button:not(#diveBtn),a[href]')) return;
      e.preventDefault();keys.add(e.code);
    });
    listen(window,'keyup',e=>keys.delete(e.code));
    function clearInput() {keys.clear();pointerHeld=false;touchDive=false;stickMove=null;stickAim=null;}
    function refreshPause(now) {
      const blocked=!!document.hidden||modalOpen();
      if(blocked!==localBlocked) {localBlocked=blocked;clearInput();}
      if(role!=='solo'||finished) return;
      if(blocked&&soloPausedAt===null) soloPausedAt=now;
      if(!blocked&&soloPausedAt!==null) {
        roundStart+=now-soloPausedAt;soloPausedAt=null;lastFrame=now;
      }
    }
    listen(window,'blur',clearInput);
    function refreshVisibility() {
      refreshPause(performance.now());
      if(backgroundTimer!==null) {clearInterval(backgroundTimer);backgroundTimer=null;}
      if(document.hidden) {
        clearInput();
        // The host also owns the clock when a browser suspends animation frames.
        if(role==='host') backgroundTimer=setInterval(()=>tick(performance.now(),false),125);
      }
    }
    if(document.addEventListener) {listen(document,'visibilitychange',refreshVisibility);refreshVisibility();}
    listen(canvas,'pointerdown',e=>{
      if(finished||modalOpen()||e.button!==0) return; e.preventDefault(); canvas.setPointerCapture?.(e.pointerId);
      const p=position(e);
      if(e.pointerType==='touch') {
        hasMouseAim=false;
        const stick={id:e.pointerId,ox:p.x,oy:p.y,...p};
        if(p.x<canvas.getBoundingClientRect().width/2) {if(!stickMove) stickMove=stick;}
        else if(!stickAim) stickAim=stick;
      } else {pointer=p;pointerHeld=true;hasMouseAim=true;}
    });
    listen(canvas,'pointermove',e=>{
      const p=position(e);
      if(e.pointerType==='touch') {
        for(const s of [stickMove,stickAim]) if(s&&s.id===e.pointerId) Object.assign(s,p);
      } else {pointer=p;hasMouseAim=true;}
    });
    const release=e=>{
      if(stickMove?.id===e.pointerId) stickMove=null;
      if(stickAim?.id===e.pointerId) stickAim=null;
      if(e.pointerType!=='touch') pointerHeld=false;
    };
    listen(canvas,'pointerup',release);listen(canvas,'pointercancel',release);listen(canvas,'lostpointercapture',release);
    listen(canvas,'pointerleave',e=>{if(!pointerHeld&&e.pointerType!=='touch') pointer=null;});
    listen(canvas,'contextmenu',e=>e.preventDefault());
    const prevTouch=canvas.style.touchAction,prevCursor=canvas.style.cursor;
    canvas.style.touchAction='none';canvas.style.cursor='none';
    camX=actors[localId].x;camY=actors[localId].y;
    options.onHud?.(state());raf=requestAnimationFrame(frame);
    function waitForResult(timeoutMs=2500) {
      if(role!=='host'||!finished||finalAck||stopped) return Promise.resolve();
      return new Promise(resolve=>{
        function deliver() {clearTimeout(timer);deliveryListeners.delete(deliver);resolve();}
        const timer=setTimeout(deliver,timeoutMs);
        deliveryListeners.add(deliver);
      });
    }
    return {receive,waitForResult,setDiving(value){touchDive=!!value&&!localBlocked;},stop(){
      stopped=true;cancelAnimationFrame(raf);clearInterval(backgroundTimer);for(const remove of listeners) remove();
      for(const deliver of deliveryListeners) deliver();
      canvas.style.touchAction=prevTouch;canvas.style.cursor=prevCursor;clearInput();
    }};
  }
  window.InkGame=Object.freeze({start});
})();
