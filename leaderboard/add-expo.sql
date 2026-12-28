CREATE TABLE IF NOT EXISTS expo_votes (
  week INTEGER NOT NULL,
  voter TEXT NOT NULL,
  work TEXT NOT NULL,
  rival TEXT,
  created INTEGER NOT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (week, voter, work)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS expo_tally ON expo_votes (week, work);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS expo_rate ON expo_votes (source, created);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expo_pairs (
  voter TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL,
  left_id TEXT NOT NULL,
  right_id TEXT NOT NULL,
  expires INTEGER NOT NULL,
  source TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS expo_open ON expo_pairs (source, expires);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS expo_expiry ON expo_pairs (expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expo_awards (
  week INTEGER NOT NULL,
  prize INTEGER NOT NULL,
  work TEXT,
  player TEXT,
  value INTEGER,
  PRIMARY KEY (week, prize)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS expo_winners ON expo_awards (player, week);
