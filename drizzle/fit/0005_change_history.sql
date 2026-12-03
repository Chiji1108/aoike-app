CREATE TABLE `fit_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`procedure_id` text,
	`target` text NOT NULL,
	`target_id` text NOT NULL,
	`field` text NOT NULL,
	`before` text,
	`after` text,
	`user_id` text NOT NULL,
	`user_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `fit_cases`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`procedure_id`) REFERENCES `fit_procedures`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `fit_changes_case_idx` ON `fit_changes` (`case_id`,`created_at`);