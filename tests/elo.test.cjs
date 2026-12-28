const {test} = require('node:test');
const assert = require('node:assert/strict');
const {DatabaseSync} = require('node:sqlite');
const {readFileSync} = require('node:fs');
const {setImmediate: yieldTurn} = require('node:timers/promises');

const A = 'a'.repeat(64), B = 'b'.repeat(64), C = 'c'.repeat(64);
const room = {mode:'live', code:'ABCDEFGH', expires:1700000000000,
  akey:A, bkey:B, adone:1, bdone:1, ascore:12, bscore:5};
const player = (rating = 1000, delta = null) => ({rating, delta});

async function setup(t) {
  const {standings} = await import('../leaderboard/elo.mjs');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(require.resolve('../leaderboard/add-elo.sql'), 'utf8'));
  const cache = new Map();
  const calls = {batches:0, reads:0};
  const binding = {
    prepare(sql) {
      if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
      const statement = cache.get(sql);
      return {bind(...args) {
        return {
          first() { calls.reads++; return statement.get(...args); },
          all() { return {results:statement.all(...args)}; },
        };
      }};
    },
    async batch(statements) {
      calls.batches++;
      // Let racing requests prepare their entire batch before the first write.
      await yieldTurn();
      db.exec('BEGIN IMMEDIATE');
      try {
        const replies = statements.map(s => s.all());
        db.exec('COMMIT');
        return replies;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const play = (overrides = {}) => standings(binding, {...room, ...overrides});
  const history = () => db.prepare('SELECT * FROM elo_matches ORDER BY id').all();
  return {play, history, calls, db};
}

test('empty seats, unfinished games, async, AI and self-play do not change Elo', async t => {
  const {play, history, calls} = await setup(t);
  assert.deepEqual(await play({bkey:null, bdone:0}), {a:player(), b:null});
  for (const input of [{adone:0}, {bdone:0}, {mode:'async'}, {mode:'ai'}, {bkey:A}]) {
    assert.deepEqual(await play(input), {a:player(), b:player()});
  }
  assert.deepEqual(calls, {batches:0, reads:6});
  assert.equal(history().length, 0);
  await play();
  assert.deepEqual(await play({mode:'async', ascore:0}), {a:player(1016), b:player(984)});
  assert.deepEqual(await play({akey:B, bkey:null}), {a:player(984), b:null});
  assert.equal(history().length, 1);
});

test('racing confirmations and archived aliases settle exactly once without leaking credentials', async t => {
  const {play, history, calls} = await setup(t);
  const first = {a:player(1016,16), b:player(984,-16)};
  const confirmations = await Promise.all(Array.from({length:20}, (_, i) => play({
    code:i % 2 ? 'ABCDEFGH:1' : room.code, key:'secret', aname:'private', bmoves:'rrr',
  })));
  for (const result of confirmations) assert.deepEqual(result, first);
  assert.deepEqual(calls, {batches:20, reads:0});
  assert.equal(history().length, 1);
  assert.doesNotMatch(JSON.stringify(history()), /secret|private|rrr/);
  assert.deepEqual(await play({round:2, ascore:5}), {a:player(1015,-1), b:player(985,1)});
  assert.deepEqual(await play({code:'ABCDEFGH:1', round:1}), first);
  assert.deepEqual(await play({code:'ABCDEFGH:2', round:2}), {a:player(1015,-1), b:player(985,1)});
  assert.deepEqual(await play({round:3, adone:0}), {a:player(1015), b:player(985)});
  assert.equal(history().length, 2);
  // A future room can reuse an expired code.
  await play({expires:room.expires + 10000});
  assert.equal(history().length, 3);
});

test('concurrent rooms with a shared player use the latest result in either seat', async t => {
  const {play, history} = await setup(t);
  const jobs = Array.from({length:40}, (_, i) => ({
    code:'MATCH' + String(i).padStart(3, '0'),
    akey:i % 2 ? B : A, bkey:i % 2 ? A : C,
    ascore:i % 3 ? 2 : 0, bscore:i % 2,
  }));
  await Promise.all(jobs.flatMap(job => [play(job), play(job)]));
  const rows = history();
  assert.equal(rows.length, jobs.length);
  const ratings = new Map([[A,1000], [B,1000], [C,1000]]);
  for (const row of rows) {
    const match = jobs.find(j => j.code === row.match_id.split(':')[0]);
    const a = ratings.get(row.akey), b = ratings.get(row.bkey);
    const score = (1 + Math.sign(match.ascore - match.bscore)) / 2;
    const delta = Math.round(32 * (score - 1 / (1 + 10 ** ((b - a) / 400))));
    assert.equal(row.arating, a + delta);
    assert.equal(row.brating, b - delta);
    ratings.set(row.akey, row.arating);
    ratings.set(row.bkey, row.brating);
  }
  assert.equal([...ratings.values()].reduce((sum, n) => sum + n), 3000);
  assert.deepEqual(await play({adone:0, akey:C, bkey:A}),
    {a:player(ratings.get(C)), b:player(ratings.get(A))});
});

test('SQL cutoffs match the conventional rounded Elo formula across every integer boundary', async t => {
  const {play, db} = await setup(t);
  const seed = db.prepare('INSERT INTO elo_matches(match_id,akey,bkey,arating,brating,delta) VALUES(?,?,?,?,?,0)');
  for (let gap = -800; gap <= 800; gap++) {
    const a = 1000 + gap, b = 1000;
    seed.run('fixture:' + gap, A, B, a, b);
    const score = ((gap + 801) % 3) / 2;
    const d = Math.round(32 * (score - 1 / (1 + 10 ** (-gap / 400)))) || 0;
    const result = await play({round:gap + 801, ascore:2 * score, bscore:1});
    assert.deepEqual(result, {a:player(a+d,d), b:player(b-d,-d || 0)}, 'rating gap ' + gap);
  }
});
