import * as T from '../vendor/three.module.js';
import { stage } from './court.js';

const tau=Math.PI*2;
const navy='#133556', white='#fff9df', yellow='#ffdb41', soda='#16d9cc', pink='#ff5376';
const blue='#0087ae', red='#b71c5a';

// One mipmapped sheet for all the die-cut stickers and shop signs. Vectors
// keep the artwork sharp when a wall passes close to the chase camera.
function artwork() {
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=1024;
  const c=canvas.getContext('2d');
  c.lineJoin='round';c.lineCap='round';
  function draw(ink,stroke,width) {
    if(ink){c.fillStyle=ink;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  const dot=(x,y,r,ink,stroke,w)=>{
    c.beginPath();c.arc(x,y,r,0,tau);draw(ink,stroke,w);
  };
  function box(x,y,w,h,r,ink,stroke,line) {
    c.beginPath();c.roundRect(x,y,w,h,r);draw(ink,stroke,line);
  }
  function star(x,y,r,ink,stroke,w,rotation=0) {
    c.beginPath();
    for(let i=0;i<10;i++) {
      const angle=tau*i/10+rotation,sz=i%2?r*.52:r;
      c.lineTo(x+sz*Math.sin(angle),y-sz*Math.cos(angle));
    }
    c.closePath();draw(ink,stroke,w);
  }
  function citrus(x,y,r,flavour) {
    c.save();c.translate(x,y);c.rotate(-.18);
    dot(0,0,r,flavour,white,12);
    dot(0,0,r*.86,white);
    for(let i=0;i<7;i++) {
      c.rotate(tau/7);
      c.beginPath();c.moveTo(r*.11,r*.044);c.lineTo(.746*r,r*.055);
      c.arc(0,0,r*.75,.073,tau/7-.073);
      c.closePath();draw(i%3===0?'#ffb128':flavour);
    }
    dot(0,0,r*.087,white);
    c.beginPath();c.ellipse(.48*r,-.85*r,.51*r,.21*r,-.48,0,tau);draw('#48cf84',white,8);
    c.restore();
  }
  function mascot(x,y,size) {
    c.save();c.translate(x,y);c.scale(size,size);
    for(const side of [-1,1]) {
      c.beginPath();c.moveTo(side*16,-35);c.lineTo(side*56,-69);c.lineTo(side*66,-18);
      draw(soda,white,14);
    }
    box(-75,-48,150,108,51,soda,white,14);
    box(-64,-36,128,82,41,navy,white,7);
    for(const i of [-1,1]) {
      box(i*27-6,-15,13,31,7,white);
      box(i*43-9,15,18,8,4,pink);
    }
    c.beginPath();c.moveTo(-12,16);c.quadraticCurveTo(-7,25,0,17);c.quadraticCurveTo(7,25,12,16);
    draw(null,white,4);
    star(48,-45,19,yellow,white,4,-.23);
    c.restore();
  }
  function type(word,x,y,width,size,ink,outline=navy) {
    c.save();c.translate(x,y);
    c.font='1000 '+size+'px Nunito, sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    c.scale(width/c.measureText(word).width,1);
    for(const [dy,w,color] of [[4,22,white],[4,12,outline],[0,9,outline]]) {
      c.lineWidth=w;c.strokeStyle=color;c.strokeText(word,0,dy);
    }
    c.fillStyle=ink;c.fillText(word,0,0);
    c.restore();
  }
  function stripe(color) {
    c.save();c.beginPath();c.roundRect(-231,-86,462,172,86);c.clip();
    c.fillStyle=color;c.fillRect(-242,-96,484,192);
    c.fillStyle='#ffffff28';c.rotate(.42);
    for(let i=-6;i<7;i++)c.fillRect(51*i,-220,13,440);
    c.restore();
  }
  for(let tile=0;tile<16;tile++) {
    const x=512*(tile%4),y=256*Math.floor(tile/4);
    c.save();c.translate(x+256,y+128);
    c.beginPath();c.rect(-253,-125,506,250);c.clip();
    const alt=tile%2===1;
    const color=alt?pink:soda;
    const accent=alt?red:blue;
    if(tile<2) {
      c.rotate(-.076);
      box(-234,-87,468,174,87,white,navy,10);
      stripe(accent);
      box(-228,-84,456,168,84,null,white,10);
      if(alt)mascot(-136,4,.94);else citrus(-142,3,67,yellow);
      type(alt?'POP!':'FIZZ',64,-6,230,98,color);
      dot(178,43,8,white);dot(193,25,5,white);
      star(177,-59,22,yellow,white,5,.14);
    } else if(tile<4) {
      for(const x of [-151,151]) {
        dot(x,0,27,null,white,6);dot(x-8,-8,7,white);
        dot(x*1.32,-38,12,white);dot(x*1.35,24,6,white);
      }
      if(alt)mascot(0,11,1.47);else citrus(0,4,95,'#ffc635');
    } else if(tile<7) {
      c.rotate(-.038);
      box(-235,-78,470,166,73,navy,white,12);
      for(const i of [-1,1]) {
        star(209*i,-53,38,yellow,white,7,i*.21);
        dot(206*i,57,12,color,white,5);
      }
      type(['SODA','SUNSET','STAR'][tile-4],0,-31,322,105,[soda,'#ff9377','#c09cff'][tile-4]);
      type(['PIER','MARINA','LAGOON'][tile-4],0,51,253,73,white);
    } else if(tile===7) {
      c.rotate(.055);
      type('SPLASH!',0,0,412,116,yellow);
      star(-189,-68,34,pink,white,8,-.16);dot(192,56,21,soda,white,9);
    } else if(tile===8) {
      for(let i=-2;i<=2;i++) {
        c.beginPath();c.moveTo(i*94-28,-66);c.lineTo(i*94+18,0);c.lineTo(i*94-28,66);
        draw(null,navy,33);
        draw(null,'#ffba3b',18);
      }
    } else if(tile===9) {
      box(-246,-108,492,216,31,'#204763',navy,8);
      const glass=c.createLinearGradient(0,-97,0,101);
      glass.addColorStop(0,'#12354d');glass.addColorStop(.52,'#127ca2');
      glass.addColorStop(.96,'#39e3d5');
      box(-235,-97,470,194,19,glass);
      for(const x of [-142,73]) {
        c.beginPath();c.moveTo(x+59,-95);c.lineTo(x+113,-95);
        c.lineTo(x-15,95);c.lineTo(x-69,95);draw('#ffffff29');
      }
    } else if(tile===10) {
      c.save();c.rotate(-.1);c.scale(.87,.87);
      for(let j=-1;j<=1;j++) {
        const x=j*154;
        c.save();c.translate(x,Math.cos(j*2)*14);c.rotate(j*.18);
        box(-43,-85,86,170,19,[pink,yellow,soda][j+1],white,11);
        box(-31,-92,62,13,5,white);star(0,0,28,white);
        c.restore();
      }
      c.restore();
    } else {
      for(let i=0;i<4;i++){
        const px=(i-1.5)*117;
        dot(px,0,48,white,navy,10);
        star(px,0,37,[yellow,soda,pink,'#9f7aff'][(i+tile)%4],null,0,-.12);
      }
    }
    c.restore();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=8;
  return texture;
}

export class Stickers {
  constructor() { this.pieces=[]; }
  add(index,x,y,z,w,h,yaw=0,pitch=0,roll=0) {
    const patch=new T.PlaneGeometry(w,h);
    patch.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')));
    patch.translate(x,y,z);
    const uv=patch.getAttribute('uv');
    const left=index%4, bottom=3-Math.floor(index/4);
    for(let i=0;i<uv.count;i++) {
      uv.setXY(i,(left+uv.getX(i))/4,(bottom+uv.getY(i))/4);
    }
    this.pieces.push(patch);
  }
  mount(scene,cutAway) {
    const map=artwork();
    const material=new T.MeshStandardMaterial({
      map,roughness:.48,alphaTest:.48,emissive:0xffffff,
      emissiveMap:map,emissiveIntensity:stage===2?.67:.088,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    });
    material.onBeforeCompile=cutAway;
    const decals=new T.Mesh(T.mergeGeometries(this.pieces),material);
    decals.receiveShadow=true;
    for(const piece of this.pieces)piece.dispose();
    scene.add(decals);
  }
}
