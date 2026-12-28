'use strict';
const Renderer=(()=>{
  const {W,H,index,open,isVisible,items,dist,dirs,step}=World;
  const {sprites,canvas}=Art;
  const T=32,round=Math.round;
  const cv=document.querySelector('#field'),ctx=cv.getContext('2d',{alpha:false});
  let base,seenCache,sceneKey,torches,crystals,originX,originY,now,tweenStart=-1000,rand,theme;
  let target=null,aim=false;
  const palettes=[
    {floor:['#384958','#3a4c58','#394b56','#40515c','#384954'],line:'#222e3c',edge:'#52636b',moss:['#162f35','#214634','#326046','#537a45','#85a754'],light:'#64eee0'},
    {floor:['#404966','#3d4868','#38405c','#404966','#444e6c'],line:'#21283d',edge:'#5b6b88',moss:['#152941','#24455c','#266377','#398585','#7ce4e1'],light:'#63bfff'},
    {floor:['#56434a','#4f4048','#534249','#514148','#5a464d'],line:'#312433',edge:'#76565b',moss:['#3d2536','#562d36','#773d38','#ab553c','#ea9249'],light:'#ff8e5c'}
  ];
  function rng(seed){
    return (a,b)=>{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return a+Math.floor(seed/4294967296*(b-a+1));
    };
  }
  function rect(g,x,y,w,h,c){
    g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h));
  }
  function line(g,x,y,a,b,c,w=1){
    const d=Math.max(Math.abs(a-x),Math.abs(b-y),1);
    for(let i=0;i<=d;i++)rect(g,x+(a-x)*i/d,y+(b-y)*i/d,w,w,c);
  }
  function glow(g,x,y,r,c,intensity=1,mode='lighter'){
    g.save();g.globalCompositeOperation=mode;g.globalAlpha=intensity;
    const grad=g.createRadialGradient(x,y,1,x,y,r);
    grad.addColorStop(0,c);grad.addColorStop(1,c+'00');
    g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
  }
  function draw(g,id,x,y,scale=1,flip=false){
    const c=sprites[id];
    g.save();g.translate(round(x),round(y));
    g.scale(flip?-1:1,1);g.imageSmoothingEnabled=false;
    g.drawImage(c,-round(c.width*scale/2),-round(c.height*scale),round(c.width*scale),round(c.height*scale));
    g.restore();
  }
  function shadow(g,x,y,w=11){
    for(let i=-3;i<=3;i++)rect(g,x-w+i*i/2,y+i,w*2-i*i,1,'#050b18aa');
  }
  function sparkle(g,x,y,r,c){
    rect(g,x-r,y,r*2+1,1,c);rect(g,x,y-r,1,r*2+1,c);
    if(r>2)rect(g,x-1,y-1,3,3,c);
  }
  function grass(g,x,y,n=6){
    const pal=theme.moss;
    for(let j=0;j<n;j++){
      const a=x+rand(-5,5),b=y+rand(-2,2),d=rand(-3,3),l=rand(2,5);
      line(g,a,b,a+d,b-l,pal[0],2);line(g,a,b,a+d,b-l,pal[rand(1,3)]);
      rect(g,a+d,b-l,1,1,pal[rand(2,4)]);
    }
  }
  function creeper(g,x,y,size){
    const pal=theme.moss;
    for(let i=0;i<size;i++){
      if(i%3===0)x+=rand(-1,1);
      rect(g,x-1,y+i,3,2,'#08182399');
      rect(g,x,y+i,1,1,pal[1]);
      if(i%3!==0)continue;
      const side=rand(0,1)?1:-1;
      rect(g,x+side*2-1,y+i,3,3,pal[1]);
      rect(g,x+side*2-1,y+i,3,2,pal[rand(2,3)]);
      rect(g,x+side*3,y+i+2,1,2,pal[2]);
      rect(g,x+side*2,y+i,1,1,pal[4]);
    }
  }
  function rubble(g,x,y){
    const w=rand(2,6);
    rect(g,x-1,y,w+2,3,'#121c2b99');
    rect(g,x,y-1,w,3,'#263645');
    rect(g,x+1,y-1,w-1,1,'#5d6970');
  }
  function floorTile(g,s,i,j){
    const x=i*T,y=j*T,r=s.grid[index(i,j)],corr=r===1;
    const top=!open(s,i,j-1), bottom=!open(s,i,j+1),left=!open(s,i-1,j),right=!open(s,i+1,j);
    rect(g,x,y,T,T,theme.line);
    const stone=theme.floor[rand(0,4)];
    rect(g,x+1,y+1,30,30,stone);
    rect(g,x+2,y,28,32,stone);
    rect(g,x,y+2,32,28,stone);
    rect(g,x,y+2,1,28,'#14243677');rect(g,x+2,y,28,1,'#17263788');
    rect(g,x+1,y+2,1,rand(10,27),theme.edge+'90');
    rect(g,x+2,y+1,rand(16,29),1,theme.edge+'d0');
    rect(g,x+1,y+31,30,1,'#0b162945');
    for(let n=0;n<24;n++){
      const a=x+rand(2,27),b=y+rand(2,28);
      rect(g,a,b,rand(1,4),rand(1,2),rand(0,1)?'#07102212':'#ace0ca12');
    }
    if(rand(0,6)===0){
      let a=x+rand(4,27),b=y+1;
      for(let n=0;n<4;n++){
        const c=a+rand(-4,4),d=b+rand(1,4);
        line(g,a,b+1,c,d+1,'#bed4cd2a');line(g,a,b,c,d,'#13243799');
        a=c;b=d;
      }
    }
    if(!corr&&rand(0,15)===1){
      for(let k=0;k<4;k++){
        g.save();g.translate(x+16,y+16);g.rotate(Math.PI*k/2);
        line(g,0,-9,9,0,'#9eb6ae42');rect(g,-1,-6,3,2,'#9ab4ab30');
        rect(g,0,-4,1,4,'#9ab4ab30');g.restore();
      }
    }
    if(top||bottom||left||right){
      for(let k=0;k<5;k++){
        const col=['#0b16238c','#0b16235c','#0b162336','#0b16231f','#0b162311'][k];
        if(top)rect(g,x,y+k*2,32,2,col);
        if(bottom)rect(g,x,y+31-k,32,1,col);
        if(left)rect(g,x+k,y,1,32,col);
        if(right)rect(g,x+31-k,y,1,32,col);
      }
      if(rand(0,2)){
        const a=x+(left?5:right?27:rand(5,26)),b=y+(top?4:bottom?27:rand(5,27));
        grass(g,a,b,rand(3,8));
        if(rand(0,1))rubble(g,a-3,b+2);
      }
    }
    if(rand(0,8)===1)rubble(g,x+rand(4,21),y+rand(5,25));
    if(corr)rect(g,x,y,32,32,'#0a132643');
  }
  function brick(g,x,y,w,h,tall=false){
    const c=tall?['#39455b','#3d4c5c','#364253','#334055']:['#273348','#273348','#303a50','#313e50'];
    rect(g,x,y,w,h,'#0b1425');
    rect(g,x+1,y+1,w-2,h-2,c[rand(0,3)]);
    rect(g,x+2,y+1,w-4,1,tall?'#67767a':'#475363');
    rect(g,x+1,y+2,1,h-4,'#66798866');
    rect(g,x+1,y+h-2,w-2,1,'#161e33');
    rect(g,x+w-2,y+2,1,h-3,'#12172a9e');
    for(let k=0;k<w/3;k++)rect(g,x+rand(2,w-4),y+rand(2,h-3),rand(1,2),1,'#10162754');
  }
  function wall(g,s,i,j){
    const x=i*T,y=j*T;
    const front=open(s,i,j+1),side=open(s,i-1,j)||open(s,i+1,j);
    if(front){
      rect(g,x,y,32,32,'#0b1424');
      brick(g,x,y+5,16,11);brick(g,x+16,y+5,16,11);
      brick(g,x,y+16,9,10);brick(g,x+9,y+16,23,10);
      brick(g,x,y+26,32,6,true);
      rect(g,x,y+9,32,4,'#080e1e80');
      rect(g,x,y+13,32,2,'#080e1e40');
      const pillar=side||!open(s,i-1,j+1)||!open(s,i+1,j+1);
      if(pillar){
        rect(g,x+4,y,24,32,'#0b122392');
        brick(g,x+8,y+5,16,23,true);
        rect(g,x+11,y+11,2,14,'#222a3c');rect(g,x+18,y+11,2,14,'#222a3c');
        brick(g,x+5,y+24,22,8,true);brick(g,x+4,y+3,24,8,true);
      }
    }
    if(!front){
      brick(g,x,y,32,16,true);brick(g,x,y+16,32,16,true);
      rect(g,x,y,32,32,'#050c21a0');
      if(side){
        const u=x+(open(s,i+1,j)?16:0);
        brick(g,u,y,16,32,true);
        brick(g,u+2,y+3,12,26);
      }
    }
    if(front){
      brick(g,x,y-3,32,12,true);
      rect(g,x+1,y-3,30,2,'#64767b');
    }
    if(!front&&!side)rect(g,x,y,32,32,'#020d1e75');
    const moss=theme.moss;
    const span=front?10:30;
    const a=rand(0,30);
    for(let k=0;k<(front?28:44);k++){
      const b=x+((a+rand(0,21))%32),d=y+rand(-4,span-4);
      rect(g,b,d,rand(2,6),rand(2,4),moss[rand(0,2)]);
      if(rand(0,2)===0)rect(g,b,d,3,1,moss[rand(3,4)]);
    }
    if(front){
      if(rand(0,4))creeper(g,x+rand(1,7),y+1,rand(8,29));
      if(rand(0,1))creeper(g,x+rand(22,29),y+2,rand(7,18));
    }
  }
  function bake(s){
    sceneKey=s.mapSeed;
    base=canvas(W*T,H*T);seenCache=canvas(W*T,H*T);
    const g=base.getContext('2d');
    rand=rng(s.mapSeed);torches=[];crystals=[];
    theme=palettes[s.floor<4?0:s.floor<7?1:2];
    rect(g,0,0,W*T,H*T,'#070e1d');
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const x=i*T,y=j*T;
      if(open(s,i,j))continue;
      for(let k=0;k<13;k++){
        const a=x+rand(0,31),b=y+rand(0,31),w=rand(4,12);
        rect(g,a,b,w,rand(2,6),'#0e1a2b');rect(g,a+1,b,w-2,1,'#122335');
      }
      if(rand(0,2)===0)grass(g,x+14,y+14);
    }
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      if(open(s,i,j))floorTile(g,s,i,j);
    }
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      if(!open(s,i,j)&&dirs.some(([dx,dy])=>open(s,i+dx,j+dy)))wall(g,s,i,j);
    }
    for(const r of s.rooms){
      for(const i of [r.x+1,r.x+r.w-2]){
        if(!open(s,i,r.y-1)){
          torches.push({x:i*T+16,y:r.y*T-17,i,j:r.y});
        }
      }
      for(const [i,j] of [[r.x-1,r.y+r.h-2],[r.x+r.w,r.y+1],[r.x+r.w,r.y+r.h-1],[r.x-1,r.y]]){
        if(open(s,i,j))continue;
        const x=i*T+16,y=j*T+21;
        crystals.push({x,y,i,j,near:i===r.x-1?i+1:i-1});
        draw(g,'crystal',x,y,rand(1,2)===1?1:1.25,!!rand(0,1));grass(g,x-5,y);
        if(rand(0,1))draw(g,'crystal',x+9,y+4,.6);
      }
    }
    if(s.floor>=4){
      g.globalCompositeOperation='source-atop';rect(g,0,0,W*T,H*T,s.floor<7?'#3523ac20':'#ba2e162c');
      g.globalCompositeOperation='source-over';
    }
  }
  function lighting(s){
    const g=seenCache.getContext('2d');
    g.clearRect(0,0,seenCache.width,seenCache.height);
    g.fillStyle='#020716';g.fillRect(0,0,seenCache.width,seenCache.height);
    // Soften the margin of explored rooms while keeping distant floors out of sight.
    g.globalCompositeOperation='destination-out';
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const id=index(i,j);
      if(!s.seen[id]||!s.grid[id])continue;
      const visible=s.visible[id],x=i*T,y=j*T;
      const edge=dirs.some(([dx,dy])=>!s.visible[index(i+dx,j+dy)]);
      if(visible&&edge)glow(g,x+16,y+16,87,'#ffffff',.90,'destination-out');
      if(!visible)rect(g,x,y,T,T,'#ffffff50');
      else rect(g,x,y,T,T,'#ffffff');
    }
    g.globalCompositeOperation='source-over';
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const id=index(i,j);
      if(s.grid[id]&&!s.visible[id])rect(g,i*T,j*T,32,32,s.seen[id]?'#030a1980':'#030916e6');
    }
  }
  function fire(g,x,y,n){
    const t=now/140+n;
    glow(g,x,y-2,68+3*Math.sin(t),'#ff751e',.26);
    glow(g,x,y-2,33,'#fc5916',.45);
    rect(g,x-3,y+3,6,11,'#161525');rect(g,x-1,y+3,2,9,'#b36330');
    rect(g,x-4,y+8,8,2,'#171420');rect(g,x-3,y+8,6,1,'#ff9d38');
    rect(g,x-5,y+2,10,4,'#241623');rect(g,x-5,y+2,10,1,'#ffb635');
    rect(g,x-3,y+4,6,1,'#b6501a');
    for(let k=0;k<13;k++){
      const shift=round(k*.21*Math.sin(t+k*.4)),w=round(4.7-k*.36+Math.sin(t*3+k*.6)*.6);
      rect(g,x+shift-w,y+1-k,w*2+1,1,k>9?'#ff7820':'#ff9e1b');
      if(k<9)rect(g,x+shift-w+1,y+1-k,Math.max(1,w*2-1),1,'#ffee4e');
      if(k<6)rect(g,x+shift-2,y+1-k,4,1,'#ffffce');
    }
    for(let k=0;k<3;k++){
      const f=(now/65+7*k+3*n)%23;
      rect(g,x+5*Math.sin(k+f*.33),y-6-f,1,2,f<16?'#ffdd4b':'#fa7138a1');
    }
  }
  function resize(){
    const w=cv.clientWidth,h=cv.clientHeight;
    const portrait=w/h<.93;
    const scale=portrait?Math.min(w/9.8,h/11.4):Math.min(w/16,h/11.9);
    const cw=round(w*T/scale),ch=round(h*T/scale);
    if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;ctx.imageSmoothingEnabled=false}
  }
  function toWorld(px,py){
    const b=cv.getBoundingClientRect();
    return {x:Math.floor(((px-b.left)*cv.width/b.width+originX)/T),
            y:Math.floor(((py-b.top)*cv.height/b.height+originY)/T)};
  }
  function position(p){
    return [p.x*T+16-originX,p.y*T+16-originY];
  }
  function creature(g,s,e,t){
    const hero=e===s.p;
    const [cx,cy]=position(e);
    const a=s.fx.find(f=>f.type==='walk'&&f.x+f.detail.dx===e.x&&f.y+f.detail.dy===e.y);
    const thrust=s.fx.find(f=>(f.type==='swing'||f.type==='strike')&&f.x===e.x&&f.y===e.y);
    const impact=s.fx.some(f=>f.type==='hit'&&f.x===e.x&&f.y===e.y);
    const arc=thrust?Math.sin(Math.min(1,t/155)*Math.PI)*7:0;
    const travel=a?(1-Math.min(1,t/121))**2:0;
    const x=round(cx-(a?a.detail.dx*T*travel:0)+(thrust?arc*thrust.detail[0]:0));
    const y=round(cy-(a?a.detail.dy*T*travel:0)+(thrust?arc*thrust.detail[1]:0));
    const bob=round(Math.sin(now/340+e.x)*.78);
    const hop=round(Math.sin(Math.sqrt(travel)*Math.PI)*4);
    const float=e.kind==='bat'?round(Math.sin(now/200)*2)+4:e.kind==='wisp'?3+bob:0;
    const foot=y+10+bob-hop-float;
    shadow(g,x,y+9,hero?12:e.kind==='dragon'?17:10);
    g.save();
    if(impact&&t<160)g.filter='brightness(1.8)';
    if(hero){
      const flip=e.dir[0]<0,back=e.dir[1]<0;
      if(!thrust)draw(g,items[e.weapon][1],x+(flip?-11:11),foot-1,1,flip);
      draw(g,back?'back':'hero',x,foot,1,flip);
      if(thrust&&arc){
        const a=Math.atan2(e.dir[1],e.dir[0]);
        g.save();g.translate(x,y-3);g.rotate(a);
        for(let k=-9;k<=9;k++){
          const theta=k*.113;
          rect(g,Math.cos(theta)*21,Math.sin(theta)*21,3,3,'#ffca57');
          rect(g,Math.cos(theta)*19,Math.sin(theta)*19,4,3,'#fff6bc');
        }
        g.rotate(.8);draw(g,items[e.weapon][1],7,2,1.3);
        g.restore();
      }
      if(!thrust||t>180){
        const dx=e.dir[0],dy=e.dir[1],gap=dy<0?26:17;
        const u=x+dx*gap,v=y+dy*gap;
        for(let i=-3;i<=3;i++){
          rect(g,u+i*dy-dx*Math.abs(i)-1,v-i*dx-dy*Math.abs(i)-1,3,3,'#362821');
        }
        for(let i=-3;i<=3;i++)rect(g,u+i*dy-dx*Math.abs(i),v-i*dx-dy*Math.abs(i),1,2,'#ffe56e');
      }
    }else{
      if(e.cold)g.filter='hue-rotate(115deg) brightness(1.5)';
      const scale=e.kind==='dragon'?1.6:1;
      draw(g,e.kind,x,foot,scale,x<position(s.p)[0]);
      const h=round(sprites[e.kind].height*scale);
      g.filter='none';
      if(e.sleep||e.cold){
        const c=e.sleep?'#b7c4ff':'#83eaff';
        if(e.sleep){
          const a=x+8,b=foot-h-3+bob;
          rect(g,a,b,5,1,c);rect(g,a,b+4,5,1,c);line(g,a,b+4,a+4,b,c);
          rect(g,a+6,b-6,4,1,c);rect(g,a+6,b-3,4,1,c);line(g,a+6,b-3,a+9,b-6,c);
        }else{
          rect(g,x-11,foot-18,22,17,'#65dbff80');rect(g,x-10,foot-18,20,1,'#cbfeff');
        }
      }
      if(e.hp<e.max||e.kind==='dragon'){
        const w=e.kind==='dragon'?38:20;
        rect(g,x-w/2-1,foot-h-5,w+2,4,'#080b17');
        rect(g,x-w/2,foot-h-4,Math.max(1,w*e.hp/e.max),2,'#ff6568');
      }
    }
    g.restore();
  }
  function effects(g,s,t){
    if(t>830)return;
    for(const f of s.fx){
      const [x,y]=position(f);
      if(f.type==='ray'&&t<235){
        const [a,b]=position(f.detail);
        line(g,x,y,a,b,f.color,3);line(g,x+1,y+1,a+1,b+1,'#fff9ea');
      }
      if(f.type==='flame'&&t<370)glow(g,x,y,24,'#ff7212',1-t/370);
      if(f.type==='poof'||f.type==='hit'||f.type==='level'||f.type==='flame'){
        for(let i=0;i<9&&t<370;i++){
          const a=i*2.4,r=t/13;
          rect(g,x+Math.cos(a)*r,y+Math.sin(a)*r-t/34,2,2,i%2?'#ffba56':'#fff8ce');
        }
      }
      if(!['hit','loot','level','heal'].includes(f.type))continue;
      g.save();g.globalAlpha=Math.min(1,(830-t)/260);
      const b=y-17-Math.min(18,t/12)-(f.type==='level'?13:0);
      g.textAlign='center';g.font='bold '+(f.type==='hit'?12:9)+'px sans-serif';
      g.strokeStyle='#0a1121';g.lineWidth=2.5;
      g.fillStyle=f.color||(f.type==='heal'?'#87ffa9':'#ffe381');
      g.strokeText(f.detail,x,b);g.fillText(f.detail,x,b);g.restore();
    }
  }
  function frame(s,time){
    now=time;
    const t=now-tweenStart;
    if(sceneKey!==s.mapSeed){bake(s);lighting(s)}
    const g=ctx,w=cv.width,h=cv.height,p=s.p;
    const moving=s.fx.find(f=>f.type==='walk'&&f.detail.player&&f.x+f.detail.dx===p.x&&f.y+f.detail.dy===p.y);
    const travel=moving?(1-Math.min(1,t/121))**2:0;
    const shake=s.fx.some(f=>f.type==='hit'&&World.at(f,p.x,p.y))&&t<150?Math.sin(t*.17)*2:0;
    originX=round(p.x*T+16-w/2-(moving?moving.detail.dx*T*travel:0)+shake);
    originY=round(p.y*T+16-h*(w<h?.52:.51)-(moving?moving.detail.dy*T*travel:0));
    rect(g,0,0,w,h,'#020716');
    g.drawImage(base,-originX,-originY);
    g.drawImage(seenCache,-originX,-originY);
    for(const c of crystals){
      if(!s.visible[index(c.near,c.j)])continue;
      const x=c.x-originX,y=c.y-originY;
      glow(g,x,y-7,43,theme.light,.21+.03*Math.sin(now/600+c.x));
      if(Math.sin(now/430+c.y+c.x)>.83)sparkle(g,x+1,y-16,2,'#c9ffff');
    }
    for(const [i,a] of torches.entries())if(s.visible[index(a.i,a.j)])fire(g,a.x-originX,a.y-originY,i);
    const [px,py]=position(p);
    glow(g,px,py,102,'#ffd992',.12);
    for(const o of s.objects){
      if(!isVisible(s,o)||!o.seen)continue;
      const [x,y]=position(o);
      const kind=o.kind==='item'?items[o.id][1]:o.kind==='shop'?'merchant':o.kind;
      if(kind==='gold'||kind==='chest'){
        glow(g,x,y,23,'#ffba38',.16+.04*Math.sin(now/310));
      }
      if(kind!=='stairs'&&kind!=='trap')shadow(g,x,y+8,9);
      const bob=kind==='potion'||o.kind==='item'?round(Math.sin(now/460)):0;
      draw(g,kind,x,y+(kind==='stairs'?12:kind==='shop'?9:7)+bob);
      if(kind==='stairs'||kind==='merchant'){
        const y0=y-(kind==='stairs'?17:20)+round(Math.sin(now/220));
        for(let i=0;i<4;i++)rect(g,x+i-3,y0+i,7-2*i,1,'#ffec94');
      }
      if(['gold','chest','potion'].includes(kind)){
        const t=Math.sin(now/280+o.x);
        if(t>.35)sparkle(g,x+6,y-11,round(3*t),'#fff9c5');
      }
    }
    for(const e of s.enemies)if(e.flame)for(const i of e.flame){
      const [x,y]=position({x:i%W,y:Math.floor(i/W)});
      rect(g,x-16,y-16,32,32,'#ff312aab');rect(g,x-15,y-15,30,30,'#82112575');
    }
    if(target&&isVisible(s,target)&&open(s,target.x,target.y)){
      const [x,y]=position(target);
      g.strokeStyle='#ffe49398';g.lineWidth=1;g.strokeRect(x-15.5,y-15.5,31,31);
    }
    if(aim){
      for(const [dx,dy] of dirs){
        const locked=p.dir[0]===dx&&p.dir[1]===dy;
        for(let i=1;i<=12;i++){
          const a=p.x+dx*i,b=p.y+dy*i;
          if(!step(s,a-dx,b-dy,dx,dy)||!s.visible[index(a,b)])break;
          rect(g,px+dx*i*T-15,py+dy*i*T-15,31,31,locked?'#ffe76164':'#a3eada28');
          if(World.entity(s,a,b))break;
        }
      }
    }
    for(const e of [...s.enemies.filter(e=>isVisible(s,e)),p].sort((a,b)=>a.y-b.y))creature(g,s,e,t);
    for(let i=0;i<42;i++){
      const x=(i*113+Math.sin(now/2200+i)*12+w)%w,y=(i*61-now/91%h+h)%h;
      const a=Math.sin(i+now/980);
      if(a>.05)rect(g,x,y,1,1,'rgba(227,255,177,'+a*.69+')');
    }
    effects(g,s,t);
  }
  function update(s){
    tweenStart=performance.now();
    if(sceneKey===s.mapSeed)lighting(s);
    frame(s,tweenStart);
  }
  return {frame,resize,update,toWorld,hover:p=>{target=p},aim:b=>{aim=b}};
})();
