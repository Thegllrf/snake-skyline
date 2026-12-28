const {test} = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../docs/engine.js');
const academy = require('../docs/academy.js');

function setup(data = {}) {
  const init = () => academy.init({
    read:(key,fallback) => data[key] ?? fallback,
    save:(key,value) => { data[key] = JSON.parse(JSON.stringify(value)); }
  });
  init();
  return {data,init};
}
function run(moves) {
  const game = new Game(15,17,23);
  game.start();
  const dir = {u:'up', r:'right', d:'down', l:'left'};
  for (const m of moves) {
    if (game.dir !== dir[m]) assert.equal(game.turn(dir[m]), true);
    game.step();
  }
  assert.equal(game.state, 'over');
  return game;
}
const badge = id => academy.progress().find(a => a.id === id);
const unlocked = id => badge(id).unlocked;

test('all Elo boundaries, offline cache and default rating', () => {
  const {init} = setup();
  assert.equal(academy.rating(), 1000);
  const names = ['留学中介','建筑本科生','康奈尔水硕','清华驻校骑手','家父基金合伙人','直播间名誉老公','留学中介董事长'];
  for (const [i,n] of [800,1000,1200,1400,1600,1800].entries()) {
    assert.equal(academy.tier(n-1),names[i]);
    assert.equal(academy.tier(n),names[i+1]);
  }
  academy.rating(1555);
  academy.rating(Infinity);
  init();
  assert.equal(academy.rating(),1555);
  assert.equal(academy.tier(academy.rating()),'家父基金合伙人');
});

test('defence uses actual cells and bends, excluding the failed move', () => {
  setup();
  const game = run('rrrruuullllddddrrrrrrrr');
  const report = academy.review(game);
  assert.equal(report.steps,game.trace().length - 1);
  assert.equal(report.turns,4);
  assert.equal(report.repeats,1);
  assert.equal(report.longest,7);
  assert.equal(report.comments.length,3);
  assert.match(report.comments[0][2],/四个转角/);
  assert.match(report.comments[1][2],/1 步/);
  assert.match(report.comments[2][2],/还差 9 分/);
  assert(!unlocked('minimal'));
  assert.deepEqual(academy.record(game),['极简主义大师']);
  assert(!unlocked('self'));
  const crash = run('ruld');
  assert.equal(academy.review(crash).turns,2);
  assert.match(academy.review(crash).comments[1][2],/撞上了自己/);
  assert.deepEqual(academy.record(crash),['学术近亲繁殖']);
  const wall = run('uuuuuuuuu');
  assert.match(academy.review(wall).comments[1][2],/北侧/);
  assert.equal(academy.review(wall).self,false);
});

test('medical totals and single-game degrees use independent counters', () => {
  const {data,init} = setup({totals:{bonuses:98}});
  const round = {score:99, bonusCount:1, brands:new Set()};
  data.totals.bonuses++;
  academy.record(round);
  academy.record(round);
  assert.equal(badge('medical').value,99);
  assert.equal(badge('degree').value,9);
  assert.match(academy.review(round).comments[2][2],/5 分来自奶奶/);
  init();
  assert(!unlocked('medical'));
  assert(!unlocked('degree'));
  assert.deepEqual(academy.record({score:5,bonusCount:1}),['医保局重点关注对象']);
  assert(!unlocked('degree'));
  assert.deepEqual(academy.record({score:100,brands:new Set()}),['学历通胀']);
});

test('brand collection ignores certificates, repeats and medical bonuses', () => {
  setup();
  academy.record({score:15,bonusCount:3});
  assert.equal(badge('brands').value,0);
  academy.record({score:4,brands:new Set(['LV','Gucci','diploma'])});
  academy.record({score:2,brands:['LV','Chanel']});
  assert.equal(badge('brands').value,3);
  assert.deepEqual(academy.record({score:1,brands:['Dior']}),['消费主义批判']);
});

test('five zeroes must be consecutive, survive reload and stay unlocked after scoring', () => {
  const {init} = setup();
  for (let i=0;i<4;i++) academy.record({score:0});
  academy.record({score:1});
  for (let i=0;i<4;i++) academy.record({score:0});
  init();
  assert(!unlocked('venture'));
  assert.deepEqual(academy.record({score:0}),['连续创业者']);
  academy.record({score:3});
  assert(unlocked('venture'));
});

test('legacy history is imported once, without double-counting existing totals', () => {
  const {init} = setup({best:102,totals:{bonuses:99},history:[
    {score:0,replay:{cols:15,rows:17,moves:'ruld'}},
    {score:0},{score:0},{score:0},
    {score:9,replay:{cols:15,rows:17,bonusCount:1,moves:'rrrruuullllddddrrrrrrrr'}}
  ]});
  init();
  assert(!unlocked('venture'));
  assert.equal(badge('medical').value,99);
  assert(unlocked('degree') && unlocked('brands') && unlocked('minimal') && unlocked('self'));
  assert.deepEqual(academy.record({score:0}),['连续创业者']);
});

test('wear only earned titles, including a bounty won before or after round settlement', () => {
  const {init} = setup({academy:{worn:'<img src=x>', hunter:0}});
  assert.equal(academy.title(),'');
  assert.equal(academy.wear('hunter'),false);
  const game = {score:2};
  assert(academy.bounty(game));
  assert.deepEqual(academy.record(game),['猎榜人']);
  assert(!academy.bounty(game));
  assert(academy.wear('hunter'));
  init();
  assert.equal(academy.title(),'猎榜人');
  academy.record(run('ruld'));
  assert(academy.wear('self'));
  assert.equal(academy.title(),'学术近亲繁殖');
  assert(academy.wear(''));
  assert.equal(academy.title(),'');
  setup();
  const earned = academy.record(game);
  assert(academy.bounty());
  assert.deepEqual(earned,['猎榜人']);
});

test('blocked local storage still allows an in-memory academic record', () => {
  const denied = () => { throw Error('Unavailable'); };
  academy.init({read:denied,save:denied});
  academy.record(run('ruld'));
  academy.wear('self');
  assert.equal(academy.title(),'学术近亲繁殖');
});

test('daily awards require two design points in one current Beijing-day attempt', t => {
  const {init} = setup();
  t.mock.method(Date,'now',()=>Date.parse('2026-12-28T16:10:00Z'));
  const day = '2026-12-29';
  const game = run('uuuuuuuuu');
  assert.equal(game.designBonus('line'),4);
  academy.record(game);
  assert(!unlocked('line'));
  const stale = run('uuuuuuuuu');
  stale.daily = {day:'2026-12-28',metric:'line'};
  academy.record(stale);
  assert.equal(badge('line').value,0);
  for (let i=0;i<2;i++) academy.record({
    score:1,daily:{day,metric:'line'},designBonus:metric=>metric==='line'?1:5
  });
  init();
  assert.equal(badge('line').value,1);
  assert(!unlocked('line') && !unlocked('height'));
  const current = run('uuuuuuuuu');
  current.daily = {day,metric:'line'};
  assert.deepEqual(academy.record(current),['五道口单王']);
  assert(!unlocked('height'));
  assert.equal(badge('legend').value,1);
  const repeated = run('uuuuuuuuu');
  repeated.daily = {day,metric:'line'};
  assert.deepEqual(academy.record(repeated),[]);
  assert.equal(badge('legend').value,1);
});

test('seven distinct daily themes unlock wearable titles and the permanent collection award', async t => {
  const {init} = setup();
  const names = {reuse:'校园绕圈冠军',edge:'香蜜湖漂流家',turns:'前首席改稿师',
    height:'学历垂直起飞',line:'五道口单王',bonus:'医保夜行侠',gifts:'天使打赏人'};
  let now = Date.parse('2026-12-28T12:00:00Z');
  t.mock.method(Date,'now',()=>now);
  for (let i=0;i<7;i++,now+=86400000) {
    const daily = Game.brief(new Date(now).toISOString().slice(0,10));
    const {metric} = daily;
    const game = {score:1,daily,designBonus:key=>key===metric?2:0};
    if (metric === 'bonus') {
      game.bonusCount = 1;
      game.score = 5;
      game.designBonus = Game.prototype.designBonus;
      assert.equal(game.designBonus('bonus'),3);
    }
    const expected = [names[metric]];
    if (i === 6) expected.push('七日传奇校友');
    assert.deepEqual(academy.record(game),expected);
    assert.equal(badge('legend').value,i+1);
    assert(academy.wear(metric));
    init();
    assert.equal(academy.title(),names[metric]);
  }
  assert(academy.wear('legend'));
  init();
  assert.equal(academy.title(),'七日传奇校友');
  const {badges} = await import('../leaderboard/rooms.mjs');
  for (const name of [...Object.values(names),academy.title()]) assert(badges.includes(name));
});
