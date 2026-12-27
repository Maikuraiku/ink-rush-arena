import * as T from '../vendor/three.module.js';
import { hash } from './court.js';

const navy='#194360',vanilla='#fff7d9',light='#ffe071';
const paint=['#ff5573','#0dd9c2','#ffb42a','#a878fa','#ff85c4','#5ca8eb'];
const TAU=Math.PI*2;

// Hull, mast and two curved sails. Each coloured panel is part of the same
// draw batch as the shoreline, including on the reflected title screen.
function sail(t,x,y,z,height,width,side,color) {
  const pos=[],inks=[];
  const pt=(u,v)=>[x+u*width*side,y+height*v,z+width*Math.sin(Math.PI*u)*.22];
  function tri(a,b,c,ink) {
    pos.push(...a,...b,...c,...c,...b,...a);
    const rgb=new T.Color(ink);
    for(let j=0;j<6;j++)inks.push(rgb.r,rgb.g,rgb.b);
  }
  for(const [lo,hi,ink] of [[0,.21,color],[.21,.30,vanilla],[.30,.37,color],[.37,1,vanilla]]) {
    for(let i=0;i<5;i++) {
      const u=i*.2,v=u+.20;
      const a=pt(u*(1-lo),lo),b=pt(v*(1-lo),lo),c=pt(u*(1-hi),hi),d=pt(v*(1-hi),hi);
      tri(a,b,c,ink);
      if(hi<1)tri(c,b,d,ink);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(inks,3));
  geo.computeVertexNormals();
  t.pieces.push(geo);
}

export function regatta(t,lobby) {
  for(let i=0;i<12;i++) {
    const a=TAU*i/12+.22;
    const x=Math.cos(a)*(lobby?21:31),z=Math.sin(a)*(lobby?25:37);
    const k=(.77+hash(i,400)*.42)*(lobby?.70:1);
    const tint=paint[i%6];
    t.add('ball',vanilla,x,-1.51,z,3.75*k,1.08*k,1.416*k);
    t.add('round',tint,x,-1.21,z,k*3.49,k*.24,k*1.11);
    t.add('rod',navy,x,-1.14+2.10*k,z,.064,k*4.36,.064);
    sail(t,x+.072,-.91,z,k*3.72,k*1.65,1,tint);
    sail(t,x-.072,-.91,z,k*3.08,k*1.38,-1,paint[(i+2)%6]);
    t.add('pennant',tint,x+.41*k,-.97+3.92*k,z,.48*k,.82*k,.126,0,0,-Math.PI/2);
    t.add('ball','#a5ecef',x,-1.59,z,4.29*k,.024,1.81*k);
  }
}

// Two little grandstands on the flanks, outside the playable rectangle.
export function grandstands(t,fans) {
  for(const sign of [-1,1])for(const side of [-1,1]) {
    const x=sign*20.7,z=side*8.6;
    t.add('round',navy,x,-1.08,z,4.14,1.64,9.1);
    for(let j=0;j<3;j++){
      const xx=x+sign*(j-1)*1.12;
      const y=j*.59-.14;
      t.add('box',j===0?vanilla:paint[j+2],xx,y*.5-.143,z,1.16,y+.31,8.94);
      t.add('box',vanilla,xx,y+.047,z,1.24,.144,8.91);
      for(let i=0;i<9;i++) {
        const zz=z+(i-4)*.945,front=-sign;
        const seed=hash(j*15+i,side*sign);
        if(seed<.11)continue;
        const tint=paint[Math.floor(seed*paint.length)];
        const height=.72+.19*seed;
        const cy=y+height*.58;
        fans.add('nut',tint,xx,cy,zz,.745,height,.79);
        fans.add('nut',vanilla,xx+.17*front,cy+.06,zz,.5,height*.60,.63);
        for(const ear of [-1,1]) {
          fans.add('bead',navy,xx+.408*front,cy+.1,zz+ear*.103,.049,.126,.054);
          fans.add('bead',tint,xx-.03,cy+.363,zz+ear*.23,.22,.25,.23);
          if(seed>.52)fans.add('bead',light,xx,cy+.18,zz+ear*.37,.18,.19,.18);
        }
        if(seed>.63)fans.add('bead',vanilla,xx+.41*front,cy-.054,zz,.051,.053,.076);
      }
    }
    t.add('box','#178ca4',x-1.77*sign,.02,z,.11,.45,9.03);
    for(let i=0;i<12;i++) {
      t.add('box',i%2?vanilla:paint[side>0?1:0],x-1.85*sign,.066,z+(i-5.5)*.747,
        .146,.294,.487,0,0,.012);
    }
    for(const k of [-1,1]){
      t.add('rod',navy,x+1.8*sign,1.05,z+k*4.3,.125,4.7,.125);
      t.add('nut',light,x+1.8*sign,3.41,z+k*4.3,.269,.269,.269);
    }
    for(let i=0;i<13;i++){
      t.add('box',i%2===0?vanilla:paint[sign>0?0:5],x+sign,3.04,z+(i-6)*.73,
        2.94,.139,.74,0,0,.166*sign);
    }
  }
  const mesh=fans.build(false);
  const clock={value:0};
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.wiggle=clock;
    shader.vertexShader='uniform float wiggle;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float cheer=sin(wiggle*4.6+position.z*.82+position.x*.65);
      transformed.y+=.114*cheer*cheer;
    `);
  };
  return {mesh,tick:t=>{clock.value=t;}};
}

// A festival burst is a group of soft sparks moving ballistically in the
// distance. The sky show stays behind buildings and the aiming area.
export function fireworks(lobby) {
  const pos=[],motion=[],uv=[],stars=[];
  const origins=lobby?[[-4.4,5.85,-36],[-12.9,6.60,-41],[5.35,6.46,-39]]:
    [[8.1,9.15,-40],[-27.3,12.1,-26],[14.2,9.78,38],[-7.53,12.1,38],[34.5,10.2,8.1]];
  for(const [i,origin] of origins.entries()) {
    for(let j=0;j<54;j++) {
      const size=(.56+.66*hash(j,i+13))*(lobby?2.27:3.9);
      const angle=(j+i)*2.3999632;
      const y=(j+.5)/27-1,rx=Math.sqrt(1-y*y);
      for(let trail=0;trail<3;trail++) {
        for(const [u,v] of [[-1,-1], [1,-1], [1,1], [-1,-1], [1,1], [-1,1]]) {
          pos.push(...origin);
          motion.push(Math.cos(angle)*rx*size,y*size,Math.sin(angle)*rx*size);
          stars.push(i*2.22,trail,.63+.47*hash(j,30),i%3);
          uv.push(u,v);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('velocity',new T.Float32BufferAttribute(motion,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('particle',new T.Float32BufferAttribute(stars,4));
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time;
      attribute vec3 velocity;
      attribute vec4 particle;
      varying vec2 v;
      varying vec3 light;
      void main(){
        v=uv;
        float t=mod(time+particle.x,11.1)-.067*particle.y;
        if(t<=0. || t>=1.55) {
          light=vec3(0.);
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float fade=smoothstep(.00,.24,t)*(1.-smoothstep(.61,1.55,t))*(1.-.28*particle.y);
        vec3 paint=particle.w<.5?vec3(.98,.25,.48):particle.w<1.5?vec3(.11,.86,1.):vec3(1.,.65,.12);
        light=mix(paint,vec3(1.,.9,.83),.66*exp(-3.*t))*fade;
        vec3 point=position+velocity*(1.-exp(-2.24*t));
        point.y-=1.24*t*t;
        vec4 view=modelViewMatrix*vec4(point,1.);
        view.xy+=uv*(.062+.116*fade)*particle.z;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 light;
      void main(){
        float f=dot(v,v);
        gl_FragColor=vec4(light,exp(-4.2*f));
        #include <colorspace_fragment>
      }`
  });
  const effect=new T.Mesh(g,material);
  effect.frustumCulled=false;
  effect.visible=false;
  return effect;
}
