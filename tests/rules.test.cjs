'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../src/world.js');
const {act,create,refresh,index,items,field,dirs,step,dist,at}=W;
const use=(s,id,dir)=>act(s,'use',dir,id);

function emptyRoom(){
  const s=create(12);
  s.objects=[];s.enemies=[];refresh(s);
  return s;
}
function enemy(s,kind,x,y,hp=W.mobs[kind][1]){
  const e={kind,x,y,hp,max:hp,cold:0,sleep:0,cd:0,awake:false};
  s.enemies.push(e);
  return e;
}

test('All tiles, objects and goals reachable in 50 complete sets of floors',()=>{
  for(let seed=0;seed<50;seed++){
    const s=create(seed);
    for(let f=1;f<=W.LAST;f++){
      assert.equal(f,s.floor);
      const d=field(s,s.p);
      assert(s.grid.every((tile,i)=>!tile||d[i]>=0));
      const all=[...s.objects,...s.enemies,s.p].map(o=>index(o.x,o.y));
      assert.equal(new Set(all).size,all.length);
      assert(all.every(i=>d[i]>=0));
      assert.equal(s.enemies.filter(e=>e.kind==='dragon').length,Number(f===W.LAST));
      const stairs=s.objects.filter(o=>o.kind==='stairs');
      assert.equal(stairs.length,Number(f<W.LAST));
      assert.equal(s.objects.filter(o=>o.kind==='shop').length,Number(f%2===0));
      if(f<W.LAST){
        Object.assign(s.p,{x:stairs[0].x,y:stairs[0].y});
        assert(act(s,'floor'));
      }
    }
  }
});
test('Walls and diagonal corners block movement, attacks and missiles without wasting turns',()=>{
  const s=emptyRoom();
  s.grid[index(26,19)]=0;
  const e=enemy(s,'bat',26,18);
  assert(!act(s,'move',[1,0]));
  assert(!act(s,'move',[1,-1]));
  assert(!use(s,'bolt',[1,-1]));
  assert.equal(s.turn,0);assert.equal(e.hp,12);
  assert.equal(s.p.bag.find(it=>it.id==='bolt').n,6);
});
test('Only committed actions advance enemies; bump attacks do not move the hero',()=>{
  const s=emptyRoom(),e=enemy(s,'slime',27,19,1);
  assert(!act(s,'floor'));
  assert.equal(e.x,27);
  assert(act(s,'wait'));assert.equal(e.x,26);
  assert(act(s,'move',[1,0]));
  assert.equal(s.kills,1);assert.equal(s.turn,2);
  assert.equal(s.p.x,25);assert.equal(s.p.hp,32);
});
test('Loot, equipment exchange, throwing, dropping, pickup and full inventory',()=>{
  const s=emptyRoom(),p=s.p;
  s.objects.push({x:26,y:19,kind:'chest',id:'fang'});
  assert(act(s,'move',[1,0]));
  assert(use(s,'fang'));
  assert.equal(p.weapon,'fang');assert(p.bag.some(it=>it.id==='sword'));
  assert(act(s,'drop',null,'sword'));
  assert(act(s,'floor'));
  const e=enemy(s,'cap',28,19,10);
  assert(act(s,'throw',[1,0],'rice'));
  assert(e.sleep>0);assert.equal(e.x,28);
  assert(act(s,'throw',[1,0],'sword'));
  assert.equal(s.kills,1);
  p.bag=Object.keys(items).slice(0,W.LIMIT).map(id=>({id,n:1}));
  s.objects.push({kind:'item',id:'aegis',x:26,y:19,n:1});
  assert(!act(s,'floor'));assert.equal(W.obj(s,26,19).id,'aegis');
});
test('Search reveals traps; automatic routes skip known traps',()=>{
  const s=emptyRoom();
  const trap={x:26,y:19,kind:'trap',id:'needle'};
  s.objects.push(trap);
  assert(act(s,'strike'));assert(trap.seen);
  assert.notDeepEqual(W.toward(s,{x:27,y:19}),[1,0]);
  assert(act(s,'move',[1,0]));assert.equal(s.p.hp,26);assert.equal(s.objects.length,0);
});
test('Food, recovery, poison cure and starvation death',()=>{
  const s=emptyRoom(),p=s.p;
  p.hp=16;
  for(let i=0;i<5;i++)act(s,'wait');
  assert.equal(p.hp,17);assert.equal(p.food,99);
  p.food=0;assert(use(s,'rice'));assert.equal(p.food,50);
  p.poison=5;assert(use(s,'herb'));assert.equal(p.poison,0);assert.equal(p.hp,32);
  p.food=0;p.hp=1;act(s,'wait');
  assert.equal(s.status,'dead');assert(!act(s,'wait'));
});
test('An unaffordable purchase leaves money, time and stock intact',()=>{
  const s=emptyRoom(),p=s.p;
  const shop={x:p.x,y:p.y,kind:'shop',stock:[{id:'ice',n:3}]};
  s.objects.push(shop);
  p.gold=113;assert(!act(s,'buy',null,'ice'));assert.equal(s.turn,0);assert.equal(shop.stock.length,1);
  p.gold++;assert(act(s,'buy',null,'ice'));assert.equal(p.gold,0);
  assert.equal(p.bag.find(it=>it.id==='ice').n,5);assert.equal(shop.stock.length,0);
});
test('Dragon telegraphs a dodgeable blast; ice interrupts it',()=>{
  for(const escape of ['step','ice','wait']){
    const s=emptyRoom(),e=enemy(s,'dragon',28,19);
    act(s,'wait');assert(e.flame.includes(index(25,19)));
    if(escape==='ice')assert(use(s,'ice',[1,0]));
    else if(escape==='step')assert(act(s,'move',[1,-1]));
    else act(s,'wait');
    assert(!e.flame);
    assert.equal(s.p.hp,escape==='wait'?14:32);
  }
});
test('The saved RNG and game state resume deterministically',()=>{
  const s=create(82);
  act(s,'move',[-1,0]);
  const resumed=JSON.parse(JSON.stringify({...s,fx:[],visible:null}));
  refresh(resumed);
  for(const g of [s,resumed]){
    act(g,'wait');act(g,'strike',[-1,0]);act(g,'move',[-1,0]);
  }
  assert.deepEqual(resumed,s);
});
