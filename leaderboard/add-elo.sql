CREATE TABLE `elo_matches` (
  `id` integer PRIMARY KEY NOT NULL,
  `match_id` text NOT NULL,
  `akey` text NOT NULL,
  `bkey` text NOT NULL,
  `arating` integer NOT NULL,
  `brating` integer NOT NULL,
  `delta` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `elo_matches_match_id_unique` ON `elo_matches` (`match_id`);
--> statement-breakpoint
CREATE INDEX `elo_a` ON `elo_matches` (`akey`,`id`);
--> statement-breakpoint
CREATE INDEX `elo_b` ON `elo_matches` (`bkey`,`id`);
