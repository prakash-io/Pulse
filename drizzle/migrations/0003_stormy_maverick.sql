ALTER TABLE `user` ADD `onboarding_step` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `daily_habit_goal` integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `habit_interests` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `reminder_time` text;--> statement-breakpoint
ALTER TABLE `user` ADD `notifications_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `profile_visibility` text DEFAULT 'friends' NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `activity_visibility` text DEFAULT 'friends' NOT NULL;--> statement-breakpoint
UPDATE `user` SET `onboarded` = 1, `onboarding_step` = 5 WHERE `email_verified` = 1;