import { WIDTH,LENGTH,covers,inside,elevation } from './court.js';
import { GUNS } from './gear.js';

export const BOMB_SPLASH=3.55;

// Use the same semi-implicit integration for the host and the landing guide.
// This test only knows the stage. A moving opponent can intercept the bomb.
export function fly(b,dt){
  b.life-=dt;
  b.vy-=(b.bomb?17.5:GUNS[b.gun].gravity)*dt;
  b.x+=b.vx*dt;
  b.y+=b.vy*dt;
  b.z+=b.vz*dt;
  if(Math.abs(b.x)>WIDTH/2||Math.abs(b.z)>LENGTH/2||b.life<=0)return false;
  if(b.y<=elevation(b.x,b.z)+.09)return false;
  for(const box of covers)if(b.y<box.y+box.h&&inside(box,b.x,b.z,.05))return false;
  return true;
}

export function landing(shot,step){
  const to={...shot};
  for(let count=0;count<90;count++)if(!fly(to,step))break;
  return to;
}
