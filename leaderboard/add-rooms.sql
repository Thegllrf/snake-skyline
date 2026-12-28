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
