CREATE TABLE `device_keys` (
	`deviceId` varchar(64) NOT NULL,
	`userId` int NOT NULL,
	`identityPublicKey` varchar(128) NOT NULL,
	`protocolVersion` varchar(32) NOT NULL DEFAULT 'nexa-box-v1',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	`revokedAt` timestamp,
	CONSTRAINT `device_keys_deviceId` PRIMARY KEY(`deviceId`)
);
--> statement-breakpoint
CREATE TABLE `encrypted_message_envelopes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`messageId` int NOT NULL,
	`recipientDeviceId` varchar(64) NOT NULL,
	`senderDeviceId` varchar(64) NOT NULL,
	`senderPublicKey` varchar(128) NOT NULL,
	`nonce` varchar(128) NOT NULL,
	`ciphertext` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `encrypted_message_envelopes_id` PRIMARY KEY(`id`),
	CONSTRAINT `encrypted_envelope_unique` UNIQUE(`messageId`,`recipientDeviceId`)
);
--> statement-breakpoint
ALTER TABLE `messages` ADD `encryptionScheme` enum('none','nexa_box_v1') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `device_keys` ADD CONSTRAINT `device_keys_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `encrypted_message_envelopes` ADD CONSTRAINT `encrypted_message_envelopes_messageId_messages_id_fk` FOREIGN KEY (`messageId`) REFERENCES `messages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `encrypted_message_envelopes` ADD CONSTRAINT `eme_recipient_device_fk` FOREIGN KEY (`recipientDeviceId`) REFERENCES `device_keys`(`deviceId`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `encrypted_message_envelopes` ADD CONSTRAINT `eme_sender_device_fk` FOREIGN KEY (`senderDeviceId`) REFERENCES `device_keys`(`deviceId`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `device_keys_user_idx` ON `device_keys` (`userId`);--> statement-breakpoint
CREATE INDEX `encrypted_envelope_recipient_idx` ON `encrypted_message_envelopes` (`recipientDeviceId`);
