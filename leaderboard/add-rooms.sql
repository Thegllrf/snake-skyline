CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`seed` integer NOT NULL,
	`expires` integer NOT NULL,
	`start` integer,
	`akey` text NOT NULL,
	`bkey` text,
	`aname` text NOT NULL,
	`bname` text,
	`amoves` text DEFAULT '' NOT NULL,
	`bmoves` text DEFAULT '' NOT NULL,
	`ascore` integer DEFAULT 0 NOT NULL,
	`bscore` integer DEFAULT 0 NOT NULL,
	`adone` integer DEFAULT 0 NOT NULL,
	`bdone` integer DEFAULT 0 NOT NULL,
	`atime` integer DEFAULT 0 NOT NULL,
	`btime` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `room_expiry` ON `rooms` (`expires`);
ALTER TABLE `rooms` ADD `claims` text DEFAULT '{}' NOT NULL;
ALTER TABLE `rooms` ADD `round` integer DEFAULT 1 NOT NULL;
ALTER TABLE `rooms` ADD `aready` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `bready` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `lobby` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `listed` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `seen` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `title` text DEFAULT '' NOT NULL;
ALTER TABLE `rooms` ADD `pass` text DEFAULT '' NOT NULL;
ALTER TABLE `rooms` ADD `misses` integer DEFAULT 0 NOT NULL;
ALTER TABLE `rooms` ADD `locktime` integer DEFAULT 0 NOT NULL;
CREATE INDEX `lobby_seen` ON `rooms` (`listed`,`seen`);
