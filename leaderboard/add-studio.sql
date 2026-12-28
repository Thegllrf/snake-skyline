ALTER TABLE scores ADD badge TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE scores ADD ghost TEXT;
--> statement-breakpoint
CREATE TABLE daily (
  day TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL,
  points INTEGER NOT NULL, score INTEGER NOT NULL, achieved INTEGER NOT NULL,
  drawing TEXT NOT NULL, PRIMARY KEY (day,player)
);
--> statement-breakpoint
CREATE INDEX daily_best ON daily(day,points,achieved);
--> statement-breakpoint
CREATE TABLE clubs (
  code TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL,
  revision INTEGER NOT NULL, state TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX clubs_expiry ON clubs(expires);
