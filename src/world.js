'use strict';
// The rules live here, independent of the DOM and animation clock.
const World = (() => {
  const W=51, H=39, LAST=10, LIMIT=16;
  const dirs=[[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
  const index=(x,y)=>y*W+x;
  const at=(p,x,y)=>p&&p.x===x&&p.y===y;
  const dist=(p,q)=>Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y));
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const floorName=f=>f<=3?'苔むす回廊':f<=6?'水晶の深淵':f<10?'熾火の遺跡':'竜の祭壇';

  // name, icon, effect, value, base price
  const items={
    herb:['薬草','herb','HPを25回復する。','heal',25,35],
    red:['命のしずく','potion','HPを全回復する。','heal',999,75],
    rice:['おにぎり','rice','満腹度を50回復する。','food',50,30],
    meat:['骨つき肉','meat','満腹度を80、HPを15回復する。','food',80,65],
    heart:['力の実','fruit','最大HPと現在のHPが5増える。','boost',5,100],
    bolt:['木の矢','arrow','直線上の敵に矢を放つ。攻撃力の約8割のダメージ。','shoot',0,10],
    ice:['氷結の杖','ice','直線上の敵を5ターン凍らせ、8ダメージ。','freeze',8,38],
    fire:['火炎の杖','fire','直線上の敵に防御を無視して28ダメージ。','burn',28,42],
    quake:['雷鳴の巻物','scroll','見えている敵全員に24ダメージ。','quake',24,95],
    blink:['転移の巻物','scroll','この階の別の部屋に瞬間移動する。','blink',0,40],
    light:['照明の巻物','scroll','この階の地形と階段、隠れた罠が地図に現れる。','light',0,40],
    sleep:['眠りの巻物','scroll','見えている敵を8ターン眠らせる。攻撃すると目覚める。','sleep',8,55],
    sword:['旅人の剣','sword','片手で扱える小ぶりな剣。','weapon',2,15],
    fang:['銀牙の剣','sword','狼の牙をかたどった鋭い剣。','weapon',5,95],
    ember:['焔の剣','ember','赤い刃に炎を宿す剣。','weapon',8,180],
    star:['星砕き','star','隕鉄で鍛えた伝説の大剣。','weapon',11,260],
    wood:['木の盾','wood','丈夫な樫の木の盾。','armor',1,15],
    iron:['鉄の盾','shield','鉄で縁を補強した盾。','armor',3,85],
    guard:['蒼玉の盾','guard','水晶が物理攻撃を和らげる。','armor',5,160],
    aegis:['竜鱗の盾','aegis','炎竜の鱗を重ねた頑丈な盾。','armor',7,240],
  };
  // name, HP, attack, defense, XP
  const mobs={
    slime:['しずくゼリー',9,4,0,4],
    bat:['宵コウモリ',12,5,0,6],
    cap:['毒キノコ',18,6,1,9],
    imp:['火の小鬼',24,9,2,13],
    skull:['骨の剣士',30,12,3,18],
    mage:['霜の魔術師',26,11,2,19],
    rock:['石の番兵',49,16,5,26],
    wisp:['鬼火',37,15,3,27],
    dragon:['焔竜ヴァルガ',170,20,5,100],
  };
  const traps={needle:'針の罠',warp:'転送の罠',poison:'毒の罠',alarm:'警報の罠'};
  const rand=s=>{
    let t=s.rng=(s.rng+0x6d2b79f5)>>>0;
    t=Math.imul(t^t>>>15,t|1);
    t^=t+Math.imul(t^t>>>7,t|61);
    return ((t^t>>>14)>>>0)/4294967296;
  };
  const roll=(s,a,b)=>a+Math.floor(rand(s)*(b-a+1));
  const pick=(s,array)=>array[roll(s,0,array.length-1)];
  function shuffle(s,list) {
    for(let i=list.length-1;i;i--){
      const j=roll(s,0,i);
      [list[i],list[j]]=[list[j],list[i]];
    }
    return list;
  }
  const open=(s,x,y)=>x>=0&&x<W&&y>=0&&y<H&&s.grid[index(x,y)]>0;
  function step(s,x,y,dx,dy){
    return open(s,x+dx,y+dy)&&(!dx||!dy||(open(s,x+dx,y)&&open(s,x,y+dy)));
  }
  const entity=(s,x,y)=>s.enemies.find(e=>at(e,x,y));
  const obj=(s,x,y)=>s.objects.find(o=>at(o,x,y));
  const isVisible=(s,p)=>!!s.visible[index(p.x,p.y)];
  const gear=(p,slot)=>items[p[slot]][4];
  const attack=p=>5+p.level+gear(p,'weapon');
  const defense=p=>Math.floor(p.level/3)+gear(p,'armor');
  const needed=p=>p.level*8+2;
  function log(s,msg,c=''){
    s.log.push({msg,c,t:s.turn});
    if(s.log.length>80)s.log.shift();
  }
  function fx(s,type,p,detail,color){
    s.fx.push({type,x:p.x,y:p.y,detail,color});
  }
  function refresh(s){
    const p=s.p, room=s.grid[index(p.x,p.y)];
    const vis=s.visible=Array(W*H).fill(0);
    // Rooms are lit as a unit. Corridors reveal only short unobstructed rays.
    const light=(x,y)=>{
      const i=index(x,y);
      s.seen[i]=vis[i]=1;
      for(const [dx,dy] of dirs){
        if(!open(s,x+dx,y+dy))s.seen[index(x+dx,y+dy)]=1;
      }
    };
    if(room>1){
      const r=s.rooms[room-2];
      for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){
        light(x,y);
        if(x===r.x||y===r.y||x===r.x+r.w-1||y===r.y+r.h-1){
          for(const [dx,dy] of dirs.slice(0,4)){
            for(let k=1;k<=3;k++){
              if(s.grid[index(x+k*dx,y+k*dy)]!==1)break;
              light(x+k*dx,y+k*dy);
            }
          }
        }
      }
    }
    for (const [dx,dy] of dirs){
      for(let i=1;i<=4;i++){
        if(!step(s,p.x+dx*(i-1),p.y+dy*(i-1),dx,dy))break;
        light(p.x+dx*i,p.y+dy*i);
      }
    }
    light(p.x,p.y);
    for(const o of s.objects)if(isVisible(s,o)&&o.kind!=='trap')o.seen=true;
  }

  function create(seed=Date.now()>>>0){
    const s={version:1,seed,rng:seed,turn:0,floor:0,kills:0,status:'play',log:[],fx:[],
      p:{x:0,y:0,dir:[0,1],level:1,hp:32,max:32,exp:0,food:100,gold:0,poison:0,
         weapon:'sword',armor:'wood',bag:[{id:'herb',n:2},{id:'rice',n:1},{id:'bolt',n:6},{id:'ice',n:2}]}};
    generate(s);
    return s;
  }
  function generate(s){
    const f=++s.floor, p=s.p;
    s.mapSeed=roll(s,1,9999999);
    s.grid=Array(W*H).fill(0);
    s.seen=Array(W*H).fill(0);
    s.rooms=[]; s.objects=[]; s.enemies=[];
    s.spent=0; s.lit=false; s.nest=0;
    // Nine independent plots with room for bends between them.
    for(let i=0;i<9;i++){
      const first=f===1&&i===4;
      const w=first?11:roll(s,7,12),h=first?7:roll(s,5,8);
      const x=first?20:i%3*17+roll(s,2,15-w);
      const y=first?16:Math.floor(i/3)*13+roll(s,2,11-h);
      const r={x,y,w,h,cx:x+(w>>1),cy:y+(h>>1)};
      s.rooms.push(r);
      for(let a=x;a<x+w;a++)for(let b=y;b<y+h;b++)s.grid[index(a,b)]=i+2;
    }
    // Random spanning tree, plus a few loops. The entrance hall has four exits.
    const edges=[];
    for(let i=0;i<9;i++){
      if(i%3!==2)edges.push([i,i+1]);
      if(i<6)edges.push([i,i+3]);
    }
    shuffle(s,edges);
    if(f===1)edges.sort((a,b)=>Number(b.includes(4))-Number(a.includes(4)));
    const sets=s.rooms.map((r,i)=>i);
    for(const [a,b] of edges){
      if(sets[a]===sets[b]&&rand(s)>.32)continue;
      const old=sets[a];
      sets.forEach((v,j)=>{if(v===old)sets[j]=sets[b]});
      const A=s.rooms[a], B=s.rooms[b], hor=b===a+1;
      const coord=r=>hor?roll(s,r.y+1,r.y+r.h-2):roll(s,r.x+1,r.x+r.w-2);
      const start=f===1&&a===4?(hor?18:25):coord(A);
      const end=f===1&&b===4?(hor?20:25):coord(B);
      const bend=hor?roll(s,A.x+A.w+1,B.x-2):roll(s,A.y+A.h+1,B.y-2);
      const mark=(i,j)=>{s.grid[hor?index(i,j):index(j,i)] ||= 1};
      for(let t=hor?A.x+A.w:A.y+A.h;t<(hor?B.x:B.y);t++)mark(t,t<bend?start:end);
      for(let t=Math.min(start,end);t<=Math.max(start,end);t++)mark(bend,t);
    }
    const home=f===1?4:roll(s,0,8);
    const others=shuffle(s,[0,1,2,3,4,5,6,7,8].filter(v=>v!==home));
    const goal=others.find(v=>Math.abs(v%3-home%3)+Math.abs(Math.floor(v/3)-Math.floor(home/3))>=2);
    const r=s.rooms[home];
    p.x=r.cx;p.y=r.cy;p.dir=[0,1];
    const spawn=(kind,x,y,sleep=0)=>{
      const hp=mobs[kind][1];
      s.enemies.push({kind,x,y,sleep,hp,max:hp,cold:0,awake:false,cd:0});
    };
    if(f===1){
      spawn('slime',22,18);
      spawn('bat',29,20,5);
      s.objects.push({kind:'chest',x:28,y:17,id:'fang'},{kind:'gold',x:23,y:21,n:24},
        {kind:'item',id:'red',n:1,x:27,y:21});
    }
    const free=i=>{
      const r=s.rooms[i], cells=[];
      for(let x=r.x;x<r.x+r.w;x++)for(let y=r.y;y<r.y+r.h;y++){
        if(!at(p,x,y)&&!obj(s,x,y)&&!entity(s,x,y))cells.push({x,y});
      }
      return pick(s,cells);
    };
    const place=(i,kind,more={})=>s.objects.push({...free(i),kind,...more});
    if(f===LAST){
      const d=s.rooms[goal];
      spawn('dragon',d.cx,d.cy);
    }else place(goal,'stairs');
    const tier=f<=3?0:f<=6?1:2;
    const weapon=['fang','ember','star'][tier], armor=['iron','guard','aegis'][tier];
    const extra=others.filter(v=>v!==goal);
    const pool=[['slime','slime','bat'],['slime','bat','cap'],['bat','cap','imp'],
      ['cap','imp','skull'],['imp','skull','mage'],['skull','mage','rock'],
      ['mage','skull','wisp','rock'],['rock','wisp','mage']][Math.min(f-1,7)];
    if(f%2===0){
      const stock=[weapon,armor,'red','rice',pick(s,['quake','fire','heart'])];
      place(home,'shop',{stock:stock.map(id=>({id,n:id==='fire'?3:1}))});
    }
    if(f>=3&&f!==LAST&&rand(s)<.46)s.nest=extra[1]+2;
    for(const i of others){
      const nest=i+2===s.nest;
      const n=nest?5:roll(s,1,(f>2?3:2));
      for(let j=0;j<n;j++){
        const pos=free(i);
        spawn(pick(s,pool),pos.x,pos.y,nest?0:rand(s)<.32?roll(s,4,10):0);
      }
      if(i!==goal||f!==LAST)place(i,'gold',{n:roll(s,9,27)+f*2});
      if(f>1&&rand(s)<.75)place(i,'trap',{id:pick(s,Object.keys(traps)),seen:false});
      if(nest)for(const id of ['heart','quake','red'])place(i,'item',{id,n:1});
    }
    place(extra[0],'chest',{id:armor});
    place(extra[2],'chest',{id:pick(s,[weapon,'heart','quake'])});
    for(const id of ['herb','rice','bolt',pick(s,['meat','red']),pick(s,['light','blink','sleep','quake']),
      pick(s,['fire','ice']),pick(s,['heart','herb','rice'])]){
      place(pick(s,others),'item',{id,n:id==='bolt'?6:['fire','ice'].includes(id)?3:1});
    }
    log(s,'地下'+f+'階　'+floorName(f)+' に足を踏み入れた。','gold');
    if(f===1)log(s,'地下10階で焔竜を倒し、灯火を取り戻そう。');
    if(f===LAST)log(s,'焔竜の咆哮が響く。赤く光る床から離れよう！','red');
    refresh(s);
  }
  // BFS distance field shared by all pursuing monsters.
  function field(s,source,known=false){
    const cells=new Int16Array(W*H).fill(-1);
    const queue=[source];
    cells[index(source.x,source.y)]=0;
    for(let n=0;n<queue.length;n++){
      const {x,y}=queue[n];
      for(const [dx,dy] of dirs){
        const a=x+dx,b=y+dy,i=index(a,b);
        if(cells[i]!==-1||!step(s,x,y,dx,dy)||(known&&!s.seen[i]))continue;
        const o=known&&obj(s,a,b);
        if(known&&(entity(s,a,b)&&s.visible[i]||o&&o.kind==='trap'&&o.seen))continue;
        cells[i]=cells[index(x,y)]+1;queue.push({x:a,y:b});
      }
    }
    return cells;
  }
  function toward(s,goal){
    if(!open(s,goal.x,goal.y)||!s.seen[index(goal.x,goal.y)])return;
    const p=s.p, cost=field(s,goal,true),d=cost[index(p.x,p.y)];
    if(d<=0)return;
    return dirs.find(([dx,dy])=>step(s,p.x,p.y,dx,dy)&&cost[index(p.x+dx,p.y+dy)]===d-1);
  }
  function hurt(s,n,cause){
    const p=s.p;
    if(s.status!=='play')return;
    p.hp=Math.max(0,p.hp-n);
    fx(s,'hit',p,n,'#ff8b85');
    log(s,cause+'で '+n+' ダメージ。','red');
    if(!p.hp){
      s.status='dead';s.reason=cause;log(s,'力尽きた……','red');
    }
  }
  function heal(s,n){
    const p=s.p, value=Math.min(p.max-p.hp,n);
    p.hp+=value;
    if(value>0){fx(s,'heal',p,'+'+value);log(s,'HPが '+value+' 回復した。','green')}
  }
  function hit(s,e,dmg){
    const p=s.p,[name,,,,xp]=mobs[e.kind];
    e.awake=true;e.sleep=0;
    e.hp-=dmg;
    fx(s,'hit',e,dmg,'#fff3b2');
    log(s,name+'に '+dmg+' ダメージ！');
    if(e.hp>0)return;
    s.enemies.splice(s.enemies.indexOf(e),1);s.kills++;
    fx(s,'poof',e);
    log(s,name+'を倒した！ 経験値 +'+xp,'gold');
    p.exp+=xp;
    while(p.exp>=needed(p)){
      p.exp-=needed(p);p.level++;p.max+=4;p.hp=Math.min(p.hp+10,p.max);
      fx(s,'level',p,'Lv UP');log(s,'レベルが '+p.level+' に上がった！','green');
    }
    if(e.kind==='dragon'){
      s.status='won';log(s,'迷宮の灯火を取り戻した！','gold');
    }else if(!obj(s,e.x,e.y)&&rand(s)<.30){
      s.objects.push({kind:'gold',x:e.x,y:e.y,n:roll(s,5,12)+s.floor,seen:true});
    }
  }
  const lined=(a,b)=>a.x===b.x||a.y===b.y||Math.abs(a.x-b.x)===Math.abs(a.y-b.y);
  const face=(a,b)=>[Math.sign(b.x-a.x),Math.sign(b.y-a.y)];
  function ray(s,source,dir){
    let {x,y}=source;
    const [dx,dy]=dir;
    for(let i=0;i<12&&step(s,x,y,dx,dy);i++){
      x+=dx;y+=dy;
      const e=entity(s,x,y);
      if(e)return e;
      if(at(s.p,x,y))return s.p;
    }
    return null;
  }
  function enemyTurn(s){
    const p=s.p, danger=s.enemies.filter(e=>e.awake||isVisible(s,e));
    if(!danger.length)return;
    const cost=field(s,p);
    for(const e of danger){
      if(s.status!=='play')break;
      const d=dist(e,p), kind=e.kind, [name,,power]=mobs[kind];
      if(e.cold>0){e.cold--;continue}
      if(e.sleep>0){if(d<=1||e.awake)e.sleep--;continue}
      if(isVisible(s,e))e.awake=true;
      if(!e.awake)continue;
      if(e.cd>0)e.cd--;
      if(e.flame){
        if(e.flame.includes(index(p.x,p.y)))hurt(s,18,'焔竜の炎');
        for(const i of e.flame)fx(s,'flame',{x:i%W,y:Math.floor(i/W)});
        delete e.flame;
        continue;
      }
      if(kind==='dragon'&&!e.cd&&d<=5){
        e.cd=5;e.flame=[];
        const escape=dirs.filter(([dx,dy])=>step(s,p.x,p.y,dx,dy)&&!entity(s,p.x+dx,p.y+dy));
        // If a corridor prevents diagonal evasion, spare one open adjacent tile.
        const safe=escape.some(([dx,dy])=>dx&&dy)?null:escape[0];
        e.flame.push(index(p.x,p.y));
        for(const d of dirs.slice(0,4)){
          if(d!==safe&&open(s,p.x+d[0],p.y+d[1]))e.flame.push(index(p.x+d[0],p.y+d[1]));
        }
        log(s,'焔竜が炎を吐く！ 今すぐ赤い床から逃げよう！','red');
        continue;
      }
      if((kind==='mage'||kind==='wisp')&&!e.cd&&d>1&&d<=5&&lined(e,p)&&ray(s,e,face(e,p))===p){
        e.cd=4;fx(s,'ray',e,{x:p.x,y:p.y},kind==='mage'?'#8df4ff':'#ffa75a');
        hurt(s,kind==='mage'?6:8,name+'の魔法');continue;
      }
      if(d===1&&step(s,e.x,e.y,p.x-e.x,p.y-e.y)){
        fx(s,'strike',e,face(e,p));
        hurt(s,Math.max(1,power+roll(s,-1,1)-defense(p)),name+'の攻撃');
        if(kind==='cap'&&rand(s)<.32&&p.hp>0){p.poison=7; log(s,'毒を受けた！ 薬草で治せる。','red')}
        continue;
      }
      if(kind==='rock'&&s.turn%2===0)continue;
      const rank=cost[index(e.x,e.y)];
      if(rank>16){e.awake=false;continue}
      const possible=dirs.filter(([dx,dy])=>step(s,e.x,e.y,dx,dy)&&
        !at(p,e.x+dx,e.y+dy)&&!entity(s,e.x+dx,e.y+dy)&&cost[index(e.x+dx,e.y+dy)]<rank);
      if(!possible.length)continue;
      const score=([dx,dy])=>(e.x+dx-p.x)**2+(e.y+dy-p.y)**2;
      possible.sort((a,b)=>score(a)-score(b));
      const [dx,dy]=possible[0];
      if(isVisible(s,e)||s.visible[index(e.x+dx,e.y+dy)])fx(s,'walk',e,{dx,dy});
      e.x+=dx;e.y+=dy;
    }
  }
  function add(p,id,n=1){
    const found=p.bag.find(it=>it.id===id);
    if(found){found.n+=n;return true}
    if(p.bag.length>=LIMIT)return false;
    p.bag.push({id,n});return true;
  }
  function take(p,it,n=1){
    it.n-=n;
    if(it.n<=0)p.bag.splice(p.bag.indexOf(it),1);
  }
  function warp(s){
    const p=s.p, room=s.grid[index(p.x,p.y)];
    const choices=s.rooms.filter((r,i)=>i+2!==room&&!entity(s,r.cx,r.cy)&&!obj(s,r.cx,r.cy));
    if(!choices.length){log(s,'転移に失敗した。');return}
    const r=pick(s,choices);
    p.x=r.cx;p.y=r.cy;fx(s,'level',p,'転移');
    log(s,'別の部屋に飛ばされた！');
  }
  function underfoot(s,manual=false){
    const p=s.p, o=obj(s,p.x,p.y);
    if(!o)return false;
    switch(o.kind){
      case 'item':case 'chest':{
        if(!add(p,o.id,o.n)){
          log(s,'持ち物がいっぱいだ。道具を使うか、置こう。','red');return false;
        }
        const name=items[o.id][0]+(o.n>1?' ×'+o.n:'');
        log(s,(o.kind==='chest'?'宝箱から':'')+name+'を手に入れた！','gold');
        fx(s,'loot',p,name);break;
      }
      case 'gold':
        p.gold+=o.n;fx(s,'loot',p,'+'+o.n+' G');log(s,o.n+' G を拾った。','gold');break;
      case 'stairs':
        if(manual){generate(s);return true}
        log(s,'下り階段だ。「降りる」で次の階へ。','gold');return false;
      case 'shop':log(s,'行商人がいる。「買い物」で品物を見よう。','gold');return false;
      case 'trap':
        log(s,traps[o.id]+'を踏んだ！','red');
        if(o.id==='warp')warp(s);
        if(o.id==='needle')hurt(s,6,'針の罠');
        if(o.id==='poison')p.poison=9;
        if(o.id==='alarm')for(const e of s.enemies){e.awake=true;e.sleep=0}
        break;
    }
    s.objects.splice(s.objects.indexOf(o),1);
    return true;
  }
  function use(s,it,op){
    const p=s.p, {id,n}=it, [name,,,effect,value]=items[id];
    if(op==='throw'){
      const e=ray(s,p,p.dir);
      if(!e||!isVisible(s,e)||!['weapon','armor','food'].includes(effect))return false;
      fx(s,'ray',p,{x:e.x,y:e.y},'#ffea96');
      take(p,it);
      log(s,name+'を投げた。');
      if(effect==='food'){
        e.sleep=e.kind==='dragon'?2:6;
        e.awake=true;delete e.flame;
        log(s,mobs[e.kind][0]+'は食べるのに夢中だ。','gold');
      }else hit(s,e,value*3+6);
      return true;
    }
    if(op==='drop'){
      if(obj(s,p.x,p.y)){log(s,'足元にはすでに何かある。');return false}
      s.objects.push({kind:'item',id,n,x:p.x,y:p.y,seen:true});
      take(p,it,n);log(s,name+'を置いた。');return true;
    }
    if(effect==='weapon'||effect==='armor'){
      const prev=p[effect];
      if(prev===id)return false;
      if(n>1&&p.bag.length===LIMIT&&!p.bag.some(i=>i.id===prev))return false;
      take(p,it);add(p,prev);p[effect]=id;
      fx(s,'loot',p,name);log(s,name+'を装備した。','gold');return true;
    }
    if(['shoot','burn','freeze'].includes(effect)){
      const e=ray(s,p,p.dir);
      if(!e||!isVisible(s,e)){log(s,'射線上に見える敵がいない。');return false}
      fx(s,'ray',p,{x:e.x,y:e.y},effect==='burn'?'#ff9358':effect==='freeze'?'#96eeff':'#ffebae');
      if(effect==='freeze'){e.cold=e.kind==='dragon'?2:5;delete e.flame}
      hit(s,e,effect==='shoot'?Math.max(1,Math.round(attack(p)*.8)-mobs[e.kind][3]):value);
    }else{
      const targets=s.enemies.filter(e=>isVisible(s,e));
      if(['sleep','quake'].includes(effect)&&!targets.length){log(s,'見える敵がいない。');return false}
      log(s,name+'を使った。','green');
      if(effect==='heal'){p.poison=0;heal(s,value)}
      if(effect==='food'){
        p.food=Math.min(100,p.food+value);
        log(s,'満腹度が '+p.food+' になった。','green');
        if(id==='meat')heal(s,15);
      }
      if(effect==='boost'){p.max+=value;heal(s,value)}
      if(effect==='blink')warp(s);
      if(effect==='light'){
        s.lit=true;s.seen.fill(1);
        for(const o of s.objects)if(o.kind!=='item'&&o.kind!=='gold'&&o.kind!=='chest')o.seen=true;
      }
      if(effect==='quake')for(const e of targets){fx(s,'flame',e);hit(s,e,value)}
      if(effect==='sleep')for(const e of targets){e.sleep=8;e.awake=true;delete e.flame}
    }
    take(p,it);return true;
  }
  function act(s,op,dir=null,id=null){
    if(s.status!=='play')return false;
    const p=s.p;
    s.fx=[];
    if(dir){
      if(!dirs.some(d=>d[0]===dir[0]&&d[1]===dir[1]))return false;
      p.dir=dir;
    }
    const [dx,dy]=p.dir, x=p.x+dx,y=p.y+dy;
    const o=obj(s,p.x,p.y);
    const foe=entity(s,x,y);
    switch(op){
      case 'move': case 'strike':
        if(foe&&step(s,p.x,p.y,dx,dy)){
          fx(s,'swing',p,p.dir);
          hit(s,foe,Math.max(1,attack(p)+roll(s,-1,1)-mobs[foe.kind][3]));
        }else if(op==='strike'){
          fx(s,'swing',p,p.dir);
          let found=false;
          for(const t of s.objects)if(t.kind==='trap'&&!t.seen&&dist(t,p)<=1){
            t.seen=true;found=true;log(s,traps[t.id]+'を発見！','gold');
          }
          if(!found)log(s,'剣を振った。周囲に隠れた罠はない。');
        }else{
          if(!step(s,p.x,p.y,dx,dy))return false;
          fx(s,'walk',p,{dx,dy,player:true});
          p.x=x;p.y=y;
          underfoot(s);
        }
        break;
      case 'use':case 'throw':case 'drop':{
        const it=p.bag.find(i=>i.id===id);
        if(!it||!use(s,it,op))return false;
        break;
      }
      case 'buy':{
        if(o?.kind!=='shop')return false;
        const it=o.stock.find(i=>i.id===id);
        if(!it)return false;
        const price=items[id][5]*it.n;
        if(price>p.gold||!add(p,id,it.n))return false;
        o.stock.splice(o.stock.indexOf(it),1);p.gold-=price;
        log(s,items[id][0]+'を '+price+' G で買った。','gold');fx(s,'loot',p,items[id][0]);
        break;
      }
      case 'floor':
        if(!o||o.kind==='shop'||!underfoot(s,true))return false;
        if(o.kind==='stairs'){s.turn++;return true}
        break;
      case 'wait':break;
      default:return false;
    }
    s.turn++;s.spent++;
    refresh(s);
    if(s.nest&&s.grid[index(p.x,p.y)]===s.nest){
      log(s,'魔物の巣だ！ 包囲される前に通路へ！','red');
      s.nest=0;
    }
    if(s.status==='play')enemyTurn(s);
    refresh(s);
    if(s.status!=='play')return true;
    if(p.food&&s.turn%5===0){
      p.food--;
      if(p.food===20||p.food===5||p.food===0)log(s,'お腹がすいた。食料を使おう！','red');
    }
    if(!p.food)hurt(s,1,'空腹');
    else if(p.poison){
      p.poison--;
      if(s.turn%2===0)hurt(s,2,'毒');
      if(!p.poison)log(s,'毒が抜けた。','green');
    }else if(s.turn%4===0&&p.hp<p.max)p.hp++;
    return true;
  }
  return {W,H,LAST,LIMIT,dirs,items,mobs,traps,create,act,step,open,index,entity,obj,
    isVisible,at,dist,face,lined,ray,attack,defense,needed,floorName,refresh,toward,field};
})();
if(typeof module!=='undefined')module.exports=World;
