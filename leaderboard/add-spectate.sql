ALTER TABLE `rooms` ADD `watchable` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `rooms` ADD `aview` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `rooms` ADD `bview` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `rooms` ADD `cheers` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
CREATE INDEX `rooms_on_air` ON `rooms` (`watchable`, `start`);
--> statement-breakpoint
ALTER TABLE `rooms` ADD `atitle` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `rooms` ADD `btitle` text DEFAULT '' NOT NULL;
