CREATE TABLE `office_plan` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`image_file` text,
	`image_width` integer,
	`image_height` integer,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `office_zone` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`label` text,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`w` real NOT NULL,
	`h` real NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
DROP INDEX "event_employee_at_idx";--> statement-breakpoint
DROP INDEX "audit_at_idx";--> statement-breakpoint
DROP INDEX "desk_code_unique";--> statement-breakpoint
DROP INDEX "employee_user_id_unique";--> statement-breakpoint
DROP INDEX "employee_desk_id_unique";--> statement-breakpoint
DROP INDEX "holiday_date_unique";--> statement-breakpoint
DROP INDEX "location_employee_at_idx";--> statement-breakpoint
DROP INDEX "request_number_unique";--> statement-breakpoint
DROP INDEX "request_assignee_idx";--> statement-breakpoint
DROP INDEX "session_token_unique";--> statement-breakpoint
DROP INDEX "user_email_unique";--> statement-breakpoint
DROP INDEX "user_username_unique";--> statement-breakpoint
DROP INDEX "workday_employee_date_uq";--> statement-breakpoint
ALTER TABLE `desk` ALTER COLUMN "zone" TO "zone" text NOT NULL DEFAULT '';--> statement-breakpoint
CREATE INDEX `event_employee_at_idx` ON `attendance_event` (`employee_id`,`at`);--> statement-breakpoint
CREATE INDEX `audit_at_idx` ON `audit_log` (`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `desk_code_unique` ON `desk` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `employee_user_id_unique` ON `employee` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `employee_desk_id_unique` ON `employee` (`desk_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `holiday_date_unique` ON `holiday` (`date`);--> statement-breakpoint
CREATE INDEX `location_employee_at_idx` ON `location_point` (`employee_id`,`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `request_number_unique` ON `request` (`number`);--> statement-breakpoint
CREATE INDEX `request_assignee_idx` ON `request` (`assignee_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_username_unique` ON `user` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `workday_employee_date_uq` ON `workday` (`employee_id`,`date`);--> statement-breakpoint
ALTER TABLE `desk` ALTER COLUMN "x" TO "x" real NOT NULL DEFAULT 0.5;--> statement-breakpoint
ALTER TABLE `desk` ALTER COLUMN "y" TO "y" real NOT NULL DEFAULT 0.5;--> statement-breakpoint
ALTER TABLE `desk` ADD `pc_number` text;