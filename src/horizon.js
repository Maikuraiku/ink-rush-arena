import * as T from '../vendor/three.module.js';
import { hash } from './court.js';

const cycle = () => ({clock:{value:0},dusk:{value:0},night:{value:0}});
const ambience = `
  uniform float clock;
  uniform float dusk;
  uniform float night;
  float randomAt(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`;

export function skyDome(lobby) {
  const mesh = new T.Mesh(new T.SphereGeometry(170, 32, 20), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false,
    uniforms:{...cycle(),lobby:{value:+lobby}},
    vertexShader:`
      varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
    fragmentShader:`
      ${ambience}
      uniform float lobby;
      varying vec3 direction;
      // Keep the sun and moon circular at the edges of wide-angle views.
      vec2 skyDisc(vec3 ray, vec3 centre) {
        vec3 v=mat3(viewMatrix)*ray, c=mat3(viewMatrix)*centre;
        float angular=distance(ray,centre);
        if(c.z>-.27 || v.z>-.23)return vec2(angular,0.);
        vec2 offset=c.xy/c.z-v.xy/v.z;
        float distanceOnScreen=length(offset);
        float radius=mix(distanceOnScreen,angular,smoothstep(.1,.32,angular));
        return offset*(radius/max(.000001,distanceOnScreen));
      }
      float stars(vec2 uv, float frequency, float density) {
        vec2 cell=floor(uv*frequency);
        float h=randomAt(cell);
        vec2 p=fract(uv*frequency)-.15-.7*vec2(randomAt(cell+2.7),randomAt(cell+9.9));
        float sz=.009+h*h*.022;
        float glow=1.-smoothstep(.0,sz+.014,length(p));
        if(h>.94)glow+=1.-smoothstep(.0,.143,abs(p.x)+abs(p.y)+49.*abs(p.x*p.y));
        return glow*(.65+.35*sin(clock*2.+h*42.))*step(1.-density,h);
      }
      void main() {
        vec3 d=normalize(direction);
        vec2 a=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
        float y=d.y*mix(1.,1.40,lobby);
        vec3 c;
        if(night>.5) {
          float winding=.027*sin(5.*a.x+sin(1.7*a.x)+3.*d.y);
          c=mix(vec3(.19,.076,.421),vec3(.009,.019,.146),smoothstep(-.04,.23,y+winding));
          c=mix(c,vec3(.003,.008,.042),smoothstep(.14,.66,y));
          // Thin, transparent bands of light above the lagoon.
          float wave=.18+.061*sin(a.x*6.+clock*.102)+.032*sin(a.x*16.-clock*.167);
          float curtain=y-wave;
          float streak=.71+.16*sin(151.*a.x-clock*.53)+.13*sin(a.x*293.+clock*.35);
          float veil=smoothstep(-.052,.025,curtain)*exp(-max(0.,curtain)*14.);
          c+=mix(vec3(.27,.048,.37),vec3(.022,.27,.30),.5+.5*sin(a.x*8.+clock*.3))*veil*streak;
          vec2 orbit=skyDisc(d,normalize(vec3(mix(.556,-.53,lobby),mix(.139,.11,lobby),-1.)));
          float moon=length(orbit);
          c+=vec3(.16,.29,.42)*exp(-moon*10.);
          c+=vec3(.41,.64,.75)*exp(-abs(moon-.039)*90.);
          if(moon<.044) {
            vec2 m=orbit/.042;
            float pits=1.-smoothstep(.146,.175,length(m-vec2(.47,-.18)));
            pits+=1.-smoothstep(.071,.095,length(m-vec2(.23,-.51)));
            pits+=1.-smoothstep(.098,.118,length(m-vec2(-.41,.46)));
            vec3 pearl=mix(vec3(1.13,.84,.41),vec3(1.25,1.15,.82),.5+.5*m.y);
            pearl-=vec3(.034,.094,.105)*pits;
            c=mix(c,pearl,1.-smoothstep(.041,.043,moon));
          }
          c+=vec3(.74,.91,1.)*(stars(a,20.,.65)+stars(a,42.,.34)*.60)*smoothstep(.0,.10,y)*smoothstep(.043,.055,moon);
          // A short shooting star, with a long quiet interval between passes.
          float pass=mod(clock,12.);
          vec2 tail=a-vec2(.17-.39*pass,.294-.128*pass);
          tail.y-=tail.x*.328;
          c+=vec3(.55,.81,1.)*exp(-abs(tail.y)*580.-max(0.,tail.x)*16.)*
             smoothstep(-.004,.0,tail.x)*(1.-smoothstep(.8,1.35,pass));
        } else if(dusk>.5) {
          c=mix(vec3(1.,.60,.27),vec3(1.,.208,.204),smoothstep(-.02,.16,y));
          c=mix(c,vec3(.27,.087,.48),smoothstep(.097,.37,y));
          c=mix(c,vec3(.052,.038,.28),smoothstep(.3,.77,y));
          vec3 sunDir=normalize(vec3(mix(.29,-.51,lobby),mix(.127,.103,lobby),-1.));
          float sun=length(skyDisc(d,sunDir));
          c+=vec3(.75,.47,.15)*exp(-6.*sun)+vec3(.47,.36,.24)*exp(-24.*sun);
          c=mix(c,vec3(1.,1.,.795),1.-smoothstep(.043,.046,sun));
          c+=vec3(.13,.09,.08)*pow(max(0.,dot(d,sunDir)),12.)*exp(-abs(y-.127)*120.);
          c+=vec3(.79,.75,.82)*stars(a,27.,.20)*smoothstep(.30,.64,y);
        } else {
          c=mix(vec3(.57,.936,1.),vec3(.014,.486,1.),smoothstep(-.045,.2,y));
          c=mix(c,vec3(.007,.175,.77),smoothstep(.10,.51,y));
          c+=vec3(.46,.27,.11)*pow(max(0.,dot(d,normalize(vec3(-.59,.39,-.8)))),21.);
          // A faint ring of colours over the distant shoreline.
          vec2 arc=vec2(a.x+mix(.018,.26,lobby),a.y+.146);
          float band=(length(arc)-.401)*29.;
          vec3 spectrum=.54+.46*cos(3.75*band+vec3(-2.1,.02,1.85));
          float opacity=(1.-smoothstep(.61,1.,abs(band)))*smoothstep(.007,.14,d.y);
          c+=spectrum*opacity*.145;
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  mesh.frustumCulled=false;
  mesh.renderOrder=-4;
  return mesh;
}

// A repeatable height field, its slopes and refracted light patterns fit in
// a single small texture. Only the UVs move. No per-frame canvas uploads.
let seaMap;
function waveTexture() {
  if (!seaMap) {
    const n=256, tile=document.createElement('canvas');
    tile.width=tile.height=n;
    const ctx=tile.getContext('2d');
    const img=ctx.createImageData(n,n);
    const h=new Float32Array(n*n);
    const mix=(a,b,t)=>a+(b-a)*t;
    const blend=t=>t*t*(3-2*t);
    for(const [freq,gain] of [[5,.56],[11,.26],[23,.134],[47,.062]]) {
      const grid=new Float32Array(freq*freq);
      for(let i=0;i<grid.length;i++)grid[i]=hash(i,freq);
      for(let j=0;j<n;j++){
        const y=j*freq/n, iy=Math.floor(y), fy=blend(y-iy);
        const a=iy*freq,b=((iy+1)%freq)*freq;
        for(let i=0;i<n;i++){
          const x=i*freq/n, ix=Math.floor(x), fx=blend(x-ix), k=(ix+1)%freq;
          h[i+j*n]+=gain*mix(mix(grid[a+ix],grid[a+k],fx),mix(grid[b+ix],grid[b+k],fx),fy);
        }
      }
    }
    const cells=12;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
      const k=i+j*n;
      img.data[4*k]=128+1630*(h[j*n+(i+1)%n]-h[j*n+(i+n-1)%n]);
      img.data[4*k+1]=128+1630*(h[i+((j+1)%n)*n]-h[i+((j+n-1)%n)*n]);
      img.data[4*k+2]=h[k]*255;
      const x=i*cells/n,y=j*cells/n;
      let a=4,b=4;
      for(let u=Math.floor(x)-1;u<=Math.floor(x)+1;u++) {
        for(let v=Math.floor(y)-1;v<=Math.floor(y)+1;v++) {
          const id=(u+cells)%cells+(v+cells)%cells*cells;
          const dx=x-u-.14-hash(id,11)*.72, dy=y-v-.14-hash(id,5)*.72;
          const r=dx*dx+dy*dy;
          if(r<a){b=a;a=r;}else if(r<b)b=r;
        }
      }
      img.data[4*k+3]=128+127*Math.exp(-15*(b-a));
    }
    ctx.putImageData(img,0,0);
    seaMap=tile;
  }
  const waves=new T.CanvasTexture(seaMap);
  waves.wrapS=waves.wrapT=T.RepeatWrapping;
  waves.anisotropy=2;
  return waves;
}

export function waterPlane(lobby) {
  const waves=waveTexture();
  const material = new T.ShaderMaterial({
    defines:lobby?{MIRROR_SHORE:1}:{},
    uniforms:{...cycle(), waves:{value:waves}, shore:{value:null}, mirror:{value:new T.Matrix4()}},
    vertexShader:`
      varying vec3 world;
      #ifdef MIRROR_SHORE
        uniform mat4 mirror;
        varying vec4 reflection;
      #endif
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        #ifdef MIRROR_SHORE
          reflection=mirror*vec4(world,1.);
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      ${ambience}
      varying vec3 world;
      uniform sampler2D waves;
      #ifdef MIRROR_SHORE
        uniform sampler2D shore;
        varying vec4 reflection;
      #endif
      void main(){
        vec2 p=world.xz;
        vec3 view=world-cameraPosition;
        float dist=length(view);
        float farSea=smoothstep(7.,47.,dist);
        vec2 towards=normalize(view.xz);
        float t=mod(clock,4096.);
        vec4 swell=texture2D(waves,p*vec2(.045,.054)+vec2(-.011,.027)*t);
        vec4 wave=texture2D(waves,vec2(-p.y,p.x)*.119+vec2(.028,-.007)*t+.066*swell.b);
        vec4 cap=texture2D(waves,p*vec2(.238,.312)+t*vec2(.021,.024)+wave.rg*.034);
        vec2 normal=(swell.rg-.5)*.88+(wave.gr-.5)*.55+(cap.rg-.5)*.23;
        float ridge=dot(normal,towards);
        float bright=dot(normal,normalize(vec2(-.42,-1.)));
        float high=swell.b*.60+wave.b*.4;
        float caustic=max(0.,2.*swell.a-1.)*max(0.,2.*wave.a-.76);
        float foam=smoothstep(.61,.68,high+.19*ridge);
        float sparkle=smoothstep(.249,.489,bright+.2*(cap.b-.5));
        float flash=smoothstep(.396,.50,bright+.15*wave.b);
        vec3 water, haze, shine;
        float fresnel=pow(1.-clamp(-view.y/dist+.22*ridge,0.,1.),3.);
        float glitter;
        #ifdef MIRROR_SHORE
          vec2 reflectAt=reflection.xy/reflection.w*.5+.5;
          vec2 jitter=normal*vec2(.024,.086)+vec2(.018,.09)*(high-.49);
          vec3 objects=texture2D(shore,clamp(reflectAt+jitter,.001,.999)).rgb;
          float sunX=dusk>.5?-.51:-.56;
        #else
          vec3 objects=vec3(.004,.042,.13);
          float sunX=dusk>.5?.29:.39;
        #endif
        float track=dot(towards,normalize(vec2(sunX,-1.)));
        glitter=smoothstep(.946,1.,track+normal.x*.046)*(.27+smoothstep(.12,.56,ridge+.29*wave.b));
        if(night>.5) {
          water=mix(vec3(.007,.028,.135),vec3(.039,.202,.36),high+ridge*.32);
          water+=vec3(.34,.09,.32)*pow(.5+.5*sin(31.*towards.x+ridge*1.65+cos(5.*towards.y)),6.)*
                 smoothstep(.33,.82,.45+ridge);
          water+=vec3(.20,.58,.72)*glitter*.71;
          haze=vec3(.15,.095,.34);
          shine=vec3(.36,.93,1.);
        } else if(dusk>.5) {
          water=mix(vec3(.045,.140,.37),vec3(.56,.27,.48),high+ridge*.26);
          water+=vec3(.91,.43,.12)*glitter;
          haze=vec3(1.,.55,.34);
          shine=vec3(1.,.82,.49);
        } else {
          vec3 shallow=mix(vec3(.002,.267,.62),vec3(.006,.91,.697),smoothstep(.0,.88,high+.33*ridge));
          water=mix(shallow,vec3(.001,.223,.577),farSea*.84);
          water+=vec3(.025,.12,.16)*smoothstep(.22,.43,ridge+.06);
          water+=vec3(.014,.09,.17)*fresnel;
          haze=vec3(.62,.89,.95);
          shine=vec3(1.,.995,.875);
        }
        #ifdef MIRROR_SHORE
          float reflectivity=mix(.085,.345,fresnel)+.118*farSea;
          if(night>.5)reflectivity=.43+.38*fresnel;
          if(dusk>.5)reflectivity=.23+.39*fresnel;
          water=mix(water,objects,reflectivity);
        #endif
        water+=vec3(.16,.41,.39)*(caustic*.60+foam*.17)*(1.-farSea*.85)*(1.-night*.73);
        water+=shine*(.71*sparkle+.36*flash)*(1.-night*.43);
        water=mix(water,haze,smoothstep(55.,130.,dist));
        gl_FragColor=vec4(water,1.);
        #include <colorspace_fragment>
      }`
  });
  material.addEventListener('dispose',()=>waves.dispose());
  const mesh=new T.Mesh(new T.PlaneGeometry(320,320),material);
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=-1.6;
  return mesh;
}

// Only the title screen has a large expanse of water. The reflected scenery
// moves slowly, so refresh it independently from the full-speed wave shader.
export function shoreReflection(scene,water) {
  const plane=water.position.y;
  const reflected=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(512,320);
  const look=new T.Vector3();
  const u=water.material.uniforms;
  u.shore.value=target.texture;
  let last=-Infinity;
  const update=(time,renderer,camera,lite)=>{
    if(time>=last && time-last<(lite?.67:.10))return;
    last=time;
    reflected.copy(camera,false);
    reflected.layers.set(1);
    reflected.position.y=2*plane-camera.position.y;
    camera.getWorldDirection(look);
    look.y=-look.y;
    reflected.lookAt(look.add(reflected.position));
    reflected.projectionMatrix.elements[9]*=-1;
    reflected.updateMatrixWorld();
    u.mirror.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    const prev=renderer.getRenderTarget();
    const automatic=renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(target);
    try {
      renderer.render(scene,reflected);
    } finally {
      renderer.setRenderTarget(prev);
      renderer.shadowMap.autoUpdate=automatic;
    }
  };
  update.refresh=()=>{last=-Infinity;};
  water.material.addEventListener('dispose',()=>target.dispose());
  return update;
}
