'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../src/world.js');
// This test driver knows the terrain and goal locations. It never edits the state.
// All movement, combat, equipment changes and floor transitions go through act().
const {obj,entity,items,dirs,dist,isVisible,at,index,face,act}=W;
function path(s,goal){
 const q=[s.p],visited=new Set([index(s.p.x,s.p.y)]);
 for(let a=0;a<q.length;a++){
  const p=q[a];
  for(const d of dirs){
   if(!W.step(s,p.x,p.y,...d))continue;
   const x=p.x+d[0],y=p.y+d[1],i=index(x,y);
   if(visited.has(i))continue;
   if(at(goal,x,y))return p.first||d;
   q.push({x,y,first:p.first||d});visited.add(i);
  }
 }
}
function play(seed){
 const s=W.create(seed);const p=s.p;

 const has=id=>p.bag.some(it=>it.id===id);
 const report=()=>[s.floor,s.turn,p.level,p.hp+'/'+p.max,p.food,p.gold,s.kills,p.weapon,p.armor,has('rice')].join(' ');
 for(let turn=0;turn<3500&&s.status==='play';turn++){
  const close=s.enemies.filter(e=>isVisible(s,e)).sort((a,b)=>dist(p,a)-dist(p,b));
  const near=close.find(e=>dist(e,p)===1&&W.step(s,p.x,p.y,...face(p,e)));
  const boss=s.enemies.find(e=>e.kind==='dragon');
  const step=(...args)=>{if(!act(s,...args))throw Error(JSON.stringify(args))};
  const use=id=>step('use',null,id);
  const better=id=>['weapon','armor'].includes(items[id][3])&&items[id][4]>items[p[items[id][3]]][4];
  if(boss?.flame?.includes(index(p.x,p.y))){
   const escape=dirs.find(([x,y])=>W.step(s,p.x,p.y,x,y)&&!boss.flame.includes(index(p.x+x,p.y+y))&&!entity(s,p.x+x,p.y+y));
   if(escape){step('move',escape);continue}
  }
  if(p.hp<p.max*.48&&has('red')){use('red');continue}
  if((p.max-p.hp>=21||(p.poison&&p.max-p.hp>=10))&&has('herb')){use('herb');continue}
  if(p.food<=45&&has('rice')){use('rice');continue}
  if(p.food<=24&&has('meat')){use('meat');continue}
  const gear=p.bag.find(it=>better(it.id));
  if(gear){use(gear.id);continue}
  if(has('heart')){use('heart');continue}
  if(close.length>=3&&has('quake')){use('quake');continue}
  const aim=dirs.map(d=>[d,W.ray(s,p,d)]).find(([d,e])=>e&&isVisible(s,e));
  if(aim){
   const [d,e]=aim;
   if(e.kind==='dragon'&&!e.cold&&has('ice')){step('use',d,'ice');continue}
   if(e.hp>=26&&has('fire')){step('use',d,'fire');continue}
   if(!near&&has('bolt')){step('use',d,'bolt');continue}
  }
  if(near){step('strike',face(p,near));continue}
  const shop=obj(s,p.x,p.y);
  if(shop?.kind==='shop'){
   const want=shop.stock.find(it=>p.gold>=items[it.id][5]*it.n&&better(it.id)&&p.bag.length<16);
   if(want){step('buy',null,want.id);continue}
  }
  if(close.length){step('move',path(s,close[0]));continue}
  if(shop?.kind==='stairs'){step('floor');continue}
  const priority=s.objects.filter(o=>['item','chest','gold'].includes(o.kind)&&p.bag.length<14&&isVisible(s,o))
  const target=priority.sort((a,b)=>dist(p,a)-dist(p,b))[0]||s.objects.find(o=>o.kind==='stairs')||boss;
  const d=path(s,target);if(!d)throw Error(report());
  step('move',d);
 }
 return s;
}
test('A complete run from the first room through the dragon uses only legal actions',()=>{
  const s=play(1);
  assert.equal(s.status,'won');
  assert.equal(s.floor,10);
  assert(s.p.hp>0);
  assert(!s.enemies.some(e=>e.kind==='dragon'));
  assert(!act(s,'wait'));
});
