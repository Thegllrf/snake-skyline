// The room handler supplies server-verified scores and the two identity digests.
// One append records both players' new ratings and preserves this round's result.
const K = 32;
const latest = `COALESCE((SELECT rating FROM (
  SELECT id, arating AS rating FROM elo_matches WHERE akey=?
  UNION ALL
  SELECT id, brating AS rating FROM elo_matches WHERE bkey=?
  ORDER BY id DESC LIMIT 1
)), 1000)`;
const current = `SELECT ${latest} AS arating, ${latest} AS brating`;

// Integer Elo: round(K / (1 + 10 ** (-gap / 400))) increases by one at
// each of these rating gaps. Precompute the 32 cutoffs so a single SQLite
// write can calculate both new ratings without an optional SQL math extension.
const cutoffs = Array.from({length: K}, (_, i) => {
  const p = (i + 0.5) / K;
  return '(' + Math.ceil(400 * Math.log10(p / (1 - p))) + ')';
}).join(',');

// SQLite serializes writers. No score read by JS can go stale between this
// statement's lookup and insert, including when two rooms share a player.
const settle = `INSERT INTO elo_matches(match_id,akey,bkey,arating,brating,delta)
  WITH prior AS (${current} WHERE NOT EXISTS (
    SELECT 1 FROM elo_matches WHERE match_id=?
  )), cutoffs(gap) AS (VALUES ${cutoffs}),
  change AS (
    SELECT arating, brating, ? - count(gap) AS delta
    FROM prior LEFT JOIN cutoffs ON gap <= arating - brating
    GROUP BY arating, brating
  )
  SELECT ?, ?, ?, arating + delta, brating - delta, delta FROM change
  WHERE 1 ON CONFLICT(match_id) DO NOTHING`;

export async function standings(db, row) {
  const {akey, bkey = null} = row;
  const players = [akey, akey, bkey, bkey];
  let result;
  const aForfeit=row.adone>1, bForfeit=row.bdone>1;
  if (row.mode === 'live' && akey && bkey && akey !== bkey && row.adone && row.bdone && !(aForfeit&&bForfeit)) {
    // An archive is named CODE:ROUND. Expiry stays fixed across rematches
    // and distinguishes a future room that happens to reuse the same code.
    const [code, archive] = row.code.split(':');
    const id = [code, archive || row.round || 1, row.expires ?? 0].join(':');
    const points = aForfeit ? 0 : bForfeit ? K : row.ascore === row.bscore ? K / 2 : row.ascore > row.bscore ? K : 0;
    const [, saved] = await db.batch([
      db.prepare(settle).bind(...players, id, points, id, akey, bkey),
      db.prepare('SELECT arating,brating,delta FROM elo_matches WHERE match_id=?').bind(id),
    ]);
    result = saved.results[0];
  } else {
    result = await db.prepare(current).bind(...players).first();
  }
  const {arating, brating, delta = null} = result;
  return {
    a: {rating: arating, delta},
    b: bkey ? {rating: brating, delta: delta ? -delta : delta} : null,
  };
}
