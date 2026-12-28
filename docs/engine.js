(() => {
  const directions = {
    up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  };
  const brands = ['LV', 'Chanel', 'Gucci', 'Dior'];
  const moveNames = { u: 'up', r: 'right', d: 'down', l: 'left' };
  const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  const spawn = (cols, rows) => ({x: Math.floor((cols - 1) / 2), y: Math.floor(rows / 2)});
  const bonusLifetime = 10000, walkInterval = 900, respawnInterval = 17000;

  // Separate Mulberry32 streams keep bonus activity independent of the food RNG.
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
    #cooldown;
    #walkTime;
    #brandIndex;

    constructor(cols, rows, seed = Math.floor(Math.random() * 0x100000000), rules = 2) {
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 9 || rows < 1) {
        throw new RangeError('The starting snake and first pickup need at least 9 columns and 1 row.');
      }
      if (!validSeed(seed)) throw new RangeError('Expected a uint32 seed.');
      if (rules !== 1 && rules !== 2) throw new RangeError('Unknown game rules.');
      this.#seed = seed;
      this.cols = cols;
      this.rows = rows;
      this.rules = rules;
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

    static verify(replay) {
      return SnakeGame.verifiedGame(replay) !== null;
    }

    static verifiedGame(replay) {
      if (!replay || typeof replay !== 'object' || Array.isArray(replay)) return null;
      const { cols, rows, seed, moves, score, rules = 1 } = replay;
      if (!((cols === 24 && rows === 14) || (cols === 15 && rows === 17)) ||
          (rules !== 1 && rules !== 2) || !validSeed(seed) || !Number.isInteger(score) ||
          score < 0 || score > (cols * rows - 5) * (rules === 2 ? 5 : 1) ||
          typeof moves !== 'string' || !moves.length || moves.length > 30000 ||
          /[^urdl]/.test(moves)) return null;

      const game = new SnakeGame(cols, rows, seed, rules);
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
      this.#cooldown = 0;
      this.#walkTime = 0;
      this.#brandIndex = 0;
      this.bonus = null;
      this.bonusCount = 0;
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
        if (this.food.kind !== 'diploma') this.#brandIndex++;
        this.score++;
      } else {
        this.snake.pop();
      }

      if (this.snake.length === this.cols * this.rows) {
        this.food = null;
        this.bonus = null;
        this.state = 'won';
        return 'won';
      }
      if (caught) {
        this.food.kind = this.#foodKind();
        return 'bonus';
      }
      if (eating) this.food = this.nextFood();
      if (this.rules === 2) this.#advanceBonus(elapsed);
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

    #advanceBonus(elapsed) {
      if (!this.bonus) {
        if (this.moves.length < 8) return;
        this.#cooldown -= elapsed;
        if (this.#cooldown > 0 || this.snake.length + 1 >= this.cols * this.rows) return;
        const head = this.snake[0];
        const occupied = new Set(this.snake.map(p => p.y * this.cols + p.x));
        occupied.add(this.food.y * this.cols + this.food.x);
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
