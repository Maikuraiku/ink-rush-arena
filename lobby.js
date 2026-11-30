(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dialog = $('dialog');
  const container = $('modalContent');
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#' + name + '"/></svg>';
  const eyebrow = label => '<div class="eyebrow"><i class="triple"></i>' + label + '</div>';
  let mode = 'solo';
  let game = null;
  let room = null;
  let unlisten = null;
  let result = null;
  let scene = '';
  let requestId = 0;
  let audioContext;
  let soundEnabled = true;
  try { soundEnabled = localStorage.getItem('inkrush.sound') !== 'off'; } catch {}
  const effects = {
    click:[410,680,.07,'sine'], shoot:[155,70,.055,'triangle'], hit:[108,45,.12,'sawtooth'],
    splat:[260,55,.16,'triangle'], respawn:[290,620,.19,'sine'],
    countdown:[580,465,.09,'square'], end:[330,660,.33,'triangle']
  };
  function sound(name) {
    if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;
    const spec = effects[name];
    if (!spec) return;
    const [from,to,length,wave] = spec;
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator(), gain = audioContext.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(from,now);
    osc.frequency.exponentialRampToValueAtTime(to,now+length);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.exponentialRampToValueAtTime(name==='shoot'?.037:.07,now+.008);
    gain.gain.exponentialRampToValueAtTime(.001,now+length);
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.start(now); osc.stop(now+length+.01);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  function unlock() {
    if (!soundEnabled) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state==='suspended') audioContext.resume().catch(()=>{});
    } catch {}
  }
  document.addEventListener('pointerdown',unlock,{passive:true});
  document.addEventListener('keydown',unlock);
  function audioLabel() {
    $('soundBtn').innerHTML = icon(soundEnabled?'vol':'mute')+'<span>SOUND '+(soundEnabled?'ON':'OFF')+'</span>';
    $('soundBtn').setAttribute('aria-pressed',String(soundEnabled));
    $('soundBtn').setAttribute('aria-label',soundEnabled?'効果音をオフにする':'効果音をオンにする');
  }
  $('soundBtn').onclick=()=>{soundEnabled=!soundEnabled;try{localStorage.setItem('inkrush.sound',soundEnabled?'on':'off');}catch{} unlock();audioLabel();sound('click');};
  audioLabel();

  function selectMode(next) {
    mode=next;
    for (const key of ['solo','online']) {
      $(key).classList.toggle('active',key===mode);
      $(key).setAttribute('aria-pressed',String(key===mode));
    }
    $('launchLabel').textContent=mode==='solo'?'バトル開始':'ルームを開く';
  }
  for (const key of ['solo','online']) $(key).onclick=()=>{selectMode(key);sound('click');};

  function modal(type, content, label, dismissible=true) {
    scene=type;dialog.className=type==='art'?'dialog-art':'';
    dialog.setAttribute('aria-label',label);
    container.innerHTML=content;
    $('closeDialog').hidden=!dismissible;
    if (!dialog.open) dialog.showModal();
  }
  function hideModal() {scene='';if(dialog.open)dialog.close();}
  function disengage() {
    requestId++;
    if(unlisten){unlisten();unlisten=null;}
    const old=room;
    room=null;
    if(old)void old.close();
  }
  function lobby() {
    disengage();
    if(game){game.stop();game=null;}
    result=null;hideModal();
    $('match').hidden=true;$('lobby').hidden=false;document.body.classList.remove('in-match');
    $('helpBtn').hidden=false;
    if (new URL(location.href).searchParams.has('room')) {
      const clean=new URL(location.href);clean.searchParams.delete('room');try{history.replaceState(null,'',clean);}catch{}
    }
    $('launch').focus({preventScroll:true});
  }
  function dismiss() {
    if(scene==='result'){void exitResult();return;}
    if(scene==='disconnected'){lobby();return;}
    if(scene==='room'||scene==='room-form')disengage();
    hideModal();
  }
  async function exitResult() {
    const finishedGame=game;
    if ($('backLobby')) $('backLobby').disabled=true;
    await finishedGame?.waitForResult();
    if(game===finishedGame)lobby();
  }
  $('closeDialog').onclick=dismiss;
  dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  dialog.addEventListener('click',e=>{if(e.target===dialog)dismiss();});
  $('expandStage').onclick=()=>modal('art','<img src="arena.jpg" alt="クロマ・ヤードのステージ全景">','クロマ・ヤードのステージ全景');
  $('helpBtn').onclick=()=>{
    sound('click');
    modal('help',eyebrow('遊び方')+'<h2 class="modal-display">HOW TO PLAY</h2><p class="modal-intro">90秒間、2対2で床を塗り合おう。終了時に、より広く塗ったチームの勝ち！</p><ul class="guide-list"><li><b>移動</b> WASD または矢印キー。スマホでは画面の左側をドラッグ。</li><li><b>狙って撃つ</b> マウスで狙い、左クリック長押しで連射。スマホでは右側をドラッグ。</li><li><b>インク回復</b> 自分の色の床で Space または Shift を長押し。スマホでは「潜る」を長押し。</li><li><b>復活</b> 相手のインク弾に当たり続けると、少し待ってスタート地点に復活。</li><li><b>オンライン対戦</b> ルームを作り、友だちに招待リンクかルームコードを送ろう。各チームにボットが1体加わる。</li></ul>','遊び方');
  };
  function hud(s) {
    const time=Math.max(0,Math.ceil(s.remaining));
    $('clock').textContent=Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
    $('clock').classList.toggle('low',time<=10);
    $('limeScore').textContent=s.lime.toFixed(1)+'%';$('pinkScore').textContent=s.pink.toFixed(1)+'%';
    const ink=Math.round(s.ink),color=s.team==='pink'?'var(--pink)':'var(--lime)';
    $('teamName').textContent=s.team==='pink'?'ピンク':'ライム';
    $('teamName').style.color=color;$('inkBar').style.background=color;$('inkBar').style.width=ink+'%';$('inkNum').textContent=ink+'%';
    $('respawn').hidden=!(s.respawn>0);
    if(s.respawn>0)$('respawn').textContent='復活まで '+Math.ceil(s.respawn)+' 秒';
  }
  function finish(s) {
    if(result)return;
    result=s;
    const draw=s.winner==='draw',won=s.winner===s.team;
    modal('result',eyebrow('バトル結果')+'<h2 class="modal-display">'+(draw?'DRAW!':won?'VICTORY!':'DEFEAT')+'</h2><p class="modal-text">'+(draw?'塗った面積は互角！':won?'あなたのチームの勝ち！':'相手チームの勝ち！')+'</p><div class="result-scores"><div><small>ライム</small><b>'+s.lime.toFixed(1)+'%</b></div><div><small>ピンク</small><b>'+s.pink.toFixed(1)+'%</b></div></div><div class="result-bar"><i style="width:'+s.lime+'%"></i><i style="width:'+s.pink+'%"></i></div><div class="modal-actions"><button class="secondary" id="backLobby">ロビーへ</button>'+(room?'':'<button class="primary" id="retry">もう一度遊ぶ</button>')+'</div>','バトル結果',false);
    $('backLobby').onclick=exitResult;
    if($('retry'))$('retry').onclick=()=>{lobby();begin('solo');};
  }
  function begin(role) {
    if(game)return;
    hideModal();result=null;sound('click');
    $('lobby').hidden=true;$('match').hidden=false;$('helpBtn').hidden=true;
    document.body.classList.add('in-match');window.scrollTo(0,0);
    try {
      game=window.InkGame.start($('arena'),{role,onHud:hud,onEnd:finish,onSound:sound,onNetwork:packet=>room?.send(packet)});
      if(room)unlisten=room.onPacket(packet=>game?.receive(packet));
    } catch {
      lobby();notice('ゲームを開始できませんでした。ページを再読み込みして、もう一度お試しください。');
    }
  }
  $('exitGame').onclick=()=>{
    modal('exit',eyebrow('バトル')+'<h2 class="modal-title">バトルを退出しますか？</h2><p class="modal-text">'+(room?'退出すると、相手との対戦も終了します。':'このバトルを終了してロビーに戻ります。')+'</p><div class="modal-actions"><button class="secondary" id="confirmExit">退出する</button><button class="primary" id="continue">続ける</button></div>','バトルを退出しますか');
    $('confirmExit').onclick=lobby;$('continue').onclick=hideModal;
  };
  $('diveBtn').onpointerdown=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);game?.setDiving(true);};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])$('diveBtn').addEventListener(name,()=>game?.setDiving(false));
  function notice(message) {
    modal('disconnected',eyebrow('接続状況')+'<h2 class="modal-title">お知らせ</h2><p class="modal-text" id="noticeMsg"></p><div class="modal-actions"><button id="returnLobby" class="primary">ロビーに戻る</button></div>','接続状況');
    $('noticeMsg').textContent=message;$('returnLobby').onclick=lobby;
  }
  function roomForm(code='') {
    modal('room-form',eyebrow('オンライン対戦')+'<h2 class="modal-display">BATTLE ROOM</h2><p class="modal-text">ルームを作って友だちを招待するか、受け取ったコードで参加しよう。</p><div class="modal-actions"><button class="primary" id="createRoom">'+icon('people')+'ルームを作成</button></div><form id="joinForm" class="form-join"><label for="roomInput">ルームコードで参加</label><div class="input-row"><input id="roomInput" name="code" maxlength="6" placeholder="6桁のコード" autocomplete="off" autocapitalize="characters" spellcheck="false" required pattern="[A-Za-z0-9]{6}"><button class="secondary" id="joinRoom">参加する</button></div></form><p class="error" id="roomError" role="status"></p>','オンライン対戦');
    $('roomInput').value=code;
    $('createRoom').onclick=()=>connect('create');
    $('joinForm').onsubmit=e=>{e.preventDefault();connect('join');};
  }
  async function connect(action) {
    const version=++requestId,code=$('roomInput').value.trim().toUpperCase();
    $('roomError').textContent=action==='create'?'ルームを作成中…':'ルームに接続中…';
    $('createRoom').disabled=$('joinRoom').disabled=true;
    try {
      const next=await(action==='create'?InkRoom.create():InkRoom.join(code));
      if(version!==requestId){void next.close();return;}
      room=next;
      next.onState(s=>{
        if(room!==next)return;
        if(s.phase==='playing'){begin(s.role);return;}
        if(s.phase==='closed'){
          if(result||s.reason==='left')return;
          lobby();notice(s.reason||'相手がルームを退出しました。');return;
        }
        showRoom(s);
      });
    } catch(error) {
      if(version!==requestId||scene!=='room-form')return;
      $('roomError').textContent=error.message;$('createRoom').disabled=$('joinRoom').disabled=false;
    }
  }
  async function copyValue(value,status,manual) {
    try {
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);
      else {
        const field=document.createElement('textarea');field.value=value;container.append(field);field.select();
        const copied=document.execCommand('copy');field.remove();if(!copied)throw Error();
      }
      $('roomStatus').textContent=status;
    } catch {
      $('roomStatus').textContent=manual+' '+value;
    }
  }
  function showRoom(s) {
    const ready=s.phase==='ready',host=s.role==='host';
    modal('room',eyebrow('オンライン対戦')+'<h2 class="modal-display">BATTLE ROOM</h2><p class="field-title">ルームコード</p><div class="room-code"><b id="activeCode"></b><button id="copyCode" class="copy-btn" aria-label="コードをコピー">'+icon('copy')+'</button></div><p id="roomStatus" class="modal-text" aria-live="polite"></p><div class="modal-actions"><button id="share" class="secondary">招待リンクをコピー</button>'+(host?'<button id="startRoom" class="primary">対戦を開始</button>':'')+'</div>','対戦ルーム');
    $('activeCode').textContent=s.code;
    $('roomStatus').textContent=ready?(host?'友だちが参加しました。対戦を開始できます。':'参加しました。ホストが開始するまでお待ちください。'):'友だちの参加を待っています…';
    $('copyCode').onclick=()=>copyValue(s.code,'コードをコピーしました。','このコードを共有してください。');
    $('share').onclick=()=>{const url=new URL(location.href);url.searchParams.set('room',s.code);url.hash='';copyValue(url.href,'招待リンクをコピーしました。','このリンクを共有してください。');};
    if(host){$('startRoom').disabled=!ready;$('startRoom').onclick=async()=>{const r=room;$('startRoom').disabled=true;try{await r.start();}catch(e){if(room===r&&scene==='room'){$('roomStatus').textContent=e.message;$('startRoom').disabled=false;}}};}
  }
  $('launch').onclick=()=>{unlock();if(mode==='solo')begin('solo');else{sound('click');roomForm();}};
  const invite=(new URL(location.href).searchParams.get('room')||'').trim().toUpperCase();
  if(/^[A-Z0-9]{6}$/.test(invite)){selectMode('online');roomForm(invite);}
})();
