ALTER TABLE `scores` ADD `work_id` text;--> statement-breakpoint
ALTER TABLE `scores` ADD `drawing` text;--> statement-breakpoint
CREATE UNIQUE INDEX `scores_work_id_unique` ON `scores` (`work_id`);