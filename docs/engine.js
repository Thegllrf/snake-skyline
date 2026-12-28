(() => {
  const directions = {
    up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  };
  const brands = ['LV', 'Chanel', 'Gucci', 'Dior'];
  const moveNames = { u: 'up', r: 'right', d: 'down', l: 'left' };
  const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  const validRules = (rules, cols, rows) => rules === 1 || rules === 2 ||
    (rules === 3 && cols === 15 && rows === 17);
  const spawn = (cols, rows) => ({x: Math.floor((cols - 1) / 2), y: Math.floor(rows / 2)});
  const bonusLifetime = 10000, walkInterval = 900, respawnInterval = 17000;
  // Cut over at a Beijing day boundary. Keep old local drawings on their original scale.
  const segmentStart = '2026-12-29';
  function firstCredit(set, key) {
    if (!set) return true;
    if (set.has(key)) return false;
    set.add(key);
    return true;
  }

  // Food, bonuses and BCC use separate Mulberry32 streams.
  function randomStream(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let x = seed;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
    };
  }

  class SnakeGame {
    #seed;
    #random;
    #bonusRandom;
    #bccRandom;
    #bccNext;
    #cooldown;
    #walkTime;
    #brandIndex;

    constructor(cols, rows, seed = Math.floor(Math.random() * 0x100000000), rules = 2, segmented = false) {
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 9 || rows < 1) {
        throw new RangeError('The starting snake and first pickup need at least 9 columns and 1 row.');
      }
      if (!validSeed(seed)) throw new RangeError('Expected a uint32 seed.');
      if (!validRules(rules, cols, rows)) throw new RangeError('Unknown game rules.');
      this.#seed = seed;
      this.cols = cols;
      this.rows = rows;
      this.rules = rules;
      this.segmented = rules === 3 && segmented === true;
      this.reset();
    }

    get seed() {
      return this.#seed;
    }

    // Live rooms use the same cell on both boards. The server arbitrates
    // who entered it first. A round lasts 150 ticks, with 56 active ticks.
    static raceTarget(seed, tick) {
      if (tick<8) return null;
      const wave=Math.floor((tick-8)/150), age=(tick-8)%150;
      if (age>=56) return null;
      const random=randomStream(seed ^ Math.imul(wave+1,0x7248f9db));
      const y=[4,5,6,10,11,12][Math.floor(random()*6)];
      const phase=Math.floor(random()*9)+2+(random()<.5?12:0)+Math.floor(age/5);
      const u=phase%24;
      return {x:1+Math.min(u,24-u),y,wave,remaining:(56-age)*180,facing:u<12?1:-1};
    }

    // The server selects a Beijing calendar date. Every screen gets a 15×17 board.
    static brief(day, practice = false) {
      const index=Math.floor(Date.parse(day+'T00:00Z')/86400000);
      const [title,rule,metric,story,color]=[
        ['康奈尔跟踪学妹','每重访 4 格 +1 分','reuse','学妹走的是环线。第三圈，保安认出了你。','#982e46'],
        ['香蜜湖玩充气娃娃','每走 3 格外墙 +1 分','edge','湖风八级。沿岸追你的充气室友。','#00685e'],
        ['CCdesign被开除','每拐 3 次弯 +1 分','turns','离职手续要跑七个部门，工位已经没了。','#3e41a8'],
        ['广州大学专升本','纵向跨度每 3 层 +1 分','height','学历往上升，电梯今天停运。','#82502a'],
        ['清华大学外卖员','最长直线每 2 格 +1 分','line','您已到达目的地。请再骑 3 公里。','#63359a'],
        ['ICU偷医药费','每刷到 1 次医药费，额外 +3 分','bonus','轻点走。结算窗口还没下班。','#116381'],
        ['创业经费刷给女主播','每吃 2 件普通道具 +1 分','gifts','投资人问火箭在哪。你打开了直播间。','#984075']
      ][(index+3)%7];
      const segmented=(practice||day>=segmentStart)&&['reuse','edge','turns'].includes(metric);
      const detail=metric==='turns'?'同格同向的弯':'同一格';
      return {day,title,rule:segmented?rule+'。'+detail+'只算一次，吃普通道具后可再算。':rule,
        metric,story,color,segmented,seed:Math.imul(index+1,2654435761)>>>0};
    }

    designBonus(metric) {
      if(metric==='gifts')return Math.floor((this.score-5*this.bonusCount)/2);
      if(metric==='bonus')return 3*this.bonusCount;
      const s=this.#advanceDesign();
      return Math.floor(s[metric]/{turns:3,height:3,reuse:4,line:2,edge:3}[metric]);
    }

    #advanceDesign() {
      // Cache visited cells as the HUD advances. A server replay may ask once
      // at the end instead. Failed steps are never part of the design.
      if(!this.design){
        const {x,y}=spawn(this.cols,this.rows);
        this.design={x,y,n:0,low:y,high:y,last:'',streak:0,seen:new Set([y*this.cols+x]),turns:0,line:0,reuse:0,edge:0};
        if(this.segmented)this.design.segment={revisits:new Set(),walls:new Set(),bends:new Set()};
      }
      const s=this.design;
      const count=this.moves.length-Number(this.state==='over');
      while(s.n<count){
        const dir=this.moves[s.n++],[dx,dy]=directions[moveNames[dir]];
        // A bend belongs to the square we turn ON, before stepping into the next one.
        if(s.last&&s.last!==dir&&firstCredit(s.segment?.bends,(s.y*this.cols+s.x)+s.last+dir))s.turns++;
        s.x+=dx; s.y+=dy;
        const id=s.y*this.cols+s.x;
        if(s.seen.has(id)&&firstCredit(s.segment?.revisits,id))s.reuse++;
        s.seen.add(id);
        s.low=Math.min(s.low,s.y); s.high=Math.max(s.high,s.y);
        s.streak=dir===s.last?s.streak+1:1;s.last=dir;s.line=Math.max(s.line,s.streak);
        if((!s.y||!s.x||s.y===this.rows-1||s.x===this.cols-1)&&firstCredit(s.segment?.walls,id))s.edge++;
      }
      s.height=s.high-s.low;
      return s;
    }

    static verify(replay) {
      return SnakeGame.verifiedGame(replay) !== null;
    }

    static verifiedGame(replay) {
      if (!replay || typeof replay !== 'object' || Array.isArray(replay)) return null;
      const { cols, rows, seed, moves, score, rules = 1 } = replay;
      if (!((cols === 24 && rows === 14) || (cols === 15 && rows === 17)) ||
          !validRules(rules, cols, rows) || !validSeed(seed) || !Number.isInteger(score) ||
          typeof moves !== 'string' || !moves.length || moves.length > 30000 ||
          /[^urdl]/.test(moves)) return null;
      // A clipped tail can grow again, so board area alone no longer bounds the score.
      const maxPickups = rules === 3 ? moves.length : cols * rows - 5;
      if (score < 0 || score > maxPickups * (rules === 1 ? 1 : 5)) return null;

      const game = new SnakeGame(cols, rows, seed, rules, replay.segmented);
      game.start();
      for (const ch of moves) {
        const dir = moveNames[ch];
        if (game.state !== 'playing' || (game.dir !== dir && !game.turn(dir))) return null;
        game.step();
        if (game.score > score) return null;
      }
      if (replay.bonusCount !== undefined && replay.bonusCount !== game.bonusCount) return null;
      return (game.state === 'over' || game.state === 'won') && game.score === score ? game : null;
    }

    reset() {
      this.#random = randomStream(this.#seed);
      this.#bonusRandom = randomStream(this.#seed ^ 0xb7e15162);
      this.#bccRandom = this.rules === 3 ? randomStream(this.#seed ^ 0xbcc57e31) : null;
      this.#bccNext = 0;
      this.bcc = null;
      this.bccHits = this.bccLost = 0;
      this.#cooldown = 0;
      this.#walkTime = 0;
      this.#brandIndex = 0;
      this.bonus = null;
      this.bonusCount = 0;
      this.design = null;
      this.brands = new Set();
      this.collision = null;
      this.moves = '';
      const {x, y} = spawn(this.cols, this.rows);
      this.snake = Array.from({ length: 5 }, (_, i) => ({ x: x - i, y }));
      this.food = { x: x + 4, y, kind: brands[0] };
      this.score = 0;
      this.dir = 'right';
      this.queue = [];
      this.state = 'ready';
    }

    trace() {
      let {x, y} = spawn(this.cols, this.rows);
      const points = [{x, y}];
      // The failed step belongs in the replay, but the head never reached it.
      const count = this.moves.length - (this.state === 'over' ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const [dx, dy] = directions[moveNames[this.moves[i]]];
        x += dx;
        y += dy;
        points.push({x, y});
      }
      return points;
    }

    drawing() {
      const points = this.trace();
      const steps = points.length - 1;
      const unique = new Map();
      for (let i = 1; i <= steps; i++) {
        const a = points[i - 1], b = points[i];
        const edge = a.x < b.x || (a.x === b.x && a.y < b.y)
          ? [a.x, a.y, b.x, b.y] : [b.x, b.y, a.x, a.y];
        unique.set(edge.join(','), edge);
      }
      // Expose geometry in coordinate order, never insertion or traversal order.
      const edges = [...unique.values()].sort((a, b) =>
        a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
      return { first: points[0], last: points[steps], steps, edges };
    }

    get graduated() {
      return this.score >= 10;
    }

    start() {
      if (this.state === 'ready') this.state = 'playing';
    }

    pause() {
      if (this.state === 'playing') this.state = 'paused';
    }

    resume() {
      if (this.state === 'paused') this.state = 'playing';
    }

    turn(dir) {
      if (this.state !== 'playing' || this.queue.length >= 2 || !Object.hasOwn(directions, dir)) {
        return false;
      }
      // Only perpendicular turns are legal, relative to the last queued turn.
      const previous = this.queue[this.queue.length - 1] || this.dir;
      if (Math.abs(directions[previous][0]) === Math.abs(directions[dir][0])) return false;
      this.queue.push(dir);
      return true;
    }

    step() {
      if (this.state !== 'playing') return null;
      this.dir = this.queue.shift() || this.dir;
      this.moves += this.dir[0];
      const [dx, dy] = directions[this.dir];
      const x = this.snake[0].x + dx;
      const y = this.snake[0].y + dy;
      const eating = x === this.food.x && y === this.food.y;
      const caught = !eating && this.bonus?.x === x && this.bonus.y === y;
      // A non-growing move vacates the tail on the same tick.
      const occupied = this.snake.length - (eating || caught ? 0 : 1);
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows ||
          this.snake.some((p, i) => i < occupied && p.x === x && p.y === y)) {
        this.collision = x < 0 || y < 0 || x >= this.cols || y >= this.rows ? 'wall' : 'self';
        this.state = 'over';
        return 'over';
      }

      // Advance game time on successful steps only. Pickup precedes NPC motion.
      const elapsed = Math.max(96, 190 - 4 * this.score);
      this.snake.unshift({ x, y });
      if (caught) {
        this.score += 5;
        this.bonusCount++;
        this.#removeBonus();
      } else if (eating) {
        if (this.food.kind !== 'diploma') {this.brands.add(this.food.kind);this.#brandIndex++;}
        this.score++;
        if (this.segmented) {
          // Flush through the pickup itself even when replaying without a HUD.
          // Totals, partial points and visited squares survive the reset.
          const segment = this.#advanceDesign().segment;
          segment.revisits.clear();
          segment.walls.clear();
          segment.bends.clear();
        }
      } else {
        this.snake.pop();
      }

      if (this.snake.length === this.cols * this.rows) {
        this.food = null;
        this.bonus = null;
        this.bcc = null;
        this.state = 'won';
        return 'won';
      }
      if (caught) {
        this.food.kind = this.#foodKind();
      } else {
        if (eating) this.food = this.nextFood();
        if (this.rules >= 2) this.#advanceBonus(elapsed);
      }
      if (this.rules === 3) this.#advanceBcc();
      if (caught) return 'bonus';
      if (!eating) return 'move';
      return this.score % 10 === 0 ? 'graduate' : 'eat';
    }

    #foodKind() {
      return this.score % 10 === 9 ? 'diploma' : brands[this.#brandIndex % brands.length];
    }

    #removeBonus() {
      this.bonus = null;
      this.#cooldown = respawnInterval;
    }

    #dismissBcc() {
      this.bcc = null;
      this.#bccNext = this.moves.length + 45;
    }

    #advanceBcc() {
      const head = this.snake[0], b = this.bcc;
      if (!b) {
        if (this.snake.length < 8 || this.moves.length < this.#bccNext) return;
        this.#bccNext = this.moves.length + 12;
        if (this.#bccRandom() >= 0.5) return;
        // Even a straight sprint cannot reach the marker during its five warning steps.
        const occupied = new Set(this.snake.map(p => p.y * this.cols + p.x));
        occupied.add(this.food.y * this.cols + this.food.x);
        if (this.bonus) occupied.add(this.bonus.y * this.cols + this.bonus.x);
        const cells = [];
        for (let i = 0; i < this.cols * this.rows; i++) {
          if (occupied.has(i)) continue;
          const x = i % this.cols, y = Math.floor(i / this.cols);
          const distance = Math.abs(x - head.x) + Math.abs(y - head.y);
          if (distance >= 7 && distance <= 10) cells.push(i);
        }
        if (!cells.length) return;
        const cell = cells[Math.floor(this.#bccRandom() * cells.length)];
        this.bcc = {x: cell % this.cols, y: Math.floor(cell / this.cols), warning: 5, remaining: 30};
        return;
      }
      if (b.warning) {
        b.warning--;
        return;
      }

      // A head entering BCC's current cell is caught before BCC can move away.
      b.remaining--;
      if (b.remaining % 2 === 0 && (b.x !== head.x || b.y !== head.y)) {
        let best = Infinity, next;
        for (const [dx, dy] of Object.values(directions)) {
          const x = b.x + dx, y = b.y + dy;
          if (x < 0 || y < 0 || x >= this.cols || y >= this.rows ||
              (x === this.food.x && y === this.food.y) ||
              (x === this.bonus?.x && y === this.bonus.y)) continue;
          const distance = (x - head.x) ** 2 + (y - head.y) ** 2;
          if (distance < best) {
            best = distance;
            next = {x, y};
          }
        }
        if (next) Object.assign(b, next);
      }
      if (this.snake.some(p => p.x === b.x && p.y === b.y)) {
        const lost = Math.min(3, this.snake.length - 5);
        this.snake.length -= lost;
        this.bccHits++;
        this.bccLost += lost;
        this.#dismissBcc();
      } else if (!b.remaining) this.#dismissBcc();
    }

    #advanceBonus(elapsed) {
      if (!this.bonus) {
        if (this.moves.length < 8) return;
        this.#cooldown -= elapsed;
        if (this.#cooldown > 0 || this.snake.length + 1 >= this.cols * this.rows) return;
        const head = this.snake[0];
        const occupied = new Set(this.snake.map(p => p.y * this.cols + p.x));
        occupied.add(this.food.y * this.cols + this.food.x);
        if (this.bcc) occupied.add(this.bcc.y * this.cols + this.bcc.x);
        if (occupied.size === this.cols * this.rows) return;
        const free = [], nearby = [];
        for (let i = 0; i < this.cols * this.rows; i++) {
          if (occupied.has(i)) continue;
          const x = i % this.cols, y = Math.floor(i / this.cols);
          const distance = Math.abs(x - head.x) + Math.abs(y - head.y);
          free.push(i);
          if (distance >= 4 && distance <= 8 && y !== head.y) nearby.push(i);
        }
        const options = nearby.length ? nearby : free;
        const cell = options[Math.floor(this.#bonusRandom() * options.length)];
        this.bonus = {
          x: cell % this.cols, y: Math.floor(cell / this.cols),
          remaining: bonusLifetime, facing: this.#bonusRandom() < 0.5 ? -1 : 1,
        };
        this.#walkTime = 0;
        return;
      }

      const b = this.bonus;
      b.remaining -= elapsed;
      if (b.remaining <= 0) return this.#removeBonus();
      this.#walkTime += elapsed;
      if (this.#walkTime < walkInterval) return;
      this.#walkTime -= walkInterval;
      const vertical = this.#bonusRandom() < 0.5 ? 1 : -1;
      for (const [dx, dy] of [[b.facing, 0], [0, vertical], [0, -vertical], [-b.facing, 0]]) {
        const x = b.x + dx, y = b.y + dy;
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows ||
            (x === this.food.x && y === this.food.y) ||
            (x === this.bcc?.x && y === this.bcc.y) ||
            this.snake.some(p => p.x === x && p.y === y)) continue;
        b.x = x;
        b.y = y;
        if (dx) b.facing = dx;
        break;
      }
    }

    nextFood() {
      // Pick uniformly from free cells even when the board is nearly full.
      const taken = new Set(this.snake.map(p => p.y * this.cols + p.x));
      if (this.bonus && taken.size + 1 >= this.cols * this.rows) this.#removeBonus();
      if (this.bonus) taken.add(this.bonus.y * this.cols + this.bonus.x);
      if (this.bcc && taken.size + 1 >= this.cols * this.rows) this.#dismissBcc();
      if (this.bcc) taken.add(this.bcc.y * this.cols + this.bcc.x);
      const free = [];
      for (let i = 0; i < this.cols * this.rows; i++) {
        if (!taken.has(i)) free.push(i);
      }
      const cell = free[Math.floor(this.#random() * free.length)];
      return { x: cell % this.cols, y: Math.floor(cell / this.cols), kind: this.#foodKind() };
    }
  }

  if (typeof window !== 'undefined') window.SnakeGame = SnakeGame;
  if (typeof module !== 'undefined' && module.exports) module.exports = SnakeGame;
})();
