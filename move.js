'use strict';
const page=new URL(location.href);
const invite=page.searchParams.has('room')||page.searchParams.has('motion')||/^#(?:room|motion|gyro|pad)=/i.test(page.hash);
if(page.search||page.hash){
  try{history.replaceState(null,'',page.pathname);}catch{}
}
document.getElementById('invite').hidden=!invite;
const play=document.getElementById('play');
const copy=document.getElementById('copy');
const label=copy.querySelector('span');
const field=document.getElementById('address');
copy.hidden=false;
let timer;
copy.addEventListener('click',async()=>{
  clearTimeout(timer);
  try{
    await navigator.clipboard.writeText(play.href);
    label.textContent='コピーしました！';
    field.hidden=true;
    timer=setTimeout(()=>{label.textContent='新しいURLをコピー';},2400);
  }catch{
    field.value=play.href;
    field.hidden=false;
    label.textContent='下のURLを選択してコピー';
    field.focus();field.select();
  }
});
