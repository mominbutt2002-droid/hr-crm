CREATE TABLE `employee_position` (
	`employee_id` text PRIMARY KEY NOT NULL,
	`workday_id` text NOT NULL,
	`kind` text NOT NULL,
	`x` real,
	`y` real,
	`zone_id` text,
	`lat` real,
	`lng` real,
	`accuracy_m` real,
	`source` text NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employee`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workday_id`) REFERENCES `workday`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`zone_id`) REFERENCES `office_zone`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `location_point` ADD `source` text DEFAULT 'PHONE' NOT NULL;