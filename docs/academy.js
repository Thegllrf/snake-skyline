// Offline academic record. The server remains authoritative for live Elo.
(() => {
  'use strict';
  const levels = [
    [-Infinity, '留学中介', '同学，你这个背景，咱们冲一下。'],
    [800, '建筑本科生', '楼还没封顶，发际线先退台了。'],
    [1000, '康奈尔水硕', '导师说水太多，我改报了滨水建筑。'],
    [1200, '清华驻校骑手', '一天进三次清华，每次都得报尾号。'],
    [1400, '家父基金合伙人', '天使轮三百万，尽调在饭桌上做的。'],
    [1600, '直播间名誉老公', '她喊了声家人们，你连婚房都画好了。'],
    [1800, '留学中介董事长', '终于靠学历赚到钱了。别人的。']
  ];
  const brands = ['LV', 'Chanel', 'Gucci', 'Dior'];
  const daily = [
    ['reuse', '校园绕圈冠军', '校园环线 · 单局有效重访 8 格'],
    ['edge', '香蜜湖漂流家', '香蜜湖 · 单局沿外墙走满 6 个有效格'],
    ['turns', '前首席改稿师', '改稿日 · 单局有效转弯 6 次'],
    ['height', '学历垂直起飞', '专升本 · 单局纵向跨度 6 层'],
    ['line', '五道口单王', '外卖日 · 一段直线走 4 格'],
    ['bonus', '医保夜行侠', '夜班日 · 单局刷 1 次医药费'],
    ['gifts', '天使打赏人', '直播日 · 单局吃 4 件普通道具']
  ];
  const hunter = '猎榜人';
  const awards = [
    ['medical', '医保局重点关注对象', '累计刷 100 次医药费', 100],
    ['degree', '学历通胀', '单局拿到 10 张毕业证', 10],
    ['minimal', '极简主义大师', '一局的轨迹正好有 4 个转角', 1],
    ['self', '学术近亲繁殖', '咬到自己的身体', 1],
    ['brands', '消费主义批判', '集齐四个奢侈品牌', 4],
    ['venture', '连续创业者', '连续 5 局得零分', 5],
    ['hunter', hunter, '赢下排行榜悬赏挑战', 1],
    ...daily.map(entry => [...entry, 2]),
    ['legend', '七日传奇校友', '集齐 7 枚每日主题称号', daily.length]
  ];
  const natural = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const scoreOf = n => Number.isSafeInteger(n) ? n : 1000;
  const level = n => levels.reduce((k, item, i) => scoreOf(n) >= item[0] ? i : k, 0);
  const tier = n => levels[level(n)][1];
  const pick = (n, texts) => texts[n % texts.length];
  let io = {}, state, recent, lastGame, bountyGame;

  function facts(game) {
    const score = natural(game.score), bonus = natural(game.bonusCount);
    const items = Math.max(0, score - bonus * 5);
    const degrees = Math.floor(score / 10);
    // In older replays the first four regular pickups always preceded a diploma.
    const labels = game.brands instanceof Set || Array.isArray(game.brands)
      ? game.brands : brands.slice(0, items);
    const mask = brands.reduce((m, name, i) => m | ((labels.has ? labels.has(name) : labels.includes(name)) << i), 0);
    const raw = typeof game.moves === 'string' && game.moves.length <= 30000 && !/[^udlr]/.test(game.moves) ? game.moves : '';
    const moves = game.state === 'over' ? raw.slice(0, -1) : raw;
    let turns = 0, straight = 0, longest = 0, repeats = 0;
    const cols = natural(game.cols) || 24, rows = natural(game.rows) || 14;
    let x = Math.floor((cols - 1) / 2), y = Math.floor(rows / 2);
    const seen = new Set([y * cols + x]);
    for (let i = 0; i < moves.length; i++) {
      const d = moves[i];
      if (i && d !== moves[i - 1]) {turns++; straight = 0;}
      longest = Math.max(longest, ++straight);
      x += (d === 'r') - (d === 'l');
      y += (d === 'd') - (d === 'u');
      if (seen.has(y * cols + x)) repeats++;
      seen.add(y * cols + x);
    }
    const d = raw.at(-1);
    const edge = {u:'北', r:'东', d:'南', l:'西'}[d];
    const nx = x + (d === 'r') - (d === 'l'), ny = y + (d === 'd') - (d === 'u');
    const self = game.collision === 'self' || (!game.collision && game.state === 'over' &&
      !!d && nx >= 0 && nx < cols && ny >= 0 && ny < rows);
    return {score, bonus, items, degrees, mask, turns, longest, repeats, edge, self,
      steps:moves.length, cells:seen.size, won:game.state === 'won'};
  }

  function review(game) {
    const f = facts(game);
    const {score, bonus, items, degrees, turns, longest, repeats, steps, cells, edge} = f;
    const plan = turns === 0 ? '一条直线走了 ' + steps + ' 格。转专业申请已送到铁道学院。'
      : turns === 4 ? '四个转角，一个不多。极简主义这门课，你来代我讲。'
      : pick(steps, [
        '全程拐了 ' + turns + ' 次。我只问一句，抬着沙发怎么进门？',
        '最长的走廊有 ' + longest + ' 格。建议在中间加个服务区。',
        steps + ' 步，' + turns + ' 个转角。下次交图，记得给快递员配导航。'
      ]);
    const city = f.won ? '全图 ' + cells + ' 格都被你走遍了。请给市政绿地留个位置。'
      : f.self ? '最后一格撞上了自己。这个路口的产权纠纷，你一个人就能解决。'
      : repeats ? '有 ' + repeats + ' 步踩回了老地块。你叫它城市更新，我看像回家拿钥匙。'
      : '一口气走过 ' + cells + ' 块地，最后撞上' + (edge ? edge + '侧' : '') + '红线。规划局的章比墙还硬。';
    const budget = bonus ? '总分 ' + score + ' 里有 ' + (bonus * 5) + ' 分来自奶奶。请把她列为项目资助人。'
      : degrees ? items + ' 件道具，换来 ' + degrees + ' 张毕业证。请财务处核对一下学位库存。'
      : score ? '购物小票值 ' + score + ' 分，离毕业还差 ' + (10 - score) + ' 分。下次试试开发票。'
      : '走了 ' + steps + ' 步，花了零元，拿了零分。预算执行得很严格。';
    const metric=(game.practice||game.daily)?.metric;
    const after={
      reuse:'绕回原地 '+repeats+' 次。对方已修改路线，你怎么还没改专业？',
      edge:'湖景不限量，充气泵按小时计费。合租的另一位怎么不签字？',
      turns:'转向 '+turns+' 次，工牌也翻过来了。背面写着「访客」。',
      height:'学历叠了这么高，怎么承重的还是第一张？',
      line:'校内最长直线 '+longest+' 格。你把「清华常驻」写进简历了？',
      bonus:'探视记录 '+bonus+' 次。视频不用交，家属没签放映许可。',
      gifts:'天使轮 300 万，投资人随父姓。请解释一下预算表里的「守护续费」。'
    };
    return {...f, comments:[['方教授','建筑设计',plan], ['卢教授','城市规划',city], ['金教授','工程造价',after[metric]||budget]]};
  }

  function read(key, fallback) {
    try { return io.read?.(key, fallback) ?? fallback; } catch { return fallback; }
  }
  function persist() {
    try { io.save?.('academy', {...state}); } catch { /* Keep the session usable offline. */ }
  }
  function progress() {
    const values = { ...state, brands:brands.filter((_, i) => state.mask & (1 << i)).length };
    values.legend = daily.filter(([metric]) => state[metric] >= 2).length;
    return awards.map(([id,name,hint,goal]) => {
      const value = Math.min(goal, values[id]);
      return {id,name,hint,goal,value,unlocked:value === goal};
    });
  }
  function title() {
    return progress().find(a => a.unlocked && a.id === state.worn)?.name || '';
  }
  function wear(id) {
    if (id && !progress().some(a => a.id === id && a.unlocked)) return false;
    state.worn = id || '';
    persist();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('academytitle',{detail:title()}));
    return true;
  }
  function update(game) {
    const f = facts(game);
    state.medical += f.bonus;
    state.degree = Math.max(state.degree, f.degrees);
    state.minimal ||= Number(f.turns === 4);
    state.self ||= Number(f.self);
    state.mask |= f.mask;
    state.streak = f.score === 0 ? Math.min(5, state.streak + 1) : 0;
    state.venture = Math.max(state.streak, state.venture);
  }
  function init(config = {}) {
    io = config;
    recent = new WeakMap();
    lastGame = bountyGame = null;
    const old = read('academy', null);
    state = {rating:scoreOf(old?.rating), worn:old?.worn || '', mask:natural(old?.mask) & 15};
    for (const field of ['medical','degree','minimal','self','streak','venture','hunter']) {
      state[field] = natural(old?.[field]);
    }
    for (const [metric] of daily) state[metric] = Math.min(2, natural(old?.[metric]));
    // First run only. Totals already include the recent history.
    if (!old) {
      const history = read('history', []);
      if (Array.isArray(history)) for (const entry of history.slice(0,5).reverse()) {
        if (!Number.isSafeInteger(entry?.score) || entry.score < 0) continue;
        const replay = entry.replay || {};
        const full = entry.score - 4 * natural(replay.bonusCount) === replay.cols * replay.rows - 5;
        update({...replay, score:entry.score, state:full ? 'won' : 'over'});
      }
    }
    state.degree = Math.max(state.degree, Math.floor(natural(read('best', 0)) / 10));
    state.medical = Math.max(state.medical, natural(read('totals', {})?.bonuses));
    if (!title()) state.worn = '';
    persist();
  }
  function rating(n) {
    if (Number.isSafeInteger(n) && n !== state.rating) {state.rating = n; persist();}
    return state.rating;
  }
  function record(game, extra = {}) {
    if (recent.has(game)) return recent.get(game);
    const locked = progress().filter(a => !a.unlocked);
    update(game);
    const metric = game.daily?.metric;
    // Use the same Beijing midnight cutoff as the daily competition. A player
    // needs two design points in one attempt; retries never add together.
    if (daily.some(([id]) => id === metric) && typeof game.designBonus === 'function' &&
        game.daily.day === new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)) {
      const points = natural(game.designBonus(metric));
      state[metric] = Math.max(state[metric], Math.min(2, points));
    }
    state.medical = Math.max(state.medical, natural(read('totals', {})?.bonuses));
    if (extra.bounty) state.hunter = 1;
    const unlocked = progress().filter(a => a.unlocked && locked.some(b => a.id === b.id)).map(a => a.name);
    // In ghost mode the duel can resolve just before the local record is saved.
    if (game === bountyGame) unlocked.push(hunter);
    recent.set(game, unlocked);
    lastGame = game;
    persist();
    return unlocked;
  }
  function bounty(game = lastGame) {
    if (state.hunter) return false;
    state.hunter = 1;
    bountyGame = game;
    persist();
    recent.get(game)?.push(hunter);
    if (typeof document !== 'undefined') {
      const tag = document.querySelector('.acaEntry .acaTag');
      if (tag) tag.textContent = '新称号 · 猎榜人';
    }
    return true;
  }

  // Small, hand-drawn arcade badges. All SVG inputs below are static shapes.
  const badges = {
    medical:['#ff8f9b','M3 6H21V20H3ZM8 6V3H16V6','M10 9H14V11H17V15H14V18H10V15H7V11H10Z'],
    degree:['#ffdb61','M3 5H21V16H3ZM3 9H21M7 16V19H18','M13 12H17V22L15 20L13 22Z'],
    minimal:['#75dfc4','M3 18V5H20V19H9V12H15','M12 10H16V14H12Z'],
    self:['#b6eb6a','M4 4H19V8H9V16H15V13H12V10H20V20H4Z','M16 4H18V6H16Z'],
    brands:['#ff92ca','M5 8H19L21 21H3ZM8 8V3H16V8','M8 13L12 10L16 13L12 18Z'],
    venture:['#ffac6c','M9 15V8L12 2L15 8V15L20 19V13L15 10M9 10L4 13V19Z','M10 17H14L12 22Z'],
    hunter:['#99d9ff','M4 7H20V17H4ZM7 4V20M17 4V20','M9 9H15V15H9Z'],
    reuse:['#98e6b2','M4 6H16V3L22 8L16 13V10H8V15H15V19H4Z','M10 14H17V20H10Z'],
    edge:['#69d6ed','M2 12H22L18 19H6ZM3 21H21','M11 3L5 10H11ZM14 5V10H20Z'],
    turns:['#ffb488','M3 17L4 21L9 20L21 8L16 3Z','M5 16L9 20M13 6L18 11'],
    height:['#b5a2ff','M4 20V12H9V8H14V4H20V20Z','M8 15H10V17H8ZM14 10H16V12H14Z'],
    line:['#ffcb58','M4 10H18L22 16H6ZM2 5H10M1 8H6','M5 16H9V20H5ZM16 16H20V20H16Z'],
    bonus:['#70cac7','M13 2Q8 16 21 15Q17 24 7 20Q-2 7 13 2Z','M16 4H19V6H21V9H19V11H16V9H14V6H16Z'],
    gifts:['#ff76ac','M4 9H20V20H4ZM3 6H21V10H3ZM12 6L7 2L6 6M12 6L17 2L18 6','M10 6H14V20H10Z'],
    legend:['#ffcb30','M3 5L8 10L12 3L16 10L21 5L19 19H5ZM5 16H19','M10 13L12 10L14 13L12 16Z']
  };
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(label, className, action) {
    const node = el('button', className, label);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function icon(id) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const [color,outline,accent] = badges[id];
    for (const [d,fill,width] of [[outline,id === 'minimal' ? 'none' : color,2],[accent,'#fffceb',1.5]]) {
      const path = document.createElementNS(ns,'path');
      path.setAttribute('d',d);
      path.setAttribute('fill',fill);
      path.setAttribute('stroke','#171734');
      path.setAttribute('stroke-width',width);
      svg.append(path);
    }
    return svg;
  }
  function portrait(index) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','acaPortrait');
    const draw = (d,color) => {
      const path = document.createElementNS(ns,'path');
      path.setAttribute('d',d);
      path.setAttribute('fill',color);
      svg.append(path);
    };
    const dark = '#27233f', skin = ['#fbbc86','#ffcd93','#d88c64'][index];
    draw('M0 0H24V24H0Z',['#959cff','#79e4b7','#ffd761'][index]);
    draw('M2 24V21H5V19H8V17H16V19H19V21H22V24Z',dark);
    draw('M7 19H17L12 24Z','#fffce2');
    draw('M11 19H13V22H11Z','#fa4b6a');
    draw('M4 12V16H6V18H9V19H15V18H18V16H20V12H18V6H6V12Z',skin);
    draw('M8 11H10V13H8ZM14 11H16V13H14ZM10 16H14V17H10Z',dark);
    draw('M6 14H9V15H6ZM15 14H18V15H15Z','#e48162');
    if (index === 0) {
      draw('M4 13V6H6V4H9V3H17V5H20V13H18V8H14V7H7V12H6V13Z','#fdf5de');
      draw('M5 10H19V14H13V11H11V14H5ZM6 11V13H10V11ZM14 11V13H18V11Z',dark);
      draw('M9 15H15V16H9Z','#fff8dc');
    } else if (index === 1) {
      draw('M3 19V7H5V4H11V2H17V4H16V5H19V7H21V19H18V11H15V9H12V7H10V9H8V10H6V19Z','#54233f');
      draw('M12 4H16V5H12ZM4 15H6V17H4ZM18 15H20V17H18Z','#ffe364');
      draw('M10 16H14V17H10Z','#bf1952');
    } else {
      draw('M4 13V7H6V5H9V7H7V11H6V13ZM20 13V7H18V5H15V7H17V11H18V13Z',dark);
      draw('M7 9H11V10H7ZM13 9H17V10H13ZM8 16H10V15H14V16H16V17H8ZM10 18H14V19H10Z',dark);
      draw('M14 11H17V12H14Z','#ddf8ff');
    }
    return svg;
  }
  function profile(root) {
    const rank = level(state.rating), next = levels[rank+1];
    const panel = el('div','acaRank');
    const line = el('div','acaLine');
    line.append(el('b','',tier(state.rating)), el('span','acaNumber','Elo ' + state.rating));
    panel.append(line);
    if (next) {
      const meter = el('progress');
      const start = rank ? levels[rank][0] : 0;
      meter.max = next[0] - start;
      meter.value = Math.max(0,state.rating - start);
      meter.setAttribute('aria-label','当前段位进度');
      panel.append(meter,el('span','','距「' + next[1] + '」还差 ' + (next[0] - state.rating) + ' 分'));
    } else panel.append(el('span','','段位已满。下一届新生归你招了。'));
    const ranges = el('details','acaLevels');
    ranges.append(el('summary','','段位表 · 仅实时真人对局计分'));
    levels.forEach(([min,name,quip],i) => {
      const row = el('div', i === rank ? 'acaCurrent' : '');
      const max = levels[i+1]?.[0];
      row.append(el('b','',name),el('span','acaNumber',i === 0 ? '< '+max : max ? min + '–' + (max-1) : min+'+'),el('small','',quip));
      if(i===rank)row.setAttribute('aria-current','true');
      ranges.append(row);
    });
    const list = progress(), count = list.filter(a => a.unlocked).length;
    const top = el('div','acaLine acaHeading');
    top.append(el('b','','成就称号 ' + count + ' / ' + list.length),el('span','',title() || '暂未佩戴'));
    root.replaceChildren(panel,ranges,top,el('div','acaNote','已解锁的称号可以佩戴，随作品集一起展示。'));
    const collected = list.find(a => a.id === 'legend').value;
    let themes = false;
    for (const a of list) {
      if (a.id === daily[0][0]) {
        themes = true;
        const heading = el('div','acaLine acaHeading');
        heading.append(el('b','','每日赛称号'),el('span','','已收集 ' + collected + ' / ' + daily.length));
        root.append(heading,el('div','acaNote','按当天题面计分，单局设计加分达到 2 分即可解锁。重试取最高分，重复绕圈按题面去重。'));
      }
      const row = el('div','acaBadge' + (a.unlocked ? ' unlocked' : ''));
      const detail = el('div','acaDetail');
      detail.append(el('b','',a.unlocked || themes ? a.name : '隐藏称号'),el('span','',a.hint));
      row.append(icon(a.id),detail);
      if (a.unlocked) {
        const worn = a.id === state.worn;
        const toggle = button(worn ? '摘下' : '佩戴','acaWear',()=>{
          wear(worn ? '' : a.id);
          profile(root);
          root.querySelector('[data-badge="' + a.id + '"]').focus({preventScroll:true});
        });
        toggle.dataset.badge = a.id;
        toggle.setAttribute('aria-label',(worn ? '摘下' : '佩戴') + a.name);
        toggle.setAttribute('aria-pressed',String(worn));
        row.append(toggle);
      } else {
        const value = a.id === 'venture' ? state.streak : a.value;
        row.append(el('span','acaNumber',value + '/' + a.goal));
      }
      root.append(row);
    }
  }
  function open() {
    io.panel('academy','学术生涯','返回','<div class="acaProfile"></div>');
    profile(document.querySelector('#panelBody .acaProfile'));
  }

  function committee(game) {
    const dialog = el('dialog','acaDialog');
    const bar = el('div','acaBar');
    const heading = el('h2','','答辩委员会');
    const body = el('div','acaBody');
    const done = button('×','acaClose',()=>dialog.close());
    done.setAttribute('aria-label','关闭答辩');
    dialog.setAttribute('aria-label','答辩委员会');
    bar.append(heading,done);
    dialog.append(bar,body);
    const report = review(game);
    function verdict() {
      heading.textContent = '答辩委员会';
      body.replaceChildren(el('div','acaStats',report.steps + ' 步　·　' + report.turns + ' 个转角　·　' + report.cells + ' 格占地'));
      report.comments.forEach(([name,field,comment],i)=>{
        const card = el('section','acaProf');
        const detail = el('div','acaSpeech');
        const who = el('div','acaByline');
        who.append(el('b','',name),el('span','',field));
        detail.append(who,el('p','',comment));
        card.append(portrait(i),detail);
        body.append(card);
      });
      const earned = recent.get(game);
      if (earned?.length) body.append(el('div','acaEarned','解锁称号 · ' + earned.join('、')));
      body.append(button('查看学籍与称号　›','acaMore',()=>{
        heading.textContent = '学术生涯';
        const book = el('div','acaProfile');
        profile(book);
        body.replaceChildren(book,button('‹　返回答辩','acaMore',verdict));
        dialog.scrollTop = 0;
        done.focus({preventScroll:true});
      }));
      dialog.scrollTop = 0;
    }
    verdict();
    dialog.onkeydown = e => e.stopPropagation();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }

  function result(game, container) {
    if (!container) return;
    container.querySelector('.acaEntry')?.remove();
    const initially = performance.now();
    const entry = button('', 'acaEntry', e => {
      if ((e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents) && performance.now()-initially<650) return;
      committee(game);
    });
    entry.setAttribute('aria-haspopup','dialog');
    const count = recent.get(game)?.length || 0;
    entry.append(icon('degree'),el('span','','答辩委员会'),el('span','acaTag',count ? '新称号 ×' + count : '查看 3 条评语'),el('span','','›'));
    const form = container.querySelector('#entry');
    if (form) form.before(entry); else container.append(entry);
  }

  const Academy = {tier, rating, init, open, record, result, title, bounty, progress, review, wear};
  init();
  if (typeof window !== 'undefined') window.Academy = Academy;
  if (typeof module !== 'undefined' && module.exports) module.exports = Academy;
})();
