// Each tab keeps its own choice. Capture the prefix once, before the other
// modules load, so a late reply from a departing page still saves to its owner.
(() => {
  'use strict';
  const tab='skyline.activeProfile';
  const profileKey=(id,name)=>id?'skyline.profile.'+id+'.'+name:'skyline.'+name;
  const idPattern=/^[0-9a-f]{16}$/;
  const slotPattern=/^skyline\.profile\.([0-9a-f]{16})\.nickname$/;
  const $=id=>document.getElementById(id);
  function read(id,name){
    try{return JSON.parse(localStorage.getItem(profileKey(id,name)));}
    catch{return null;}
  }
  function active(){
    try{
      const id=sessionStorage.getItem(tab);
      if(idPattern.test(id)&&read(id,'nickname'))return id;
    }catch{}
    return '';
  }
  const current=active();
  const key=name=>profileKey(current,name);
  const label=id=>read(id,'nickname')||read(id,'roomName')||'原玩家';
  // Each new slot already has a nickname. Use those keys as the directory
  // rather than copying credentials or racing to rewrite one shared array.
  function slots(){
    const ids=[];
    for(let i=0;i<localStorage.length;i++){
      const match=slotPattern.exec(localStorage.key(i));
      if(match)ids.push(match[1]);
    }
    return ['',...ids.sort()];
  }
  function node(tag,txt){
    const el=document.createElement(tag);
    el.textContent=txt;
    return el;
  }
  let panel;
  function refresh(){
    const button=$('switchPlayer');
    if(!button)return;
    const name=label(current);
    button.firstChild.textContent=name;
    button.setAttribute('aria-label','当前玩家 '+name+'，换人');
    button.title='当前玩家 '+name+'，换人';
    if($('profileList'))renderSlots();
  }
  function unavailable(){
    $('profileMessage').textContent='浏览器无法保存档案。请允许网站存储后重试。';
  }
  function renderSlots(){
    const list=$('profileList');
    list.replaceChildren();
    try{
      for(const id of slots()){
        const item=node('button',''),name=node('bdi',label(id));
        const best=Number(read(id,'best'))||0;
        const meta=node('small',(id?'':'原档 · ')+'本机最高 '+best+' 分');
        const status=node('strong',id===current?'当前':'切换');
        item.type='button';
        if(id===current){
          item.disabled=true;
          item.setAttribute('aria-current','true');
        }else item.onclick=()=>select(id);
        item.append(name,meta,status);
        list.append(item);
      }
    }catch{unavailable();}
  }
  function select(id,name){
    if(!$('pause').hidden&&!confirm('换人会结束未完成的对局。仍要换人吗？'))return;
    try{
      if(!name&&id&&!read(id,'nickname')){renderSlots();return;}
      sessionStorage.setItem(tab,id);
      if(name){
        if(localStorage.getItem(profileKey(id,'nickname'))!==null)throw new Error();
        localStorage.setItem(profileKey(id,'nickname'),JSON.stringify(name));
      }
      if(location.hash)history.replaceState(null,'',location.href.split('#')[0]);
      location.reload();
    }catch{
      try{sessionStorage.setItem(tab,current);}catch{}
      renderSlots();
      unavailable();
    }
  }
  function open(){
    panel('profiles','这局谁来玩？','返回',
      '<p class="profileNote">每人独立保存成绩、作品、段位和换装。换人只切换这个标签页，随时能换回来。</p>'+
      '<div id="profileList"></div>'+
      '<form id="newProfile">'+
      '<label for="profileName">新玩家 · 1–12 字</label>'+
      '<input id="profileName" autocomplete="off" maxlength="12" placeholder="输入昵称" autocapitalize="off" spellcheck="false">'+
      '<button type="submit">新建并切换</button></form>'+
      '<div role="status" id="profileMessage"></div>'+
      '<p class="profileNote">档案只保存在这个浏览器，不设密码。使用这台设备的人都能切换、改名和撤榜。</p>');
    renderSlots();
    $('newProfile').onsubmit=e=>{
      e.preventDefault();
      const input=$('profileName'),feedback=$('profileMessage');
      const name=input.value.normalize('NFKC').trim();
      if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·.-]{0,11}$/u.test(name)){
        feedback.textContent='请用文字或数字开头，昵称 1–12 字，不支持表情。';
        input.focus();return;
      }
      try{
        if(slots().some(id=>label(id)===name)){
          feedback.textContent='本机已有这个昵称，请直接切换或另取昵称。';
          input.focus();return;
        }
        const id=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');
        select(id,name);
      }catch{unavailable();}
    };
  }
  function init(options){
    panel=options.panel;
    const button=node('button','');
    button.id='switchPlayer';button.type='button';button.onclick=open;
    button.append(node('bdi',''),node('span','换人'));
    $('home').prepend(button);
    refresh();
    window.addEventListener('storage',e=>{
      if(e.key===null||e.key===key('roomName')||e.key==='skyline.nickname'||slotPattern.test(e.key))refresh();
    });
  }
  window.SkylineProfiles={key,init,open,refresh};
})();
