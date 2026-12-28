const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=require('node:fs').readFileSync(require.resolve('../docs/profiles.js'),'utf8');

class Storage extends Map {
  get length(){return this.size;}
  key(i){return [...this.keys()][i]??null;}
  getItem(key){return this.get(key)??null;}
  setItem(key,value){this.set(key,String(value));}
}
function element(){
  return {children:[],append(...nodes){this.children.push(...nodes);},
    prepend(node){this.children.unshift(node);},get firstChild(){return this.children[0];},
    replaceChildren(...nodes){this.children=nodes;},setAttribute(k,v){this[k]=v;},focus(){}};
}
function page(localStorage,sessionStorage){
  const nodes={home:element(),pause:{hidden:true}};
  const document={getElementById:id=>id==='switchPlayer'?nodes.home.firstChild:nodes[id],createElement:element};
  const location={href:'https://example.org/game/?lang=zh#room=ABC',hash:'#room=ABC',reload(){this.reloaded=true;}};
  const history={replaceState(_state,_title,url){location.href=url;location.hash='';}};
  const window={addEventListener(k,fn){this[k]=fn;}};
  vm.runInNewContext(source,{window,document,localStorage,sessionStorage,history,location,crypto:webcrypto,confirm:()=>false});
  const api=window.SkylineProfiles;
  api.init({panel(type){
    assert.equal(type,'profiles');
    for(const id of ['profileList','newProfile','profileName','profileMessage'])nodes[id]=element();
  }});
  api.open();
  return {api,location,nodes,window,add(name){
    nodes.profileName.value=name;nodes.newProfile.onsubmit({preventDefault(){}});
  }};
}

test('a fresh local player keeps the old tab, original credentials and unsent scores separate',()=>{
  const local=new Storage([['skyline.nickname','"小蛇"'],['skyline.player','old-token'],['skyline.best','37']]);
  const tab=new Storage(),first=page(local,tab),second=page(local,new Storage());
  first.add(' Ａ同学 ');
  assert.equal(first.location.href,'https://example.org/game/?lang=zh');
  assert.equal(first.location.reloaded,true);
  assert.equal(first.api.key('player'),'skyline.player'); // Late callbacks before unload.
  assert.equal(local.size,4);
  assert.equal(local.get('skyline.player'),'old-token');
  const active=page(local,tab);
  for(const key of ['player','roomKey','best','history','trinkets','trinkets.emperor']){
    assert.match(active.api.key(key),/^skyline\.profile\.[0-9a-f]{16}\./);
    assert.equal(local.getItem(active.api.key(key)),null);
    assert.equal(second.api.key(key),'skyline.'+key);
  }
  assert.equal(active.nodes.home.firstChild.firstChild.textContent,'A同学');
  assert.equal(active.nodes.profileList.children[1]['aria-current'],'true');
  local.set(active.api.key('nickname'),'"改名后"');
  second.window.storage({key:active.api.key('nickname')});
  assert.equal(second.nodes.profileList.children[1].firstChild.textContent,'改名后');
  active.api.refresh();
  assert.equal(active.nodes.home.firstChild.firstChild.textContent,'改名后');
  active.nodes.profileList.children[0].onclick();
  const back=page(local,tab);
  assert.equal(local.get(back.api.key('best')),'37');
  assert.equal(back.nodes.profileList.children[0]['aria-current'],'true');
  back.nodes.profileList.children[1].onclick();
  assert.equal(page(local,tab).api.key('player'),active.api.key('player'));
});
test('invalid names, duplicate profiles and cancelling during a game preserve the selection',()=>{
  const local=new Storage([['skyline.nickname','"原档"']]),tab=new Storage(),p=page(local,tab);
  for(const name of ['','🐍','-A','原档','1234567890123']){
    p.nodes.profileMessage.textContent='';
    p.add(name);assert.ok(p.nodes.profileMessage.textContent);
  }
  p.nodes.pause.hidden=false;
  p.add('访客');
  assert.equal(local.size,1);assert.equal(tab.size,0);assert.ok(!p.location.reloaded);
});
test('blocked tab or local storage does not create a stray player or switch tabs',()=>{
  for(const blocked of ['tab','local']){
    const local=new Storage(),tab=new Storage();
    (blocked==='tab'?tab:local).setItem=()=>{throw new Error('storage disabled');};
    const p=page(local,tab);
    p.add('访客');
    assert.ok(p.nodes.profileMessage.textContent);
    assert.equal(local.size,0);assert.ok(!p.location.reloaded);
    assert.equal(page(local,tab).api.key('player'),'skyline.player');
  }
});
