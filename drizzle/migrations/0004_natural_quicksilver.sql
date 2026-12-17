CREATE TABLE `cookie_consents` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`subject_id` text NOT NULL,
	`policy_version` text NOT NULL,
	`necessary` integer DEFAULT true NOT NULL,
	`functional` integer DEFAULT false NOT NULL,
	`analytics` integer DEFAULT false NOT NULL,
	`marketing` integer DEFAULT false NOT NULL,
	`source` text DEFAULT 'banner' NOT NULL,
	`consented_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cookie_consents_subject_uq` ON `cookie_consents` (`subject_id`);--> statement-breakpoint
CREATE INDEX `cookie_consents_user_idx` ON `cookie_consents` (`user_id`);