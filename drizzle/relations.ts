import { relations } from "drizzle-orm";
import { attachments, conversationMembers, conversations, messageReceipts, messages, userBlocks, users } from "./schema";

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(conversationMembers),
  sentMessages: many(messages),
  devices: many(userBlocks, { relationName: "blockedBy" }),
  blockedBy: many(userBlocks, { relationName: "blockedUser" }),
}));

export const conversationsRelations = relations(conversations, ({ many, one }) => ({
  creator: one(users, { fields: [conversations.createdBy], references: [users.id] }),
  members: many(conversationMembers),
  messages: many(messages),
}));

export const conversationMembersRelations = relations(conversationMembers, ({ one }) => ({
  conversation: one(conversations, { fields: [conversationMembers.conversationId], references: [conversations.id] }),
  user: one(users, { fields: [conversationMembers.userId], references: [users.id] }),
}));

export const messagesRelations = relations(messages, ({ many, one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  sender: one(users, { fields: [messages.senderId], references: [users.id] }),
  attachments: many(attachments),
  receipts: many(messageReceipts),
}));

export const attachmentsRelations = relations(attachments, ({ one }) => ({
  message: one(messages, { fields: [attachments.messageId], references: [messages.id] }),
}));

export const messageReceiptsRelations = relations(messageReceipts, ({ one }) => ({
  message: one(messages, { fields: [messageReceipts.messageId], references: [messages.id] }),
  user: one(users, { fields: [messageReceipts.userId], references: [users.id] }),
}));

export const userBlocksRelations = relations(userBlocks, ({ one }) => ({
  blocker: one(users, { fields: [userBlocks.userId], references: [users.id], relationName: "blockedBy" }),
  blocked: one(users, { fields: [userBlocks.blockedUserId], references: [users.id], relationName: "blockedUser" }),
}));
