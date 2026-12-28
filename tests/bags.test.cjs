const test=require('node:test');
const assert=require('node:assert/strict');
const Bags=require('../docs/bags.js');
const Game=require('../docs/engine.js');

function setup(t,initial){
  let store=initial,now=Date.parse('2026-12-28T15:59:50Z');
  t.mock.method(Date,'now',()=>now);
  const reload=()=>Bags.init({
    read:(k,fallback)=>{assert.equal(k,'bags');return store??fallback},
    save:(k,s)=>{assert.equal(k,'bags');store=structuredClone(s)}
  });
  reload();
  return {reload,store:()=>store,tomorrow:()=>{now+=86400000},midnight:()=>{now+=10000}};
}
function finish(overrides={}){
  return {state:'over',score:1,...overrides};
}
test('first visit grants one locally saved bag; refresh and opening cannot mint another',t=>{
  const {reload}=setup(t);
  assert.equal(Bags.count(),1);
  reload();
  const item=Bags.draw();
  assert(Bags.has(item.id));
  assert.equal(Bags.count(),0);
  assert.equal(Bags.draw(),null);
  reload();
  assert(Bags.has(item.id));assert.equal(Bags.count(),0);
});
test('only completed games count; first play follows Beijing midnight and graduation is once',t=>{
  const {midnight,reload}=setup(t);
  const g=new Game(15,17,42);
  assert.equal(Bags.record(g),0);
  g.start();assert.equal(Bags.record(g),0);
  while(g.state==='playing')g.step();
  assert.equal(Bags.record(g),1);assert.equal(Bags.record(g),0);
  assert.equal(Bags.record(finish({score:9})),0);
  assert.equal(Bags.record(finish({score:12})),1);
  reload();
  assert.equal(Bags.record(finish({score:30})),0);
  midnight();
  assert.equal(Bags.record(finish({state:'won',score:100})),1);
  assert.equal(Bags.count(),4);
});
test('current official theme requires two points; practice and expired themes only earn first play',t=>{
  setup(t);
  const daily=Game.brief('2026-12-28');
  assert.equal(Bags.record(finish({practice:daily,designBonus:()=>3})),1);
  assert.equal(Bags.record(finish({daily,practice:true,designBonus:()=>3})),0);
  assert.equal(Bags.record(finish({daily:Game.brief('2026-12-27'),designBonus:()=>5})),0);
  assert.equal(Bags.record(finish({daily,designBonus:()=>1})),0);
  const success=()=>finish({daily,designBonus:metric=>metric===daily.metric?2:0});
  assert.equal(Bags.record(success()),1);
  assert.equal(Bags.record(success()),0);
  assert.equal(Bags.count(),3);
});
test('independent rewards stack, the pool never repeats and stops cleanly at nine',t=>{
  const {tomorrow,reload}=setup(t);
  assert.equal(Bags.record(finish({score:10,daily:Game.brief('2026-12-28'),designBonus:()=>2})),3);
  const drawn=new Set();
  for(let i=0;i<4;i++)drawn.add(Bags.draw().id);
  tomorrow();
  assert.equal(Bags.record(finish({daily:Game.brief('2026-12-29'),designBonus:()=>6})),2);
  for(let i=0;i<2;i++)drawn.add(Bags.draw().id);
  for(let i=0;i<3;i++){
    reload();tomorrow();
    assert.equal(Bags.record(finish()),1);
    drawn.add(Bags.draw().id);
  }
  assert.deepEqual(drawn,new Set(['shades','crown','bow','halo','pencil','veil','blackcard','license','fund']));
  reload();tomorrow();
  assert.equal(Bags.record(finish({score:200})),0);
  assert.equal(Bags.count(),0);assert.equal(Bags.draw(),null);
  assert(Bags.items.every(item=>Bags.has(item.id)));
});
test('corrupt local duplicates are ignored; practice invites contain only a public metric',t=>{
  const {store}=setup(t,{owned:['bow','bow','fake'],bags:500});
  assert.equal(Bags.count(),8);assert(!Bags.has('fake'));
  Bags.draw();assert.equal(store().owned.length,2);
  for(const item of Bags.items){
    const url=new URL(Bags.link(item));
    assert.equal(url.origin,'https://thegllrf.github.io');
    assert.equal(url.pathname,'/snake-skyline/');
    assert.equal(url.search,'');
    assert.match(url.hash,/^#practice=(turns|height|gifts|reuse|line)$/);
  }
});
test('a completed first-edition album gets one welcome bag without resetting milestones',t=>{
  const owned=['pencil','shades','bow','crown','halo'],today='2026-12-28';
  const {reload,store,tomorrow}=setup(t,{owned,bags:0,degree:true,first:today,theme:today});
  assert.equal(Bags.count(),1);
  assert.equal(store().edition,2);
  assert(owned.every(Bags.has));
  reload();
  assert.equal(Bags.count(),1);
  assert.equal(Bags.record(finish({score:18,daily:Game.brief(today),designBonus:()=>4})),0);
  const newItems=new Set([Bags.draw().id]);
  for(let i=0;i<3;i++){
    reload();
    assert.equal(Bags.count(),0);
    tomorrow();
    assert.equal(Bags.record(finish()),1);
    newItems.add(Bags.draw().id);
  }
  assert.deepEqual(newItems,new Set(['veil','blackcard','license','fund']));
  reload();
  assert.equal(Bags.draw(),null);
});
test('an album completed after the expansion cannot trigger the welcome bag',t=>{
  const {reload}=setup(t,{owned:['pencil','shades','bow','crown','halo'],edition:2,bags:0});
  reload();assert.equal(Bags.count(),0);
});
test('new collectibles have shareable commissions, rarity labels and distinct wearable 22px sprites',()=>{
  const designs=new Set();
  const labels={veil:'SSR',blackcard:'SSR',license:'UR',fund:'UR'};
  assert.deepEqual(Bags.items.filter(i=>i.rarity).map(i=>i.id),Object.keys(labels));
  assert(!Bags.items.some(i=>i.id==='emperor'));
  for(const item of Bags.items){
    assert.equal(item.rarity,labels[item.id]);
    assert.equal(item.quip.length,2);
    assert(item.major&&item.task);
    const pixels=[];
    const c={save(){},restore(){},fillRect(x,y,w,h){
      assert(x>=1&&y>=1&&x+w<=23&&y+h<=23);
      assert(w>0&&h>0&&this.fillStyle);
      pixels.push([x,y,w,h,this.fillStyle]);
    }};
    Bags.icon(c,item.id,12,12,22,22);
    assert(pixels.length>25);
    designs.add(JSON.stringify(pixels));
  }
  assert.equal(designs.size,9);
});
