ALTER TABLE `users` ADD `readReceipts` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `lastSeenVisibility` enum('everyone','contacts','nobody') DEFAULT 'contacts' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `profilePhotoVisibility` enum('everyone','contacts','nobody') DEFAULT 'everyone' NOT NULL;