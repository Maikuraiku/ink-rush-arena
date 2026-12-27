// Only numeric accessory IDs are exchanged. The models are already on both clients.
export const HATS=[
  {key:null,name:'そのまま'},
  {key:'Sprout',name:'ふたば'},
  {key:'Ribbon',name:'リボン'},
  {key:'Crown',name:'おうかん'},
  {key:'Sailor',name:'マリン帽'},
  {key:'Pipi',name:'ひよこ'}
];
export function hatId(value){
  return Number.isInteger(value)&&value>=0&&value<HATS.length?value:0;
}
export function hatList(list){
  return [0,1,2,3].map(i=>hatId(Array.isArray(list)?list[i]:0));
}

// Keep CPUs distinct from each other and the people in the room.
export function chooseHats(players,list){
  const humans=hatList(list),used=new Set();
  for(const p of players){
    if(!p.bot){p.hat=humans[p.seat]||0;used.add(p.hat);}
  }
  for(const p of players){
    if(!p.bot)continue;
    p.hat=[1,4,2,5,3].find(id=>!used.has(id))||0;
    used.add(p.hat);
  }
}
