import {
  boolean,
  foreignKey,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Identity is synchronized from the managed authentication service. Public profile
 * fields deliberately remain separate from the provider name and email.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  username: varchar("username", { length: 32 }).unique(),
  displayName: varchar("displayName", { length: 80 }),
  avatarUrl: text("avatarUrl"),
  bio: varchar("bio", { length: 280 }),
  availability: mysqlEnum("availability", ["online", "away", "offline"]).default("offline").notNull(),
  readReceipts: boolean("readReceipts").default(true).notNull(),
  lastSeenVisibility: mysqlEnum("lastSeenVisibility", ["everyone", "contacts", "nobody"]).default("contacts").notNull(),
  profilePhotoVisibility: mysqlEnum("profilePhotoVisibility", ["everyone", "contacts", "nobody"]).default("everyone").notNull(),
  lastSeenAt: timestamp("lastSeenAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const conversations = mysqlTable("conversations", {
  id: int("id").autoincrement().primaryKey(),
  type: mysqlEnum("type", ["private", "group", "channel"]).notNull(),
  title: varchar("title", { length: 80 }),
  avatarUrl: text("avatarUrl"),
  createdBy: int("createdBy").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastMessageAt: timestamp("lastMessageAt").defaultNow().notNull(),
  disappearingMessageSeconds: int("disappearingMessageSeconds").default(0).notNull(),
}, (table) => [
  index("conversations_last_message_idx").on(table.lastMessageAt),
]);

export const conversationMembers = mysqlTable("conversation_members", {
  id: int("id").autoincrement().primaryKey(),
  conversationId: int("conversationId").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: mysqlEnum("role", ["owner", "admin", "member"]).default("member").notNull(),
  mutedUntil: timestamp("mutedUntil"),
  readReceiptPreference: mysqlEnum("readReceiptPreference", ["inherit", "enabled", "disabled"]).default("inherit").notNull(),
  lastReadMessageId: int("lastReadMessageId"),
  joinedAt: timestamp("joinedAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("conversation_member_unique").on(table.conversationId, table.userId),
  index("conversation_member_user_idx").on(table.userId),
]);

export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),
  conversationId: int("conversationId").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderId: int("senderId").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: mysqlEnum("type", ["text", "image", "video", "file", "audio", "system"]).default("text").notNull(),
  content: text("content").notNull(),
  encryptionScheme: mysqlEnum("encryptionScheme", ["none", "nexa_box_v1"]).default("none").notNull(),
  replyToId: int("replyToId"),
  forwardedFromMessageId: int("forwardedFromMessageId"),
  editedAt: timestamp("editedAt"),
  deletedAt: timestamp("deletedAt"),
  expiresAt: timestamp("expiresAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("messages_conversation_created_idx").on(table.conversationId, table.createdAt),
  index("messages_sender_idx").on(table.senderId),
]);

/** Public device identities only; private keys remain on the device. */
export const deviceKeys = mysqlTable("device_keys", {
  deviceId: varchar("deviceId", { length: 64 }).primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  identityPublicKey: varchar("identityPublicKey", { length: 128 }).notNull(),
  protocolVersion: varchar("protocolVersion", { length: 32 }).default("nexa-box-v1").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
  revokedAt: timestamp("revokedAt"),
}, (table) => [
  index("device_keys_user_idx").on(table.userId),
]);

/** One ciphertext is routed to every receiving device, never a plaintext body. */
export const encryptedMessageEnvelopes = mysqlTable("encrypted_message_envelopes", {
  id: int("id").autoincrement().primaryKey(),
  messageId: int("messageId").notNull().references(() => messages.id, { onDelete: "cascade" }),
  recipientDeviceId: varchar("recipientDeviceId", { length: 64 }).notNull(),
  senderDeviceId: varchar("senderDeviceId", { length: 64 }).notNull(),
  senderPublicKey: varchar("senderPublicKey", { length: 128 }).notNull(),
  nonce: varchar("nonce", { length: 128 }).notNull(),
  ciphertext: text("ciphertext").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("encrypted_envelope_unique").on(table.messageId, table.recipientDeviceId),
  index("encrypted_envelope_recipient_idx").on(table.recipientDeviceId),
  foreignKey({ name: "eme_recipient_device_fk", columns: [table.recipientDeviceId], foreignColumns: [deviceKeys.deviceId] }).onDelete("cascade"),
  foreignKey({ name: "eme_sender_device_fk", columns: [table.senderDeviceId], foreignColumns: [deviceKeys.deviceId] }).onDelete("cascade"),
]);

export const attachments = mysqlTable("attachments", {
  id: int("id").autoincrement().primaryKey(),
  messageId: int("messageId").notNull().references(() => messages.id, { onDelete: "cascade" }),
  kind: mysqlEnum("kind", ["image", "video", "file", "audio"]).notNull(),
  fileName: varchar("fileName", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 120 }).notNull(),
  sizeBytes: int("sizeBytes").notNull(),
  storageKey: varchar("storageKey", { length: 1024 }).notNull(),
  url: text("url").notNull(),
  width: int("width"),
  height: int("height"),
  durationSeconds: int("durationSeconds"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("attachments_message_idx").on(table.messageId),
]);

export const messageReceipts = mysqlTable("message_receipts", {
  id: int("id").autoincrement().primaryKey(),
  messageId: int("messageId").notNull().references(() => messages.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  deliveredAt: timestamp("deliveredAt"),
  readAt: timestamp("readAt"),
}, (table) => [
  uniqueIndex("message_receipt_unique").on(table.messageId, table.userId),
  index("message_receipt_user_idx").on(table.userId),
]);

export const userBlocks = mysqlTable("user_blocks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  blockedUserId: int("blockedUserId").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("user_block_unique").on(table.userId, table.blockedUserId),
  index("user_block_user_idx").on(table.userId),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Conversation = typeof conversations.$inferSelect;
export type ConversationMember = typeof conversationMembers.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type MessageReceipt = typeof messageReceipts.$inferSelect;
export type DeviceKey = typeof deviceKeys.$inferSelect;
export type EncryptedMessageEnvelope = typeof encryptedMessageEnvelopes.$inferSelect;
