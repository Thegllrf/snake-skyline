const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../docs/portfolio.js'),'utf8');

// Record the labels actually drawn to each print without requiring a native
// canvas library. drawImage restores the base layer before signing a print.
function preview(score,{emperor=true,gallery=false}={}){
  const image={isConnected:true},toggle={parentElement:{hidden:true}};
  const root={querySelector(selector){
    if(selector.startsWith('#sheet'))return image;
    if(selector==='#toggleEdition')return toggle;
    return {};
  }};
  const window={},document={...root,createElement(tag){
    assert.equal(tag,'canvas');
    let labels=[];
    const ctx={
      fillText(s){labels.push(s)},drawImage(base){labels=base.labels()},
      fill(){},fillRect(){},stroke(){},strokeRect(){},beginPath(){},arc(){},clip(){},
      rect(){},translate(){},rotate(){},scale(){},save(){},restore(){}
    };
    return {getContext:()=>ctx,labels:()=>labels.slice(),toDataURL:()=>JSON.stringify(labels)};
  }};
  let calls=0;
  const game={score,emperor,drawing(){
    calls++;
    return {first:{x:0,y:0},last:{x:1,y:0},steps:1,edges:[[0,0,1,0]]};
  }};
  vm.runInNewContext(source,{window,document,navigator:{userAgent:''},setTimeout,clearTimeout,
    matchMedia:()=>({matches:false}),Path2D:class{moveTo(){} lineTo(){}}
  });
  const update=window.attachPortfolio(game,new Date(2026,11,28),gallery?root:document);
  update('小明',null);
  return {image,toggle,update,drawings:()=>calls};
}

test('emperor print hides the player and keeps the actual design for the original edition',()=>{
  const {image,toggle,update,drawings}=preview(9);
  const cover=image.src;
  assert.equal(drawings(),0);
  assert.match(cover,/建筑学硕士（在读）/);
  assert.doesNotMatch(cover,/小明|轨迹|排名|得分/);
  update('小圆',{name:'小圆',rank:8,score:9});
  assert.equal(image.src,cover);
  toggle.onclick();
  assert.equal(drawings(),1);
  assert.match(image.src,/小圆/);
  assert.match(image.src,/#8/);
  assert.match(image.src,/本局轨迹/);
  toggle.onclick();
  assert.equal(image.src,cover);
  update('刚输入的署名',null);
  toggle.onclick();
  assert.match(image.src,/刚输入的署名/);
  assert.doesNotMatch(image.src,/#8/);
  assert.equal(drawings(),1);
});

test('graduation changes the degree at 10, without affecting ordinary prints or the public gallery',()=>{
  const {image}=preview(10);
  assert.match(image.src,/建筑学硕士/);
  assert.doesNotMatch(image.src,/在读/);
  for(const options of [{emperor:false},{gallery:true}]){
    const {image,toggle}=preview(10,options);
    assert.match(image.src,/小明/);
    assert.match(image.src,/本局轨迹/);
    assert.equal(toggle.parentElement.hidden,true);
  }
});
