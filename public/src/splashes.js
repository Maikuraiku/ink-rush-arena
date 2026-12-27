import * as T from '../vendor/three.module.js';
import { covers, elevation, PALETTE } from './court.js';

const LIMIT=14;
const up=new T.Vector3(0,1,0);

function impactPlane(x,y,z) {
  for(const b of covers) {
    const xGap=Math.abs(x-b.x)-b.w*.5;
    const zGap=Math.abs(z-b.z)-b.d*.5;
    if(xGap>.26||zGap>.26||y<b.y-.03||y>b.y+b.h+.24)continue;
    if(y-b.y-b.h>Math.max(xGap,zGap)-.09)
      return {box:b,n:up,y:b.y+b.h+.041};
    const n=xGap>zGap?new T.Vector3(Math.sign(x-b.x),0,0):new T.Vector3(0,0,Math.sign(z-b.z));
    return {box:b,n,y};
  }
  const n=new T.Vector3(elevation(x-.08,z)-elevation(x+.08,z),.16,
    elevation(x,z-.08)-elevation(x,z+.08)).normalize();
  return {n,y:elevation(x,z)+.016};
}

function crownMaterial() {
  return new T.ShaderMaterial({
    uniforms:{a:{value:new T.Color(PALETTE[0])},b:{value:new T.Color(PALETTE[1])}},
    side:T.DoubleSide,
    vertexShader:`
      varying vec3 soda;
      varying vec3 point;
      varying vec2 shape;
      uniform vec3 a,b;
      void main() {
        float age=instanceColor.b;
        float bias=instanceColor.g;
        float angle=6.2831853*uv.x;
        float crest=.5+.5*sin(6.*angle+bias*12.+.82*sin(3.*angle));
        float fringe=.5+.5*sin(4.*angle+12.*bias);
        float height=(.26+.67*crest*crest+.31*fringe)*4.*age*(1.-age);
        float curl=smoothstep(.66,.93,uv.y)-.54*smoothstep(.90,1.,uv.y);
        float radius=(.21+.75*sqrt(age))*(.96+.14*fringe)+.13*uv.y*uv.y+.057*curl;
        vec3 q=vec3(cos(angle)*radius,uv.y*height,sin(angle)*radius);
        vec4 pos=modelViewMatrix*instanceMatrix*vec4(q,1.);
        point=pos.xyz;
        gl_Position=projectionMatrix*pos;
        shape=vec2(uv.y,age);
        soda=mix(a,b,instanceColor.r);
      }`,
    fragmentShader:`
      varying vec3 soda;
      varying vec3 point;
      varying vec2 shape;
      void main(){
        float sink=smoothstep(.59,1.,shape.y)*.998;
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        float reflection=pow(max(0.,dot(n,normalize(vec3(-.47,.54,.66)))),15.);
        if(shape.x<sink)discard;
        float froth=smoothstep(.79,.981,shape.x);
        vec3 color=soda*(.71+.50*shape.x)+vec3(.44,.62,.58)*(reflection+.77*froth);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
}

// Impact rings use one instanced draw for all four players. Splats on solid
// surfaces are applied to the real meshes, including the curved lids.
export class Splashes {
  constructor(scene) {
    const g=new T.PlaneGeometry(1,1,108,9);
    this.spray=new T.InstancedMesh(g,crownMaterial(),36);
    this.spray.frustumCulled=false;
    this.spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.values=new T.Color();
    this.spray.setColorAt(0,this.values);
    this.spray.count=0;
    scene.add(this.spray);
    this.crowns=[];
    this.wall=[];
    this.center=Array.from({length:LIMIT},()=>new T.Vector4());
    this.phase=new Float32Array(LIMIT);
    this.count={value:0};
    this.matrix=new T.Object3D();
  }
  burst(event) {
    const {x,y,z,team}=event;
    const bomb=event.type==='blast';
    const impact=impactPlane(x,y,z);
    if(!impact.box && y-impact.y>.58 && !bomb)return;
    const seed=Math.random();
    const extent=bomb?1.47:.38+.14*seed;
    this.crowns.push({x,y:impact.y,z,n:impact.n,team,seed,
      time:0,scale:extent,duration:bomb?.435:.235});
    if(this.crowns.length>36)this.crowns.shift();
    if(impact.box||bomb) {
      if(this.wall.length===LIMIT)this.wall.shift();
      this.wall.push({x,y,z,team,radius:bomb?1.88:.505+.169*seed,age:0});
    }
  }
  update(dt) {
    let i=0;
    for(let k=this.crowns.length-1;k>=0;k--){
      const p=this.crowns[k];
      p.time+=dt;
      const t=p.time/p.duration;
      if(t>=1){this.crowns.splice(k,1);continue;}
      const m=this.matrix;
      m.position.set(p.x,p.y,p.z).addScaledVector(p.n,.012);
      m.quaternion.setFromUnitVectors(up,p.n);
      m.scale.set(p.scale,p.scale*.78,p.scale);
      m.updateMatrix();
      this.spray.setMatrixAt(i,m.matrix);
      this.spray.setColorAt(i++,this.values.setRGB(p.team,p.seed,t));
    }
    this.spray.count=i;
    if(i) {
      this.spray.instanceMatrix.needsUpdate=true;
      this.spray.instanceColor.needsUpdate=true;
    }
    while(this.wall.length && this.wall[0].age>=2.94)this.wall.shift();
    this.count.value=this.wall.length;
    for(let k=0;k<this.wall.length;k++) {
      const p=this.wall[k];
      const scale=Math.min(1,.56+p.age*3.4);
      this.center[k].set(p.x,p.y,p.z,(p.team?-1:1)*p.radius*scale);
      this.phase[k]=p.age;
      p.age+=dt;
    }
  }
  coat(shader) {
    shader.uniforms.stains={value:this.center};
    shader.uniforms.stainAges={value:this.phase};
    shader.uniforms.stainCount=this.count;
    shader.uniforms.turfA={value:new T.Color(PALETTE[0])};
    shader.uniforms.turfB={value:new T.Color(PALETTE[1])};
    shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      surfacePoint=(modelMatrix*vec4(position,1.)).xyz;
    `);
    shader.fragmentShader=`
      varying vec3 surfacePoint;
      uniform vec4 stains[${LIMIT}];
      uniform float stainAges[${LIMIT}];
      uniform int stainCount;
      uniform vec3 turfA,turfB;
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float damp=0.;
      vec3 stain=vec3(0.);
      vec3 axis=abs(normalize(cross(dFdx(surfacePoint),dFdy(surfacePoint))));
      for(int i=0;i<${LIMIT};i++) {
        if(i>=stainCount)break;
        float age=stainAges[i];
        vec4 drop=stains[i];
        vec3 diff=(surfacePoint-drop.xyz)/abs(drop.w);
        if(dot(diff,diff)>3.6)continue;
        vec2 spot=axis.y>.58?diff.xz:vec2(axis.z>axis.x?diff.x:diff.z,diff.y);
        float angle=atan(spot.y,spot.x)+drop.x*13.;
        float lobes=.115*sin(7.*angle+.72*sin(3.*angle))+.069*cos(11.*angle+drop.y);
        float shape=length(diff)-(.86+lobes*smoothstep(.12,.57,length(spot)));
        if(axis.y<=.58 && spot.y<0.) {
          float drops=pow(.5+.5*sin(spot.x*16.+drop.y*5.),5.);
          float lengthening=smoothstep(.00,1.6,age)*drops;
          shape-=.66*lengthening*(1.-smoothstep(.46,.71,abs(spot.x)));
        }
        float blend=(1.-smoothstep(2.05,2.93,age))*(1.-smoothstep(-.029,.014,shape));
        if(blend<=.002)continue;
        vec3 ink=drop.w>0.?turfA:turfB;
        float bead=1.-smoothstep(0.,.078,abs(shape+.09));
        ink*=1.-.19*smoothstep(-.09,0.,shape);
        ink+=vec3(.35,.46,.53)*bead*max(.0,spot.y+.19);
        stain=mix(stain,ink,blend);
        damp=mix(damp,1.,blend);
      }
      if(damp>0.)diffuseColor.rgb=diffuseColor.rgb*(1.-damp)+stain*1.24;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.263,damp);
    `);
  }
}
