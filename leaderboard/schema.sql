CREATE TABLE `scores` (
	`player` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`score` integer NOT NULL,
	`run` text NOT NULL,
	`achieved` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scores_run_unique` ON `scores` (`run`);--> statement-breakpoint
CREATE INDEX `best` ON `scores` (`score`,`achieved`,`player`);