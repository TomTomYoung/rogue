'use strict';
(()=>{
  const $=selector=>document.querySelector(selector);
  const {items,mobs,act,obj,entity,at,dist,dirs,face,isVisible,index,step}=World;
  const icon=id=>'<img src="'+urls[id]+'" alt="">';
  const urls=Object.fromEntries(Object.entries(Art.sprites).map(([id,c])=>[id,c.toDataURL()]));
  document.querySelectorAll('[data-icon]').forEach(el=>el.src=urls[el.dataset.icon]);
  const saveKey='tomoshibi.1';
  let persistent=true;
  function read(key,otherwise){
    try{return JSON.parse(localStorage.getItem(saveKey+key))??otherwise}
    catch{persistent=false;return otherwise}
  }
  function write(key,value){
    try{localStorage.setItem(saveKey+key,JSON.stringify(value))}
    catch{persistent=false}
  }
  let s=read('run',null),best=read('best',{floor:0,wins:0}),audio=read('audio',true);
  if(!s||s.version!==1||!s.p||!s.rooms||s.rooms.length!==9)s=World.create();
  s.fx=[];
  World.refresh(s);
  let modal='',selected=0,aiming=null,timer,hold,walking,alertTimer,clock,ctx;
  const panel=$('#panel'),shade=$('#shade'),tip=$('#tip'),prompt=$('#prompt');
  const save=()=>write('run',{...s,fx:[],visible:null});
  function toast(message){
    const el=$('#toast');el.textContent=message;el.hidden=false;
    clearTimeout(alertTimer);alertTimer=setTimeout(()=>el.hidden=true,2100);
  }
  function sound(type='ui'){
    if(!audio||(!ctx&&navigator.userActivation&&!navigator.userActivation.hasBeenActive))return;
    try{
      ctx??=new AudioContext();
      if(ctx.state==='suspended')ctx.resume();
      const [start,end,life,volume,wave]=({
        ui:[660,820,.065,.038,'sine'],step:[110,50,.052,.047,'triangle'],
        slash:[470,65,.118,.083,'sawtooth'],hit:[153,31,.13,.105,'triangle'],
        loot:[680,1420,.16,.06,'sine'],level:[310,1340,.36,.08,'triangle'],
        ray:[890,85,.29,.06,'square'],dead:[227,48,.72,.12,'triangle']
      })[type];
      const o=ctx.createOscillator(),g=ctx.createGain(),time=ctx.currentTime;
      o.type=wave;o.frequency.setValueAtTime(start,time);
      o.frequency.exponentialRampToValueAtTime(end,time+life);
      g.gain.setValueAtTime(.001,time);g.gain.linearRampToValueAtTime(volume,time+.009);
      g.gain.exponentialRampToValueAtTime(.001,time+life);
      o.connect(g).connect(ctx.destination);o.start(time);o.stop(time+life+.01);
    }catch{audio=false}
  }
  $('#sound').onclick=()=>{audio=!audio;write('audio',audio);settings();sound();toast('効果音 '+(audio?'オン':'オフ'))};
  function settings(){$('#sound').setAttribute('aria-pressed',audio)}
  settings();
  function drawMap(canvas,full){
    const g=canvas.getContext('2d'),p=s.p;
    const scale=full?10:5, w=canvas.width, h=canvas.height;
    const ox=Math.floor((w-scale*(full?World.W:2*p.x+1))/2);
    const oy=Math.floor((h-scale*(full?World.H:2*p.y+1))/2);
    g.clearRect(0,0,w,h);
    for(let i=0;i<s.grid.length;i++){
      if(!s.grid[i]||!s.seen[i])continue;
      g.fillStyle=s.visible[i]?'#61829c':'#334968';
      g.fillRect(i%World.W*scale+ox,Math.floor(i/World.W)*scale+oy,scale,scale);
    }
    function dot(e,color,w=1){
      const x=ox+e.x*scale,y=oy+e.y*scale;
      const n=Math.ceil(scale*w),border=Math.ceil((n-scale)/2);
      g.fillStyle='#0b1320';g.fillRect(x-border-1,y-border-1,n+2,n+2);
      g.fillStyle=color;g.fillRect(x-border,y-border,n,n);
    }
    for(const o of s.objects)if(o.seen){
      if(o.kind==='stairs')dot(o,'#a3ff84',1.3);
      else if(o.kind==='shop')dot(o,'#ffe5a8',1.25);
      else dot(o,o.kind==='trap'?'#ef927b':'#79efff',.68);
    }
    for(const e of s.enemies)if(isVisible(s,e))dot(e,'#ff686e',e.kind==='dragon'?1.6:.95);
    dot(p,'#ffe172',1.25);
  }
  function notice(){
    const o=obj(s,s.p.x,s.p.y);
    prompt.hidden=false;
    if(aiming){
      prompt.innerHTML=items[aiming.id][0]+'　方向を選択 <button id="cancel">戻る</button>';
      $('#cancel').onclick=cancelAim;
    }else if(o){
      const label=o.kind==='stairs'?'地下'+(s.floor+1)+'階へ降りる':o.kind==='shop'?'買い物':'足元の道具を拾う';
      prompt.innerHTML='<button>'+label+'　↵</button>';
      prompt.firstChild.onclick=interact;
    }else prompt.hidden=true;
  }
  const fraction=(x,y)=>x+'<small> / '+y+'</small>';
  function paint(){
    const p=s.p;
    $('#hp').innerHTML=fraction(p.hp,p.max);
    $('#health').style.width=100*p.hp/p.max+'%';
    $('#stats').classList.toggle('low',p.hp/p.max<.3);
    $('#stomach').style.width=p.food+'%';$('#food').innerHTML=fraction(p.food,100);
    $('#level').textContent=p.level;$('#gold').textContent=p.gold;
    $('#depth').textContent='B'+s.floor+'F';$('#zone').textContent=World.floorName(s.floor);
    $('#condition').textContent=[p.poison?'毒 '+p.poison+'ターン':'',p.food<=20?'空腹':'',p.hp<=p.max*.3?'HP低下':''].filter(Boolean).join('　');
    const lines=s.log.slice(-3);
    if(!s.turn)lines.push({msg:$('#pad').offsetWidth?'方向ボタンで移動。敵にぶつかると攻撃。':'矢印キー・床クリックで移動。敵にぶつかると攻撃。',c:'hint'});
    $('#log').replaceChildren(...lines.map(({msg,c})=>{
      const el=document.createElement('span');el.className=c;el.textContent=msg;return el;
    }));
    drawMap($('#radar'),false);notice();
    Renderer.update(s);
  }
  function stop(){
    clearTimeout(timer);clearTimeout(hold);clearTimeout(walking);
    timer=hold=walking=undefined;
  }
  function cancelAim(){
    aiming=null;Renderer.aim(false);notice();
  }
  function run(op,dir,id){
    if(s.status!=='play'||modal)return false;
    if(document.activeElement.matches('button'))document.activeElement.blur();
    const prev=s.floor;
    const ok=act(s,op,dir,id);
    if(!ok){
      if(op==='move')toast('壁の先へは進めません');
      if(op==='use'||op==='drop'||op==='floor')toast(s.log.at(-1).msg);
      stop();paint();return false;
    }
    tip.hidden=true;
    const has=name=>s.fx.some(f=>f.type===name);
    if(s.status!=='play'){
      stop();best.floor=Math.max(best.floor,s.floor);
      if(s.status==='won')best.wins++;
      write('best',best);
      sound(s.status==='dead'?'dead':'level');
    }else if(prev!==s.floor){sound('level');toast('地下'+s.floor+'階　'+World.floorName(s.floor))}
    else if(has('level'))sound('level');
    else if(has('swing'))sound('slash');
    else if(has('ray')||has('flame'))sound('ray');
    else if(has('loot')||has('heal'))sound('loot');
    else if(has('hit'))sound('hit');
    else sound('step');
    paint();save();
    if(s.status!=='play')finish();
    return true;
  }
  function hasFoe(){return s.enemies.some(e=>isVisible(s,e))}
  function adjacent(){return s.enemies.filter(e=>dist(e,s.p)===1&&step(s,s.p.x,s.p.y,...face(s.p,e)))}
  function strike(){
    stop();const p=s.p;
    if(aiming){shoot(p.dir);return}
    const targets=adjacent();
    const e=targets.find(e=>at(e,p.x+p.dir[0],p.y+p.dir[1]))||targets[0];
    run('strike',e?face(p,e):p.dir);
  }
  function interact(){
    stop();
    if(aiming)return shoot(s.p.dir);
    const o=obj(s,s.p.x,s.p.y);
    if(!o)return strike();
    if(o.kind==='shop')return bag(true);
    run('floor');
  }
  function direction(dir,shift=false){
    if(aiming)return shoot(dir);
    if(shift){
      s.p.dir=dir;s.fx=[];save();return false;
    }
    return run('move',dir);
  }
  function shoot(dir){
    const e=World.ray(s,s.p,dir);
    s.p.dir=dir;
    if(!e||!isVisible(s,e)){toast('この方向に狙える敵はいません');return}
    const {id,op}=aiming;cancelAim();run(op,dir,id);
  }
  function clickTile(goal){
    stop();
    const p=s.p;
    if(aiming){
      if(dist(p,goal))shoot(face(p,goal));
      else cancelAim();
      return;
    }
    if(!dist(p,goal))return interact();
    if(dist(goal,p)===1)return direction(face(p,goal));
    if(!World.open(s,goal.x,goal.y)||!s.seen[index(goal.x,goal.y)])return toast('探索済みの床を選んでください');
    const enemy=entity(s,goal.x,goal.y);
    const move=()=>{
      const visible=hasFoe(),dir=World.toward(s,goal);
      if(!dir)return toast('安全な経路がありません');
      if(!direction(dir))return;
      if(modal||at(p,goal.x,goal.y)||obj(s,p.x,p.y))return;
      if(visible||hasFoe()||s.fx.some(f=>f.type==='hit'||f.type==='level'||f.type==='loot')){
        if(visible&&!enemy)toast('敵が見える間は一歩ずつ進みます');
        return;
      }
      walking=setTimeout(move,131);
    };
    if(enemy&&isVisible(s,enemy))toast(mobs[enemy.kind][0]+'　隣に近づくか、矢や杖で攻撃');
    move();
  }
  $('#field').onpointerdown=e=>{
    if(e.button!==0||modal)return;
    clickTile(Renderer.toWorld(e.clientX,e.clientY));
  };
  $('#field').onpointermove=e=>{
    if(modal||e.pointerType==='touch')return;
    const cell=Renderer.toWorld(e.clientX,e.clientY);
    Renderer.hover(cell);
    const {x,y}=cell;
    const enemy=entity(s,x,y),o=obj(s,x,y);
    let text='';
    if(isVisible(s,cell)){
      if(enemy)text=mobs[enemy.kind][0]+'　HP '+enemy.hp+'/'+enemy.max+(enemy.sleep?'　睡眠':enemy.cold?'　凍結':'');
      else if(o?.seen)text=({chest:'宝箱',stairs:'下り階段',gold:o.n+' G',shop:'行商人',trap:World.traps[o.id],item:items[o.id]?.[0]})[o.kind];
    }
    tip.hidden=!text;
    if(text){
      tip.textContent=text;tip.style.left=Math.min(innerWidth-tip.offsetWidth-12,e.clientX+15)+'px';
      tip.style.top=Math.max(e.clientY-46,6)+'px';
    }
  };
  $('#field').onpointerleave=()=>{tip.hidden=true;Renderer.hover(null)};
  function show(type,title,html){
    stop();cancelAim();tip.hidden=true;$('#toast').hidden=true;
    shade.dataset.panel=type;modal=type;$('#title').textContent=title;
    $('#close').hidden=type==='end';
    panel.innerHTML=html;panel.scrollTop=0;shade.hidden=false;
    sound();
    if(type!=='end')$('#close').focus({preventScroll:true});
  }
  function close(){
    if(!modal||modal==='end')return;
    modal='';shade.hidden=true;panel.replaceChildren();
    tip.hidden=true;
  }
  $('#close').onclick=close;
  shade.onpointerdown=e=>{if(e.target===shade)close()};
  function map(){
    show('map','探索地図　B'+s.floor+'F','<canvas id="atlas" width="510" height="390"></canvas>'+
      '<div class="small"><span class="gold">■ 自分</span>　<span class="red">■ 敵</span>　<span style="color:#79efff">■ 拾得物</span>　<span style="color:#a3ff84">■ 階段</span>　<span style="color:#ffe5a8">■ 店</span>　<span style="color:#ef927b">■ 罠</span></div>'+
      '<p>探索済みの床を押すと移動します。敵が見えたら自動移動を止めます。</p>');
    const el=$('#atlas');drawMap(el,true);
    el.onclick=e=>{
      const r=el.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*World.W/r.width),y=Math.floor((e.clientY-r.top)*World.H/r.height);
      if(World.open(s,x,y)&&s.seen[index(x,y)]){close();clickTile({x,y})}
      else toast('探索済みの床を選んでください');
    };
  }
  function history(){
    show('history','冒険の記録　'+s.turn+' ターン',s.log.slice().reverse().map(l=>'<p class="line '+l.c+'"><time>'+l.t+' T</time>'+l.msg+'</p>').join(''));
  }
  const button=(id,label,primary=false)=>'<button class="choice '+(primary?'primary':'')+'" id="'+id+'">'+label+'</button>';
  const bar=html=>'<div class="bar">'+html+'</div>';
  const statLine=p=>bar('<span class="gold">Lv. '+p.level+'</span><span>攻撃 '+World.attack(p)+'</span><span>防御 '+World.defense(p)+'</span><span>経験値 '+p.exp+' / '+World.needed(p)+'</span>');
  const gearLine=p=>bar([p.weapon,p.armor].map(id=>'<span>'+icon(items[id][1])+' '+items[id][0]+' +'+items[id][4]+'</span>').join(''));
  function stats(){
    const p=s.p;
    show('stats','冒険者の状態',statLine(p)+'<h2>装備</h2>'+gearLine(p)+
      '<h2>からだ</h2>'+bar('HP '+p.hp+' / '+p.max+'　満腹度 '+p.food+' / 100　'+(p.poison?'毒・残り'+p.poison+'ターン':'正常'))+
      '<h2>今回の冒険</h2><p>'+s.turn+' ターン　討伐 '+s.kills+' 体　所持金 '+p.gold+' G</p>'+
      '<h2>冒険の記録</h2><p>最深到達階　地下'+Math.max(best.floor,s.floor)+'階　クリア '+best.wins+' 回</p>'+
      bar(button('gear','道具を開く',true)+button('guide','遊び方')));
    $('#gear').onclick=()=>bag();$('#guide').onclick=help;
  }
  function bag(shop=false){
    const p=s.p;
    const list=shop?obj(s,p.x,p.y).stock:p.bag;
    selected=0;
    const title=shop?'行商人　所持金 '+p.gold+' G':'道具　'+list.length+' / '+World.LIMIT;
    if(!list.length)return show(shop?'shop':'bag',title,shop?'売り切れです。':'道具を持っていません。');
    show(shop?'shop':'bag',title,statLine(p)+gearLine(p)+'<div id="stock"></div><div id="desc"></div>'+
      '<div class="bar itemActions">'+(shop?'':button('drop','置く')+button('throw','投げる'))+button('use','使う',true)+'</div>'+
      '<div class="small" style="margin-top:8px">選択中は時間停止。'+(shop?'購入':'使用・装備・投げる・置く')+'で1ターン進みます。</div>');
    $('#stock').innerHTML=list.map(({id,n})=>'<button class="item">'+icon(items[id][1])+items[id][0]+'<b>'+(shop?items[id][5]*n+'G':n>1?'×'+n:'')+'</b></button>').join('');
    function select(i){
      selected=i;
      const {id,n}=list[i],[name,,desc,effect,value,price]=items[id];
      const gear=['weapon','armor'].includes(effect);
      const ranged=['shoot','burn','freeze'].includes(effect);
      const canThrow=gear||effect==='food';
      const stat=effect==='weapon'?'攻撃':'防御';
      const extra=gear?stat+' '+items[p[effect]][4]+' → '+value+'　':'';
      const targets=dirs.filter(d=>{
        const e=World.ray(s,p,d);
        return e&&isVisible(s,e);
      });
      const full=p.bag.length>=World.LIMIT&&!p.bag.some(it=>it.id===id);
      let reason='';
      if(shop){
        if(p.gold<price*n)reason='所持金が足りません';
        else if(full)reason='持ち物がいっぱいです';
      }else if(gear&&id===p[effect])reason='同じ装備を使用中';
      else if(gear&&n>1&&p.bag.length>=World.LIMIT&&!p.bag.some(it=>it.id===p[effect]))reason='道具を1枠空けてください';
      else if(ranged&&!targets.length)reason='縦・横・斜めに敵がいません';
      else if((effect==='quake'||effect==='sleep')&&!hasFoe())reason='視界に敵がいません';
      else if(effect==='heal'&&p.hp===p.max&&!p.poison)reason='HPは満タンです';
      else if(effect==='food'&&p.food===100&&(id!=='meat'||p.hp===p.max))reason='満腹です';
      else if(effect==='light'&&s.lit)reason='この階は照明済みです';
      const enemy=targets.length===1?World.ray(s,p,targets[0]):null;
      const label=shop?'買う　'+price*n+' G':gear?'装備する':ranged?enemy?mobs[enemy.kind][0]+'を狙う':'方向を選ぶ':effect==='food'?'食べる':'使う';
      $('#desc').innerHTML='<span class="gold">'+name+(n>1?' ×'+n:'')+'　'+extra+'</span>'+desc+
        (id==='ice'?' 焔竜には2ターン有効。':'')+(id==='herb'||id==='red'?' 毒も治す。':'');
      if(canThrow&&!shop){
        $('#desc').innerHTML+='<br>投げると1個消費し、'+(gear?'敵に'+(value*3+6)+'ダメージ。':'攻撃するまで最長6ターン敵を足止め。焔竜は2ターン。');
      }
      function target(op){
        if(enemy)return run(op,targets[0],id);
        aiming={id,op};Renderer.aim(true);notice();
      }
      $('#use').textContent=reason||label;$('#use').disabled=!!reason;
      $('#use').onclick=()=>{
        close();
        if(shop){run('buy',null,id);return}
        if(ranged)return target('use');
        run('use',null,id);
      };
      if(!shop){
        $('#throw').hidden=!canThrow;
        $('#throw').disabled=!targets.length;
        $('#throw').onclick=()=>{close();target('throw')};
        $('#drop').disabled=!!obj(s,p.x,p.y);
        $('#drop').textContent=n>1?'まとめて置く':'置く';
        $('#drop').onclick=()=>{close();run('drop',null,id)};
      }
      for(const [n,el] of [...document.querySelectorAll('.item')].entries()){
        el.classList.toggle('selected',n===i);el.setAttribute('aria-pressed',n===i);
        if(n===i)el.scrollIntoView({block:'nearest'});
      }
    }
    [...document.querySelectorAll('.item')].forEach((el,i)=>el.onclick=()=>{select(i);sound()});
    select(0);
    $('#stock .item').focus({preventScroll:true});
  }
  function help(){
    show('help','灯火の迷宮　遊び方',
      '<p>地下10階の焔竜を倒して、村を照らす灯火を取り戻そう。倒れると道具とレベルを失い、次の冒険は新しい地形から始まります。</p>'+
      '<h2>操作</h2><div class="keytable">'+
      '<span>移動</span><span>床を押す ／ 矢印・WASD・テンキー。2方向の同時押しで斜め移動。</span>'+
      '<span>攻撃　Z</span><span>隣の敵へ移動、または攻撃ボタン。空振りで周囲8マスの罠を探す。</span>'+
      '<span>道具　X</span><span>選んで使う・装備・置く。矢と杖は直線上の敵に届く。余った装備を投げて攻撃したり、食料を投げて足止めしたりできる。</span>'+
      '<span>足踏み　C</span><span>その場で1ターン過ごす。</span>'+
      '<span>足元　Enter</span><span>階段・店で表示されるボタンを押す。宝箱と道具は乗るだけで入手。</span>'+
      '<span>地図　M</span><span>探索済みの床を押して移動。敵が見える間は一歩ずつ進む。</span>'+
      '<span>向き変更</span><span>Shift ＋ 方向。壁の角は斜めに抜けられない。</span>'+
      '<span>閉じる</span><span>右上の × ／ Esc</span></div>'+
      '<h2>生き延びるには</h2><p>1回行動すると敵も行動します。満腹度は5ターンごとに1減り、毒や空腹でなければ4ターンごとにHPが1回復します。満腹度が0になると毎ターン1ダメージ。おにぎりは早めに拾いましょう。</p>'+
      '<p>偶数階の行商人から装備を買えます。最深部では赤い床が次のターンに燃えます。斜めに逃げるか、氷結の杖で止めましょう。</p>'+
      '<h2>冒険の保存</h2><p class="small">'+(persistent?'このブラウザに毎ターン自動保存します。次回は続きから再開します。':'この環境では保存できません。画面を閉じると冒険が消えます。')+'</p>'+
      bar(button('reset','冒険をやり直す')+button('return','探索に戻る',true)));
    $('#return').onclick=close;$('#reset').onclick=confirmReset;
  }
  function confirmReset(){
    show('restart','冒険をやり直しますか？','<p>今の冒険の道具・レベル・所持金を失い、新しい迷宮の地下1階から始めます。</p>'+
      bar(button('cancelReset','探索に戻る',true)+button('new','やり直す')));
    $('#cancelReset').onclick=close;$('#new').onclick=restart;
  }
  function restart(){
    best.floor=Math.max(best.floor,s.floor);write('best',best);
    s=World.create();modal='';shade.hidden=true;
    save();paint();sound('level');
  }
  function finish(){
    const won=s.status==='won';
    show('end',won?'灯火を取り戻した！':'冒険の終わり','<div class="end">'+icon(won?'crystal':'hero')+
      '<p>'+(won?'焔竜は倒れ、村の灯台に再び光がともった。':'地下'+s.floor+'階で'+s.reason+'により力尽きた。')+'</p>'+
      '<p class="gold">Lv. '+s.p.level+'　討伐 '+s.kills+' 体　'+s.p.gold+' G</p>'+
      '<p>'+s.turn+' ターン　最深到達 '+best.floor+' 階</p></div>'+
      bar(button('new','新しい冒険へ',true)));
    $('#new').onclick=restart;
  }
  $('#map').onclick=$('#mini').onclick=map;
  $('#bag').onclick=()=>bag();
  $('#strike').onclick=strike;
  $('#history').onclick=history;
  $('#stats').onclick=stats;
  $('#help').onclick=help;
  $('#wait').onclick=()=>{stop();cancelAim();run('wait')};
  const pad=$('#pad');
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const btn=document.createElement('button');
    btn.textContent=['↖','↑','↗','←','足元','→','↙','↓','↘'][x+1+(y+1)*3];
    btn.onpointerdown=e=>{
      e.preventDefault();stop();
      if(!x&&!y)return interact();
      const perform=()=>{
        if(direction([x,y])&&!hasFoe()&&!obj(s,s.p.x,s.p.y)&&!modal)return true;
      };
      if(perform()){
        const repeat=()=>{if(perform())hold=setTimeout(repeat,147)};
        hold=setTimeout(repeat,353);
      }
    };
    pad.append(btn);
  }
  for(const key of ['pointerup','pointercancel'])window.addEventListener(key,()=>clearTimeout(hold));
  const arrows={ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowRight:[1,0],
    KeyW:[0,-1],KeyA:[-1,0],KeyS:[0,1],KeyD:[1,0],Numpad1:[-1,1],Numpad2:[0,1],Numpad3:[1,1],
    Numpad4:[-1,0],Numpad6:[1,0],Numpad7:[-1,-1],Numpad8:[0,-1],Numpad9:[1,-1]};
  const pressed=new Set();
  let pending=null,shift=false;
  function moveKeys(first){
    pending=null;
    if(!pressed.size||modal)return;
    let x=0,y=0;
    for(const code of pressed){x+=arrows[code][0];y+=arrows[code][1]}
    if(!x&&!y)return;
    const d=[Math.sign(x),Math.sign(y)];
    if(!first&&(adjacent().length||obj(s,s.p.x,s.p.y)||s.enemies.some(e=>e.flame)))return;
    const wasAim=aiming;
    if(direction(d,shift)&&!modal&&!wasAim&&!s.fx.some(f=>f.type==='hit'||f.type==='loot'||f.type==='level')){
      timer=setTimeout(()=>moveKeys(false),first?290:128);
    }
  }
  window.addEventListener('keydown',e=>{
    const k=e.code;
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(modal&&k==='Tab'){
      const enabled=[...shade.querySelectorAll('button:not([hidden]):not(:disabled)')];
      const pos=enabled.indexOf(document.activeElement);
      e.preventDefault();
      enabled[(pos+(e.shiftKey?-1:1)+enabled.length)%enabled.length]?.focus();
      return;
    }
    if(k==='ShiftLeft'||k==='ShiftRight')shift=true;
    if(k==='Tab')return;
    if(!modal&&['Enter','Space'].includes(k)&&document.activeElement.matches('button:focus-visible'))return;
    if(k==='Escape'){stop();if(modal)close();else if(aiming)cancelAim();else help();return}
    if(e.repeat){if(arrows[k]||k==='Space')e.preventDefault();return}
    if(modal){
      if((k==='KeyX'&&modal==='bag')||(k==='KeyM'&&modal==='map')||(k==='KeyH'&&modal==='help'))return close();
      if(modal==='bag'||modal==='shop'){
        const buttons=document.querySelectorAll('.item');
        if(arrows[k]&&buttons.length){
          e.preventDefault();const [dx,dy]=arrows[k];
          const cols=getComputedStyle($('#stock')).gridTemplateColumns.split(' ').length;
          buttons[Math.max(0,Math.min(buttons.length-1,selected+dx+cols*dy))].click();return;
        }
        if((k==='Enter'||k==='KeyZ')&&$('#use')&&!['drop','throw','use','close'].includes(document.activeElement.id)){
          e.preventDefault();$('#use').click();return;
        }
      }
      return;
    }
    if(arrows[k]){
      e.preventDefault();stop();pressed.add(k);
      clearTimeout(pending);pending=setTimeout(()=>moveKeys(true),pressed.size>1?0:42);
      return;
    }
    const actions={KeyZ:strike,Space:strike,KeyX:()=>bag(),KeyC:()=>$('#wait').click(),Period:()=>$('#wait').click(),
      Numpad5:()=>$('#wait').click(),KeyM:map,Enter:interact,NumpadEnter:interact,KeyH:help};
    if(actions[k]){e.preventDefault();stop();actions[k]()}
  });
  window.addEventListener('keyup',e=>{
    if(e.code==='ShiftLeft'||e.code==='ShiftRight')shift=false;
    if(!pressed.has(e.code))return;
    if(pending!=null){clearTimeout(pending);moveKeys(true)}
    pressed.delete(e.code);
    if(!pressed.size)clearTimeout(timer);
  });
  window.addEventListener('blur',()=>{stop();pressed.clear();clearTimeout(pending);pending=null;shift=false});
  function animate(now){
    if(!modal&&(!clock||now-clock>29)){Renderer.frame(s,now);clock=now}
    requestAnimationFrame(animate);
  }
  function resize(){Renderer.resize();paint()}
  window.addEventListener('resize',resize);
  resize();save();if(!persistent)toast('自動保存は無効です');
  if(s.status!=='play')finish();
  requestAnimationFrame(animate);
})();
