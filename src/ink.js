import * as T from '../vendor/three.module.js';
import { COLS, ROWS, PALETTE, stage } from './court.js';

// The simulation sends only the occupied cells. Reconstruct a liquid edge,
// a normal for the raised rim and little bubbles on the GPU at screen scale.
export function coatCourt(material, field) {
  const seconds={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.inkField={value:field};
    shader.uniforms.mintColor={value:new T.Color(PALETTE[0])};
    shader.uniforms.peachColor={value:new T.Color(PALETTE[1])};
    shader.uniforms.seconds=seconds;
    shader.uniforms.sunset={value:stage===1?1:0};
    shader.uniforms.evening={value:stage===2?1:0};
    shader.fragmentShader=`
      uniform sampler2D inkField;
      uniform vec3 mintColor;
      uniform vec3 peachColor;
      uniform float seconds;
      uniform float sunset;
      uniform float evening;
      float hashPoint(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float cavity=diffuseColor.a;
      diffuseColor.a=1.;
      vec2 units=vec2(${COLS}.0,${ROWS}.0);
      vec2 p=vMapUv*units;
      float phase=seconds*.86;
      vec2 distort=vec2(sin(p.y*1.87+p.x*.32+.24*sin(phase)),cos(p.x*1.86-p.y*.53));
      vec2 uv=vMapUv + (.092*distort+.045*vec2(sin(3.9*p.y),sin(3.4*p.x)))/units;
      vec2 dx=vec2(.71/units.x,0.);
      vec2 dz=vec2(0.,.71/units.y);
      vec2 mx=texture2D(inkField,uv-dx).rg,px=texture2D(inkField,uv+dx).rg;
      vec2 mz=texture2D(inkField,uv-dz).rg,pz=texture2D(inkField,uv+dz).rg;
      vec2 mask=texture2D(inkField,uv).rg*.40+.15*(mx+px+mz+pz);
      float strength=mask.x+mask.y;
      float aa=clamp(fwidth(strength)*.61,.026,.22);
      float wetness=smoothstep(.413-aa,.413+aa,strength);
      float side=smoothstep(-.036,.036,mask.g-mask.r);
      float own=mix(mask.r,mask.g,side);
      vec2 selector=mix(vec2(1.,0.),vec2(0.,1.),side);
      vec2 slope=vec2(dot(mx-px,selector),dot(mz-pz,selector));
      float seam=1.-smoothstep(.024,.32,abs(mask.g-mask.r));
      float lip=1.-smoothstep(.44,.91,own);
      float meniscus=smoothstep(.43,.61,own)*(1.-smoothstep(.61,.88,own));
      vec2 crest=slope*(.78*lip-.15*meniscus);
      vec2 wave=vec2(sin(p.x*.56+sin(p.y*.59)+phase),cos(p.y*.91-p.x*.28+phase*.81));
      vec3 soda=mix(mintColor,peachColor,side);
      float swirl=sin(p.x*.41+p.y*.33+wave.y*1.4)+sin(p.y*.6-wave.x*1.2);
      vec3 liquid=soda*(.914+.051*swirl-.34*lip-.105*seam);
      liquid+=vec3(.025,.059,.075)*smoothstep(.4,1.8,swirl);
      // Paired specular dots with a faint shadow imply trapped air.
      vec2 cell=floor(p*.61);
      float seed=hashPoint(cell);
      vec2 offset=fract(p*.61)-.23-.54*vec2(hashPoint(cell+1.),hashPoint(cell+3.));
      float r=(.026+.049*hashPoint(cell+9.))*(1.+.14*sin(seconds*2.+seed*356.));
      float fw=clamp(fwidth(p.x)*.28,.002,.085);
      vec2 bead=offset*vec2(.89,1.04);
      float bd=length(bead);
      float spot=(1.-smoothstep(r-fw,r+fw,bd))*step(.72,seed)*smoothstep(.51,.88,own);
      float sparkle=1.-smoothstep(.08*r,.54*r+fw,length(bead+vec2(.32,-.38)*r));
      float contour=smoothstep(.57*r,.96*r,bd);
      liquid+=spot*(vec3(.78,.83,.85)*sparkle+vec3(.14,.18,.19)*(1.-contour)-.20*contour*soda);
      liquid+=meniscus*(.095+.32*max(0.,dot(slope,vec2(-.59,.81))))*vec3(.77,.95,1.);
      diffuseColor.rgb*=1.-.235*smoothstep(.08,.50,strength);
      diffuseColor.rgb=mix(diffuseColor.rgb,liquid,wetness);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.367+swirl*.032,wetness);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 tilt=(crest+wave*.042+distort*.021)*wetness;
      normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,-tilt.y));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 gaze=normalize(vViewPosition);
      float f=pow(1.-clamp(dot(gaze,normal),.0,1.),3.);
      vec3 env=mix(vec3(.065,.31,.51),vec3(.76,.32,.095),sunset);
      env=mix(env,vec3(.136,.108,.36),evening);
      vec3 gloss=f*(env*.83+vec3(.085))+soda*(.053+.21*evening);
      // Keep both team colours legible in the marina's orange backlight.
      vec3 litInk=outgoingLight+gloss;
      litInk=mix(litInk,litInk*.68+liquid*.406,sunset);
      outgoingLight=mix(outgoingLight,litInk,wetness);
      outgoingLight*=mix(vec3(.19,.27,.41),vec3(1.),cavity);
      #include <opaque_fragment>
      // RGB stays opaque. Alpha is the reflection mask in the scene target.
      gl_FragColor.a=1.-wetness*.88;
    `);
  };
  return seconds;
}
