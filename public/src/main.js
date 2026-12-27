import { drawLogo, drawIcons, icon } from './brand.js';
import { Display, studio } from './studio.js';
import { sound } from './effects.js';
import { NAMES, PALETTE, COURTS, clamp } from './court.js';
import { GUNS, DIFFICULTIES } from './gear.js';
import { StandardPad,navigatePad } from './pad.js';
import { protectControls } from './gestures.js';
import { HATS,hatId,hatList } from './wardrobe.js';
import { openRoom, playerFor } from './room.js';

const $ = id => document.getElementById(id);
const modal = $('modal'), home = $('home'), panel = $('panel');
const padReader=new StandardPad();
let touch = matchMedia('(pointer: coarse)').matches;
let display, showroom, gameplay, room;
let settings={stage:0,difficulty:1,gun:0,hat:0,sensitivity:1,graphics:0};
let matchSettings={},loadout=[0,0,0,0],outfits=[0,0,0,0];
let team=0, hostTeam=0, dialog='', lastFrame=0, session=0, gameModule;
let runtimeFailure=false;
let previousHomeTime=0;
const initial = new URL(location.href);
const invite = initial.searchParams.get('room')?.trim().toUpperCase();
function read(key, fallback) {
  try { return localStorage.getItem('soda:'+key) ?? fallback; } catch { return fallback; }
}
function save(key,value) { try { localStorage.setItem('soda:'+key, String(value)); } catch {} }

function audioUI() {
  $('sound').innerHTML=icon(sound.on?'sound':'muted');
  $('sound').setAttribute('aria-pressed',String(sound.on));
  $('sound').setAttribute('aria-label',sound.on?'サウンドをオフ':'サウンドをオン');
}
let prepareTimer=0;
function prepareCourt(){
  clearTimeout(prepareTimer);
  prepareTimer=setTimeout(()=>{
    if(!gameModule||gameplay||runtimeFailure||document.hidden)return;
    const id=room?playerFor(room.seat,room.members,hostTeam):2*team;
    gameModule.warmup(display,room?matchSettings.stage:settings.stage,id);
  },360);
}
function teamUI(next, animate = true) {
  team=next;
  $('mint').setAttribute('aria-pressed',String(team===0));
  $('peach').setAttribute('aria-pressed',String(team===1));
  if(animate || team)showroom.setTeam(next);
  save('team',team);
  prepareCourt();
}

function syncSettings() {
  $('current-stage').textContent=COURTS[settings.stage];
  $('current-gun').textContent=GUNS[settings.gun].name;
  display.setGraphics(settings.graphics);
  showroom.setGun(settings.gun);
  showroom.setHat(settings.hat);
  showroom.setStage(settings.stage);
  prepareCourt();
}
function controlFields(){
  return '<div class="control-fields"><div class="sensitivity"><label for="speed">視点の感度</label>'+
    '<input id="speed" type="range" min="40" max="200" step="5" value="'+Math.round(settings.sensitivity*100)+'">'+
    '<output for="speed" id="speed-read">'+Math.round(settings.sensitivity*100)+'%</output></div>'+
    '<div class="sensitivity"><label for="music">BGM音量</label>'+
    '<input id="music" type="range" min="0" max="100" step="5" value="'+Math.round(sound.music*100)+'">'+
    '<output for="music" id="music-read">'+Math.round(sound.music*100)+'%</output></div></div>';
}
function bindControls(){
  $('music').oninput=e=>{
    sound.music=Number(e.target.value)*.01;
    $('music-read').textContent=e.target.value+'%';
    save('music',sound.music);
  };
  $('speed').oninput=e=>{
    settings.sensitivity=Number(e.target.value)*.01;
    $('speed-read').textContent=e.target.value+'%';
    save('sensitivity',settings.sensitivity);
    gameplay?.sensitivity(settings.sensitivity);
  };
}
function dressUp(){
  document.body.classList.add('dressing');
  showroom.dressing(true);
  const hats=HATS.map((item,i)=>'<button data-hat="'+i+'" aria-pressed="'+(i===settings.hat)+'">'+
    '<span class="mini" style="background-position:'+i*20+'% 50%"></span>'+item.name+'</button>').join('');
  show('wardrobe','モチのきせかえ',
    '<div class="outfits'+(team?' peach':'')+'">'+hats+'</div><div class="try-actions">'+
    '<button class="pill" id="spin">'+icon('turn')+'回す</button>'+
    '<button class="chunky yellow" id="wear">決定</button></div>');
  for(const el of panel.querySelectorAll('[data-hat]'))el.onclick=()=>{
    settings.hat=hatId(Number(el.dataset.hat));
    for(const button of el.parentElement.children)button.setAttribute('aria-pressed',String(el===button));
    save('hat',settings.hat);
    showroom.setHat(settings.hat);
    showroom.greet();
  };
  $('spin').onclick=()=>showroom.spin(Math.PI*.5);
  $('wear').onclick=dismiss;
}
function customize(){
  const options=(key,labels)=>labels.map((label,index)=>
    '<button data-pref="'+key+'" data-value="'+index+'" aria-pressed="'+(settings[key]===index)+'">'+label+'</button>').join('');
  const arena=COURTS.map((name,i)=>'<span class="vista v'+i+'"></span><strong>'+name+'</strong>');
  const guns=GUNS.map((item,i)=>icon(['fizz','fan','jet'][i])+'<strong>'+item.name+'</strong><small>'+item.detail+'</small>');
  show('custom','カスタム',
    '<h3>ステージ</h3><div class="prefs stages">'+options('stage',arena)+'</div>'+
    '<h3>シューター</h3><div class="prefs guns">'+options('gun',guns)+'</div>'+
    '<h3>ボットの強さ</h3><div class="prefs levels">'+options('difficulty',DIFFICULTIES)+'</div>'+
    '<h3>画質</h3><div class="prefs levels graphics">'+options('graphics',['自動','高画質','軽量'])+'</div>'+
    controlFields()+'<button class="chunky yellow" id="save-gear">決定</button>');
  for(const el of panel.querySelectorAll('[data-pref]'))el.onclick=()=>{
    const key=el.dataset.pref;
    settings[key]=Number(el.dataset.value);
    for(const option of el.parentElement.children)option.setAttribute('aria-pressed',String(option===el));
    save(key,settings[key]);syncSettings();
  };
  $('save-gear').onclick=dismiss;
  bindControls();
}

function closePodium(){
  if(dialog!=='results')return;
  resultsResize.disconnect();
  showroom.present(null,null,settings.stage);
}
const resultsResize=new ResizeObserver(()=>{
  if(dialog==='results')showroom.resize();
});
function show(name, title, body, canClose=true) {
  closePodium();
  dialog=name;
  modal.dataset.view=name;
  $('close-form').hidden=!canClose;
  panel.innerHTML='<h2 id="modal-title">'+title+'</h2>'+body;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  panel.scrollTop=0;
}
function hide() {
  closePodium();
  if(dialog==='wardrobe'){
    document.body.classList.remove('dressing');
    showroom.dressing(false);
  }
  dialog='';
  if (modal.open) modal.close();
}
function clearLink() {
  const url = new URL(location.href);
  if (!url.searchParams.has('room')) return;
  url.searchParams.delete('room');
  history.replaceState(null,'',url);
}
function leave() {
  session++;
  hide();
  const oldRoom=room;
  room=null;
  oldRoom?.close();
  gameplay?.dispose();
  gameplay=null;
  $('game').hidden=true;
  home.hidden=false;
  document.body.classList.remove('playing');
  clearLink();
  prepareCourt();
  showroom.resize();
  previousHomeTime=0;
  $('solo').focus({preventScroll:true});
}
function message(text) {
  show('notice','お知らせ','<p id="explanation"></p><button class="chunky yellow" id="ok">ロビーに戻る</button>');
  $('explanation').textContent=text;
  $('ok').onclick=leave;
}
function dismiss() {
  if (dialog==='scan' && room) {waiting();return;}
  if (dialog==='pause') { hide();gameplay?.resume();return; }
  if (['results','waiting','online','notice','connecting'].includes(dialog)) { leave();return; }
  hide();
}
function instructions() {
  const desktop = [
    ['動く・狙う','WASDで移動。マウスで視点を回し、左クリック長押しで連射します。'],
    ['ジャンプ','Spaceでジャンプ。低い柵を飛び越えられます。'],
    ['潜る','自分の色の上でShiftを長押し。高速移動しながらインクを補充します。'],
    ['ソーダボム','Qで投げます。8秒ごとに使えます。'],
    ['ラッシュ','200 m²塗るとチャージ完了。Eを押すと5秒間インクを使わず連射速度もアップ！'],
    ['メニュー','Escまたは右上のボタン。マウスを使わないときは矢印キーで照準を動かし、Fで撃てます。']
  ];
  const mobile = [
    ['動く','画面左のスティックで移動します。横向きにすると広く見渡せます。'],
    ['狙って撃つ','画面右をドラッグして視点を回します。照準ボタンを押したままドラッグすると連射できます。'],
    ['潜る','自分の色の上でしずくボタンを長押し。高速移動しながらインクを補充します。'],
    ['ジャンプ','上向きのボタンで低い柵を飛び越えます。'],
    ['ソーダボム','ボムボタンで投げます。8秒ごとに使えます。'],
    ['ラッシュ','200 m²塗るとチャージ完了。雷マークを押すと5秒間インクを使わず連射速度もアップ！']
  ];
  const rows=touch?mobile:desktop;
  show('help','あそびかた','<p>2対2で90秒。広く塗ったチームの勝ち！ 相手のインクに当たっても、スタート地点ですぐに復活します。</p><dl class="how">'+
    rows.map(([title,info])=>'<div><dt>'+title+'</dt><dd>'+info+'</dd></div>').join('')+
    '</dl><p class="note">橋の上も下も別々に塗れます。昼は正面の坂、夕方は左右の坂、夜は星の発射台で上へ。自分の色に潜ってからジャンプすると、助走を生かして遠くまで飛べます。</p>'+
    '<p class="note">標準ゲームパッドは左右スティックで移動・照準、RTで射撃、LTで潜水。Aでジャンプ、RBでボム、Yでラッシュ、メニューボタンで一時停止。</p>'+
    '<p class="note">友だちとは2〜4人で遊べます。足りない人数はボットが担当します。</p>');
}

function online(code='') {
  show('online','友だちと対戦',
    '<p>2〜4人で遊べます。招待リンクを送るか、受け取ったコードで参加しよう。</p>'+
    '<button class="chunky yellow" id="create">'+icon('friends')+'ルームを作る</button>'+
    '<hr class="line"><form id="entry"><label for="code">ルームコードで参加</label>'+
    '<div class="enter"><input id="code" maxlength="6" minlength="6" autocomplete="off" placeholder="英数字6文字" spellcheck="false" autocapitalize="characters" required>'+
    '<button id="join" class="pill">参加する</button></div></form><p class="error" id="error" role="status"></p>');
  $('code').value=code;
  $('entry').onsubmit=e=>{e.preventDefault();void connect($('code').value.trim().toUpperCase());};
  $('create').onclick=()=>connect();
  if(code) $('join').focus();
}

async function connect(code) {
  if(dialog!=='online')return;
  const current=++session;
  const joinCode=code || '';
  $('error').textContent=joinCode?'ルームに接続中…':'ルームを作成中…';
  $('create').disabled=$('join').disabled=true;
  try {
    const opened=await openRoom(joinCode);
    if(current!==session) { opened.close();return; }
    room=opened;
    hostTeam=team;
    loadout=[settings.gun,0,0,0];
    outfits=[settings.hat,0,0,0];
    matchSettings={stage:settings.stage,difficulty:settings.difficulty};
    waiting();
    room.connect((packet,from)=>{
      if(room!==opened)return;
      if(packet.type==='error') {
        if(dialog==='results') {
          $('result-info').textContent='相手が退出しました。';
          if ($('again')) $('again').hidden=true;
        } else { leave();message(packet.reason); }
        return;
      }
      if(opened.host) {
        if(packet.type==='joined' && !gameplay) {
          loadout[from]=null;
          outfits[from]=0;
          publishRoster();
        }else if(packet.type==='gear' && !gameplay && [0,1,2].includes(packet.gun)){
          loadout[from]=packet.gun;
          outfits[from]=hatId(packet.hat);
          if($('start-room'))$('start-room').disabled=!opened.members.every(seat=>Number.isInteger(loadout[seat]));
        }else if(packet.type==='left') {
          if(!gameplay)publishRoster();
          else {
            gameplay.drop(from);
            room.send({type:'drop',seat:from});
            if(gameplay.over)updateRematch();
          }
        }else gameplay?.accept(packet,from);
      }else if(['start','again','roster'].includes(packet.type)){
        if(gameplay&&packet.type!=='again')return;
        hostTeam=packet.team===1?1:0;
        matchSettings={stage:[1,2].includes(packet.stage)?packet.stage:0,difficulty:[0,1,2].includes(packet.difficulty)?packet.difficulty:1};
        if(Array.isArray(packet.guns))loadout=[0,1,2,3].map(i=>[1,2].includes(packet.guns[i])?packet.guns[i]:0);
        outfits=hatList(packet.hats);
        if(packet.type==='start')startBattle();
        else {
          if(gameplay)returnToRoom();
          else waiting();
        }
      }else if(packet.type==='drop')gameplay?.drop(packet.seat);
      else gameplay?.accept(packet,from);
    });
    if(!opened.host)opened.send({type:'gear',gun:settings.gun,hat:settings.hat});
  } catch(e) {
    if(current!==session || dialog!=='online')return;
    $('error').textContent=e.message;
    $('create').disabled=$('join').disabled=false;
  }
}

function roster(type) {
  return {type,members:room.members.slice(),team:hostTeam,guns:loadout.slice(),hats:outfits.slice(),...matchSettings};
}
function publishRoster() {
  room.send(roster('roster'));
  waiting();
}
function returnToRoom() {
  gameplay?.dispose();gameplay=null;
  $('game').hidden=true;home.hidden=false;
  document.body.classList.remove('playing');
  showroom.resize();waiting();
}
function updateRematch() {
  if(!room?.host||!$('again'))return;
  $('again').textContent=room.joined?'再戦の準備をする':'ルームに戻る';
  if(!room.joined)$('result-info').textContent='友だちが退出しました。ルームに戻ると、もう一度招待できます。';
}
function waiting() {
  prepareCourt();
  const host=room.host,ready=room.joined;
  const slots=room.members;
  const myId=playerFor(room.seat,slots,hostTeam);
  const mySide=myId>=0?NAMES[Math.floor(myId/2)]:'';
  const teams=NAMES.map((name,teamId)=>{
    const members=[0,1].map(partner=>{
      const seat=slots.find(seat=>playerFor(seat,slots,hostTeam)===teamId*2+partner);
      const label=seat===undefined?'ボット':seat===room.seat?'あなた':seat===0?'ホスト':'ゲスト '+seat;
      return '<span class="'+(seat===undefined?'cpu':seat===room.seat?'you':'')+'">'+label+'</span>';
    }).join('');
    return '<div><b>'+name+'</b>'+members+'</div>';
  }).join('');
  const status=host?(ready?'対戦を開始できます。':'友だちの参加を待っています…'):'ホストの開始を待っています。';
  const rules=host?
    '<div class="room-outfit room-rules"><label>'+icon('pin')+'<select id="room-stage" aria-label="ステージ">'+
      COURTS.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></label>'+
      '<label><small>CPU</small><select id="room-level" aria-label="ボットの強さ">'+
      DIFFICULTIES.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></label></div>':
    '<div class="room-map">'+icon('pin')+COURTS[matchSettings.stage]+'<small>CPU '+DIFFICULTIES[matchSettings.difficulty]+'</small></div>';
  const canScan=host&&slots.length<4&&!['127.0.0.1','localhost'].includes(inviteURL().hostname);
  show('waiting','対戦ルーム',
    rules+
    '<div class="room-outfit"><label>'+icon('fizz')+'<select id="room-gear" aria-label="シューターを選択">'+
    GUNS.map((g,i)=>'<option value="'+i+'">'+g.name+'</option>').join('')+'</select></label>'+
    '<label>'+icon('bow')+'<select id="room-hat" aria-label="きせかえを選択">'+
    HATS.map((hat,i)=>'<option value="'+i+'">'+hat.name+'</option>').join('')+'</select></label></div>'+
    '<div class="code-line"><strong id="room-code"></strong>'+
    (canScan?'<button class="pill" id="scan" aria-label="招待用QRコードを表示">'+icon('qr')+'QR</button>':'')+
    '<small>参加 '+slots.length+' / 4人</small></div>'+
    (myId>=0?'<div class="roster">'+teams+'</div>':'')+
    '<p id="room-status" aria-live="polite"></p><div class="actions">'+
    (host&&ready?'<button class="chunky yellow" id="start-room">対戦を開始</button>':'')+
    (host&&slots.length<4?'<button class="'+(ready?'pill':'chunky yellow')+'" id="share">'+icon('copy')+'招待リンクをコピー</button>':'')+
    '<button class="pill" id="leave">ルームを出る</button></div><p id="copy-info" class="note"></p>');
  $('room-code').textContent=room.code;
  if(host){
    $('room-stage').value=String(matchSettings.stage);
    $('room-level').value=String(matchSettings.difficulty);
    $('room-stage').onchange=$('room-level').onchange=()=>{
      settings.stage=Number($('room-stage').value);
      settings.difficulty=Number($('room-level').value);
      matchSettings={stage:settings.stage,difficulty:settings.difficulty};
      save('stage',settings.stage);save('difficulty',settings.difficulty);
      syncSettings();
      room.send(roster('roster'));
    };
    if($('scan'))$('scan').onclick=scanRoom;
  }
  $('room-gear').value=String(settings.gun);
  $('room-hat').value=String(settings.hat);
  $('room-gear').onchange=$('room-hat').onchange=()=>{
    settings.gun=Number($('room-gear').value);
    settings.hat=hatId(Number($('room-hat').value));
    save('gun',settings.gun);save('hat',settings.hat);
    syncSettings();
    if(room.host){loadout[0]=settings.gun;outfits[0]=settings.hat;}
    else room.send({type:'gear',gun:settings.gun,hat:settings.hat});
  };
  $('room-status').textContent=mySide?'あなたは'+mySide+'チームです。'+status:'チームを確認しています…';
  $('leave').onclick=leave;
  if($('share'))$('share').onclick=shareRoom;
  if($('start-room'))$('start-room').disabled=!slots.every(seat=>Number.isInteger(loadout[seat]));
  if($('start-room'))$('start-room').onclick=()=>{
    $('start-room').disabled=true;
    room.send(roster('start'));
    startBattle();
  };
}
function inviteURL() {
  const url = new URL(location.href);
  url.search='';url.hash='';
  url.searchParams.set('room',room.code);
  if (room.lanHost && ['127.0.0.1','localhost'].includes(url.hostname)) {
    url.hostname=room.lanHost;
  }
  return url;
}
async function scanRoom(){
  const url=inviteURL(),current=room;
  show('scan','スマホで参加',
    '<canvas id="invite-qr" aria-label="対戦ルームの招待QRコード"></canvas>'+
    '<p id="scan-note">カメラで読み取って「参加する」を押してね。</p>'+
    '<button id="scan-return" class="chunky yellow">ルームに戻る</button>');
  const canvas=$('invite-qr');
  $('scan-return').onclick=dismiss;
  try{
    const {drawInvite}=await import('./invite.js');
    if(room===current&&canvas.isConnected)drawInvite(canvas,url.href);
  }catch{
    if(room===current&&canvas.isConnected){
      canvas.hidden=true;
      $('scan-note').textContent='QRコードを表示できません。ルームで招待リンクをコピーしてください。';
    }
  }
}
async function shareRoom() {
  const url=inviteURL();
  const label=$('copy-info');
  label.classList.remove('manual-copy');
  label.textContent='';
  if (['127.0.0.1','localhost'].includes(url.hostname)) {
    label.textContent='同じWi-Fiの相手には、起動画面のLAN用URLとこのコードを送ってください。';
  }
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url.href);
    else {
      const field=document.createElement('textarea');
      field.value=url.href;
      panel.append(field);field.select();
      const copied=document.execCommand('copy');field.remove();
      if(!copied)throw Error();
    }
    if(label.isConnected) label.textContent='コピーしました。'+label.textContent.replace(/^コピーしました。/,'');
  } catch {
    label.textContent='招待リンク　'+url.href;label.classList.add('manual-copy');
  }
}

function pause() {
  if(!gameplay || gameplay.over || dialog) return;
  gameplay.pause();
  show('pause',room?'対戦メニュー':'ひとやすみ',
    '<p>'+(room?'メニューを開いている間も試合は進みます。'+(room.host?'ホストが退出すると全員の対戦が終了します。':'退出後はボットが引き継ぎます。'):'バトルを一時停止しています。')+'</p>'+
    controlFields()+'<div class="actions"><button id="resume" class="chunky yellow">バトルに戻る</button><button id="mute-match" class="pill"></button><button id="quit" class="pill">ロビーに戻る</button></div>');
  bindControls();
  const update=()=>{$('mute-match').textContent=sound.on?'サウンドをオフにする':'サウンドをオンにする';};
  $('mute-match').onclick=()=>{toggleSound();update();};
  update();
  $('resume').onclick=dismiss;
  $('quit').onclick=leave;
}

function results(match, playerId) {
  if (!gameplay) return;
  const me=match.players[playerId], mine=me.team;
  const counts=match.paint.counts;
  const won=counts[mine]>counts[1-mine], draw=counts[0]===counts[1];
  const [a,b]=match.paint.resultLabels();
  sound.play(won?'win':'lose');
  const title=draw?'引き分け！':NAMES[won?mine:1-mine]+'の勝ち！';
  const canRepeat=!room || room.host;
  const paintM2=p=>Math.round(p.points*.0625);
  const mode=room?'multi':'solo';
  const best=Number(read(mode+'-best',0))||0;
  const high=paintM2(me)>best;
  if(high)save(mode+'-best',paintM2(me));
  const cards=match.players.map(p=>{
    const name=p.id===playerId?'あなた':p.bot?['ライム','ユズ','ベリー','モモ'][p.id]+' CPU':p.seat===0?'ホスト':'ゲスト '+p.seat;
    return '<div class="score-player side-'+p.team+(p.id===playerId?' mine':'')+'"><b>'+name+'</b>'+
      '<strong>'+paintM2(p)+' <small>m²</small></strong><span>'+p.tags+'</span></div>';
  }).join('');
  const label=draw?'DRAW!':won?'WIN!':'LOSE…';
  show('results',title,'<div class="end-title '+(won?'victory':'')+'">'+label+'</div>'+
    '<div class="result-row'+(a.length>4||b.length>4?' close-score':'')+'"><strong>ミント '+a+'%</strong><strong>'+b+'% ピーチ</strong></div>'+
    '<div class="result-bar"><i style="width:'+a+'%"></i><i style="width:'+b+'%"></i></div>'+
    '<div class="stats"><canvas id="result-map" width="180" height="252" aria-label="最終マップ"></canvas>'+
    '<div class="lines"><div class="score-player score-head"><span>メンバー</span><span>塗った面積</span><span>KO</span></div>'+cards+'</div></div>'+
    '<div class="best">'+(high?'★ 自己ベスト更新！':'自己ベスト')+' '+Math.max(best,paintM2(me))+' m²</div>'+
    '<p id="result-info" class="note" role="status"></p><div class="actions">'+
    (canRepeat?'<button class="chunky yellow" id="again">もう一度遊ぶ</button>':'')+
    '<button id="back" class="pill">ロビーに戻る</button></div>',false);
  $('result-map').getContext('2d').drawImage($('map'),0,0);
  const pair=draw?[match.players[0],match.players[2]]:
    match.players.filter(p=>p.team===(won?mine:1-mine));
  showroom.present(modal,pair,match.options.stage);
  resultsResize.observe(modal);
  previousHomeTime=0;
  $('back').onclick=dismiss;
  if (!canRepeat) $('result-info').textContent='ホストが再戦を選ぶと対戦ルームに戻ります。';
  updateRematch();
  if($('again')) $('again').onclick=()=>{
    if (room?.closed) { leave();return; }
    if(room) {
      room.locked=false;
      room.send(roster('again'));
      returnToRoom();
    }else{
      gameplay.dispose();gameplay=null;
      startBattle();
    }
  };
}

function startBattle() {
  if (gameplay || !gameModule)return;
  clearTimeout(prepareTimer);
  hide();
  document.getSelection()?.removeAllRanges();
  home.hidden=true;
  $('game').hidden=false;
  document.body.classList.add('playing');
  const chosen=room?Math.floor(playerFor(room.seat,room.members,hostTeam)/2):team;
  const options=room?{...matchSettings,loadout:loadout.slice(),hats:outfits.slice(),sensitivity:settings.sensitivity}:
    {...settings,loadout:[settings.gun],hats:[settings.hat]};
  document.documentElement.style.setProperty('--team',PALETTE[chosen]);
  try {
    gameplay=gameModule.start({display,room,team:room?hostTeam:chosen,options,onPause:pause,onResult:results,touch});
  } catch(e) { console.error(e);leave();message('バトルを開始できませんでした。ページを再読み込みしてください。'); }
}

function toggleSound() {
  sound.on=!sound.on;save('sound',sound.on?'1':'0');audioUI();
  sound.unlock();sound.play('tap');
}
function bind() {
  protectControls(document);
  $('dress').onclick=dressUp;
  $('custom').onclick=customize;
  $('location').onclick=customize;
  $('solo').onclick=startBattle;
  $('friends').onclick=()=>online();
  $('menu').onclick=pause;
  $('help').onclick=instructions;
  $('sound').onclick=toggleSound;
  $('mint').onclick=()=>teamUI(0);
  $('peach').onclick=()=>teamUI(1);
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=async()=>{
    try {
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { $('full').hidden=true; }
  };
  document.addEventListener('fullscreenchange',()=>$('full').setAttribute('aria-label',document.fullscreenElement?'全画面を終了':'全画面表示'));
  $('close-form').onsubmit=e=>{e.preventDefault();dismiss();};
  modal.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  modal.addEventListener('click',e=>{if(e.target===modal&&dialog!=='results')dismiss();});
  document.addEventListener('pointerdown',e=>{
    document.body.classList.remove('pad-nav');
    if(!gameplay)touch=e.pointerType==='touch'||e.pointerType==='pen';
    sound.unlock();
    if(e.target.closest('button') && !e.target.closest('#game'))sound.play('tap');
  },{passive:true,capture:true});
  document.addEventListener('keydown',()=>sound.unlock());
  let drag=null;
  const pet=$('pet');
  pet.onpointerdown=e=>{pet.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,total:0};};
  pet.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId)return;
    const delta=e.clientX-drag.x;drag.x=e.clientX;drag.total+=Math.abs(delta);
    showroom.spin(delta*.018);
  };
  pet.onpointerup=()=>{if(drag && drag.total<6){showroom.greet();sound.play('jump');}drag=null;};
  pet.onpointercancel=()=>{drag=null;};
  pet.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key))showroom.spin(e.key==='ArrowLeft'?-.52:.52);
    if(['Enter',' '].includes(e.key)){showroom.greet();sound.play('jump');}
  };
  addEventListener('resize',()=>{showroom.resize();gameplay?.resize();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)sound.stopMusic();
    if(document.hidden && gameplay && !room && !gameplay.over)pause();
    lastFrame=0;
  });
  $('world').addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    failure('3D表示が中断されました。ページを再読み込みしてください。');
  });
}

function loop(now) {
  if(runtimeFailure)return;
  const dt=lastFrame?Math.max(0,(now-lastFrame)*.001):0;
  lastFrame=now;
  const pad=padReader.read();
  if(pad?.active&&navigator.userActivation?.hasBeenActive)sound.unlock();
  if(dialog||!gameplay)navigatePad(pad,modal,dialog,dismiss);
  else if(pad?.menu)pause();
  else gameplay.setPad(pad);
  if(gameplay)gameplay.frame(now,dt);
  if((!gameplay||dialog==='results') && !document.hidden && now-previousHomeTime>30) {
    previousHomeTime=now;
    showroom.draw(now*.001);
  }
  requestAnimationFrame(loop);
}
function failure(text) {
  runtimeFailure=true;
  room?.close();gameplay?.dispose();hide();
  home.hidden=$('game').hidden=true;$('loading').hidden=false;
  $('load-message').textContent=text;
  $('reload').hidden=false;$('reload').onclick=()=>location.reload();
}
async function boot() {
  drawIcons();
  sound.music=Number(read('music',.65));
  sound.on=read('sound','1')!=='0';
  audioUI();
  display=new Display($('world'));
  const [stage, module] = await Promise.all([studio(display),import('./battle.js'),drawLogo($('title-art'))]);
  showroom=stage;
  gameModule=module;
  bind();
  teamUI(read('team','0')==='1'?1:0,false);
  for(const key of ['stage','difficulty','gun','graphics']) {
    const v=Number(read(key,settings[key]));
    if(Number.isInteger(v)&&v>=0&&v<=2)settings[key]=v;
  }
  settings.sensitivity=clamp(Number(read('sensitivity',1))||1,.4,2);
  settings.hat=hatId(Number(read('hat',0)));
  syncSettings();
  showroom.draw(performance.now()*.001);
  $('loading').hidden=true;
  home.hidden=false;
  sound.prepareMusic();
  if(invite && /^[A-Z0-9]{6}$/.test(invite))online(invite);
  requestAnimationFrame(loop);
}
boot().catch(error=>{
  console.error(error);
  failure('3Dデータを読み込めませんでした。WebGL 2が有効なブラウザーで再読み込みしてください。');
});
