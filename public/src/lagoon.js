import * as T from '../vendor/three.module.js';
import { Toys } from './scenery.js';
import { elevation, springs, SPRING_RADIUS } from './court.js';

function starTexture(){
  const c=document.createElement('canvas');
  c.width=c.height=256;
  const g=c.getContext('2d');
  g.translate(128,128);
  const disk=(radius,color)=>{
    g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.fillStyle=color;g.fill();
  };
  disk(126,'#3b2e75');disk(118,'#61f9f0');disk(110,'#432877');disk(103,'#6644af');
  g.lineCap=g.lineJoin='round';
  for(let i=0;i<12;i++){
    g.rotate(Math.PI/6);
    g.beginPath();
    g.moveTo(-3,93);g.lineTo(3,93);
    g.strokeStyle=i%2?'#f694ff':'#fffbe7';g.lineWidth=6;g.stroke();
  }
  g.beginPath();
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?41:76;
    g[i?'lineTo':'moveTo'](Math.sin(a)*r,-Math.cos(a)*r);
  }
  g.closePath();
  g.lineWidth=14;g.strokeStyle='#ff855c';g.stroke();
  g.lineWidth=7;g.strokeStyle='#fff6af';g.stroke();
  const sunny=g.createLinearGradient(0,-70,0,70);
  sunny.addColorStop(0,'#fffca5');sunny.addColorStop(1,'#ffc223');
  g.fillStyle=sunny;g.fill();
  for(const x of [-15,15]){
    g.beginPath();g.moveTo(x,-10);g.lineTo(x,3);g.lineWidth=7;g.strokeStyle='#36275f';g.stroke();
  }
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

// A row of carnival bulbs follows the curve of the boardwalk, outside the camera path.
function carnival(scene){
  const bulbs=new Toys(),cable=new Toys();
  const neon=['#ffdb5d','#fffadd','#ff81c2','#5ffff5'];
  for(const side of [-1,1]) {
    for(let row=0;row<2;row++) {
      const z=side*29.4;
      let last;
      for(let i=0;i<=24;i++) {
        const x=-15+1.25*i;
        const y=(row?5.27:4.68)-Math.abs(Math.sin(i*Math.PI/12))*1.1;
        if(i%12===0&&!row) {
          cable.add('drum','#4565a5',x,2.63,z,.17,5.24,.17);
          bulbs.add('ball','#fff9bc',x,5.39,z,.39,.39,.39);
        }
        const point=[x,y,z];
        if(last)cable.beam('#465887',last,point,.027);
        if(i%12!==0)bulbs.add('ball',neon[(i+row)%4],x,y-.127,z,.19,.246,.19);
        last=point;
      }
    }
    for(let i=-10;i<=10;i++){
      const x=side*14.96,z=i*2;
      const h=elevation(x,z)+.248;
      bulbs.add('round',neon[((i+10)>>1)%4],x,h,z,.134,.08,1.69);
    }
  }
  scene.add(cable.build(false),bulbs.build(false,true));
}

export function addLagoon(scene){
  if(!springs.length)return ()=>{};
  carnival(scene);
  const mat=new T.MeshBasicMaterial({map:starTexture(),transparent:true,depthWrite:false});
  const plate=new T.PlaneGeometry(SPRING_RADIUS*2,SPRING_RADIUS*2);
  plate.rotateX(-Math.PI/2);
  const circles=springs.map((pad,i)=>{
    const base=new T.Mesh(plate,mat);
    base.position.set(pad.x,.024,pad.z);
    base.rotation.y=i%2?Math.PI:0;
    const rim=new T.Mesh(new T.RingGeometry(.98,1.036,56),new T.MeshBasicMaterial({
      color:'#ffe37b',transparent:true,depthWrite:false,side:T.DoubleSide
    }));
    rim.rotation.x=-Math.PI/2;rim.position.set(pad.x,.025,pad.z);
    scene.add(base,rim);
    return rim;
  });
  return time=>{
    for(const [i,ring] of circles.entries()){
      const phase=(time*1.35+.5*(i%2))%1;
      ring.scale.setScalar(1+phase*.49);
      ring.material.opacity=.89*(1-phase);
    }
  };
}
