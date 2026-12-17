CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`event_type` text NOT NULL,
	`outcome` text NOT NULL,
	`ip_masked` text,
	`user_agent` text,
	`metadata` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_logs_user_created_idx` ON `audit_logs` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_event_created_idx` ON `audit_logs` (`event_type`,`created_at`);--> statement-breakpoint
ALTER TABLE `user` ADD `deletion_requested_at` integer;--> statement-breakpoint
ALTER TABLE `user` ADD `scheduled_purge_at` integer;