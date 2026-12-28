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
test('independent rewards stack, the pool never repeats and stops cleanly at five',t=>{
  const {tomorrow,reload}=setup(t);
  assert.equal(Bags.record(finish({score:10,daily:Game.brief('2026-12-28'),designBonus:()=>2})),3);
  const drawn=new Set();
  for(let i=0;i<4;i++)drawn.add(Bags.draw().id);
  tomorrow();
  assert.equal(Bags.record(finish({daily:Game.brief('2026-12-29'),designBonus:()=>6})),1);
  drawn.add(Bags.draw().id);
  assert.deepEqual(drawn,new Set(['shades','crown','bow','halo','pencil']));
  reload();tomorrow();
  assert.equal(Bags.record(finish({score:200})),0);
  assert.equal(Bags.count(),0);assert.equal(Bags.draw(),null);
  assert(Bags.items.every(item=>Bags.has(item.id)));
});
test('corrupt local duplicates are ignored; practice invites contain only a public metric',t=>{
  const {store}=setup(t,{owned:['bow','bow','fake'],bags:500});
  assert.equal(Bags.count(),4);assert(!Bags.has('fake'));
  Bags.draw();assert.equal(store().owned.length,2);
  for(const item of Bags.items){
    const url=new URL(Bags.link(item));
    assert.equal(url.origin,'https://thegllrf.github.io');
    assert.equal(url.pathname,'/snake-skyline/');
    assert.equal(url.search,'');
    assert.match(url.hash,/^#practice=(turns|height|gifts|reuse|line)$/);
  }
});
