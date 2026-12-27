import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader, Scene, Vector3} from '../public/vendor/three.module.js';
import {Splashes} from '../public/src/splashes.js';
import {covers, setStage} from '../public/src/court.js';

test('the exported mascot carries smooth colour and normal data on every joint',async()=>{
  const file=await readFile(new URL('../public/assets/mochi.glb',import.meta.url));
  const bytes=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
  const {scene}=await new GLTFLoader().parseAsync(bytes,'');
  const helmet=scene.getObjectByName('Helmet');
  assert(helmet);
  const materials=new Set();
  let shaded=false;
  scene.traverse(node=>{
    if(!node.isMesh)return;
    const {position,normal,color}=node.geometry.attributes;
    assert.equal(position.count,normal.count);
    assert.equal(position.count,color.count);
    assert.equal(node.material.vertexColors,true);
    assert(node.geometry.index);
    if(node.parent===helmet)materials.add(node.material.name);
    for(let i=0;i<color.count;i++) {
      if(color.getX(i)<.86)shaded=true;
    }
  });
  assert(shaded);
  for(const name of ['Visor','Porcelain','DeepSoda','Soda'])assert(materials.has(name),name);
});

test('bursts use a bounded pool and slide off scenery after a few seconds',()=>{
  setStage(0);
  const scene=new Scene(), wet=new Splashes(scene);
  const {x,y,z,d}=covers[0];
  const instance=wet.spray;
  const fire=(team,type,x0=x)=>wet.burst({type,x:x0,y:y+.54,z:z+d/2,team});
  fire(0,'splash');
  fire(1,'blast');
  wet.update(.03);
  assert.equal(wet.spray.count,2);
  assert.equal(wet.count.value,2);
  assert(wet.center[0].w>0 && wet.center[1].w<0);
  for(let i=0;i<100;i++)fire(i%2,'splash',x+Math.sin(i)*.09);
  wet.update(.06);
  assert.equal(wet.spray,instance);
  assert(wet.spray.count<=instance.instanceMatrix.count);
  assert(wet.count.value<=wet.center.length);
  assert.equal(scene.children.length,1);
  for(let i=0;i<205;i++)wet.update(.016);
  assert.equal(wet.spray.count,0);
  assert.equal(wet.count.value,0);
  assert.equal(wet.crowns.length+wet.wall.length,0);
});

test('floor splashes use the bank normal and do not leave wall decals',()=>{
  setStage(0);
  const wet=new Splashes(new Scene());
  wet.burst({type:'splash',x:0,z:5,y:1,team:0});
  wet.update(.01);
  assert.equal(wet.count.value,0);
  assert.equal(wet.crowns.length,1);
  assert(wet.crowns[0].n.angleTo(new Vector3(0,1,0))>.1);
});
