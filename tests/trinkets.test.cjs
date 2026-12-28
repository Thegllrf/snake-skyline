const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const SnakeGame=require('../docs/engine.js');
const source=fs.readFileSync(require.resolve('../docs/trinkets.js'),'utf8');
function closet(saved={},owned=[]){
  const localStorage={getItem:k=>saved[k],setItem:(k,v)=>{saved[k]=v}};
  const window={SnakeGame,Bags:{has:id=>owned.includes(id)}};
  const document={createElement:()=>({getContext:()=>({
    fillRect(){},save(){},restore(){},translate(){},scale(){}
  })})};
  vm.runInNewContext(source,{window,localStorage,document});
  return window.Trinkets;
}

test('seven free trinkets follow the actual Beijing daily brief rotation',()=>{
  const kit=closet(),seen=new Set();
  for(let day=1;day<=7;day++){
    const date='2026-12-0'+day;
    const current=kit.today(Date.parse(date+'T00:00+08:00'));
    assert.equal(current.title,SnakeGame.brief(date).title);
    assert.equal(current.item.metric,SnakeGame.brief(date).metric);
    assert(kit.available(current.item.id));
    seen.add(current.item.id);
  }
  assert.equal(seen.size,7);
  assert.equal(kit.items.filter(i=>!kit.available(i.id)).length,5);
  for(const item of kit.items){
    assert.equal(kit.image(item.id,1),kit.image(item.id,1));
    assert.equal(kit.image(item.id).width,24);
  }
});

test('one item per slot, opt-out and wardrobe persistence, with bag ownership required',()=>{
  const store={},owned=[];
  const k=closet(store,owned);
  for(const id of ['duck','radar','rocket','shades','bow'])k.toggle(id);
  assert.deepEqual({...k.chosen()},{back:'duck',neck:'radar',tail:'rocket'});
  k.toggle('lunch');k.toggle('pulse');
  owned.push('crown','bow');k.toggle('crown');k.toggle('bow');
  assert.deepEqual({...closet(store,owned).chosen()},{head:'crown',back:'lunch',neck:'bow',tail:'rocket'});
  assert.deepEqual({...closet(store).chosen()},{back:'lunch',tail:'rocket'});
  k.toggle('bow');
  assert.equal(k.chosen().neck,undefined);
  k.clear();
  assert.deepEqual({...closet(store,owned).chosen()},{});
  assert.deepEqual({...closet({'skyline.trinkets':'{"head":"lunch","back":"<bad>"}'}).chosen()},{});
  assert.deepEqual({...closet({'skyline.trinkets':'bad json'}).chosen()},{});
});

test('bites animate only the props, preserve draw state, and hairpins keep the face clear',()=>{
  const kit=closet({},['shades']);
  for(const id of ['duck','radar','rocket','shades'])kit.toggle(id);
  const draw=[];
  let saved=0;
  const ctx={save(){saved++},restore(){saved--},drawImage(...args){draw.push(args)}};
  const points=Array.from({length:5},(_,i)=>({x:130-28*i,y:30}));
  const trace=JSON.stringify(points);
  kit.draw(ctx,points,28,180,0);
  assert.equal(draw.length,3);
  kit.draw(ctx,points,28,210,1);
  assert(draw[3][3]>draw[0][3]);
  kit.head(ctx,130,30,30,false,0,'classic');
  assert.equal(draw.length,7);
  assert.equal(JSON.stringify(points),trace);
  points[4]={...points[0]};
  draw.length=0;
  kit.draw(ctx,points,28,0,0);
  assert.equal(draw.length,2);
  for(const [,x,y,w,h] of draw)assert(Math.hypot(x+w/2-130,y+h/2-30)-w/2>15);
  assert.equal(saved,0);
});

test('hidden outfit combinations follow equipped slots, survive reload and clear on removal',()=>{
  const save={},kit=closet(save);
  assert.equal(kit.secret(),null);
  kit.toggle('mute');kit.toggle('lock');
  assert.equal(kit.secret()[0],'小班家教证');
  assert.match(closet(save).secret()[1],/系统已拦截/);
  kit.toggle('lock');assert.equal(kit.secret(),null);
  for(const [a,b,title] of [['lunch','caps','名校常驻'],['carton','ruler','弹性考勤'],['ring','rocket','榜一见习家属'],['pulse','lock','仅限探视']]){
    kit.clear();kit.toggle(a);kit.toggle(b);assert.equal(kit.secret()[0],title);
  }
});
