ALTER TABLE `conversations` ADD `disappearingMessageSeconds` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `expiresAt` timestamp;