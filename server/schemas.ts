import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "اسم المستخدم يجب ألا يقل عن 3 أحرف")
  .max(32, "اسم المستخدم طويل جدًا")
  .regex(/^[a-zA-Z0-9_]+$/, "استخدم أحرفًا أو أرقامًا أو الشرطة السفلية فقط");

export const profileUpdateSchema = z.object({
  username: usernameSchema.optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(280).optional(),
  avatarUrl: z.string().url().max(2048).nullable().optional(),
});

export const privacyUpdateSchema = z.object({
  readReceipts: z.boolean().optional(),
  lastSeenVisibility: z.enum(["everyone", "contacts", "nobody"]).optional(),
  profilePhotoVisibility: z.enum(["everyone", "contacts", "nobody"]).optional(),
});

export const conversationReadReceiptSchema = z.object({
  conversationId: z.number().int().positive(),
  preference: z.enum(["inherit", "enabled", "disabled"]),
});

export const messageTypeSchema = z.enum(["text", "image", "video", "file", "audio", "system"]);

export const sendMessageSchema = z.object({
  conversationId: z.number().int().positive(),
  type: messageTypeSchema.default("text"),
  content: z.string().trim().min(1, "لا يمكن إرسال رسالة فارغة").max(4000),
  replyToId: z.number().int().positive().nullable().optional(),
});

export const createGroupSchema = z.object({
  title: z.string().trim().min(2, "اسم المجموعة قصير جدًا").max(80),
  memberIds: z.array(z.number().int().positive()).max(249).default([]),
});

export const createAttachmentSchema = z.object({
  messageId: z.number().int().positive(),
  kind: z.enum(["image", "video", "file", "audio"]),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive().max(50 * 1024 * 1024),
  storageKey: z.string().trim().min(1).max(1024),
  url: z.string().url().max(2048),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  durationSeconds: z.number().int().positive().nullable().optional(),
});

export const deviceRegistrationSchema = z.object({
  deviceId: z.string().uuid(),
  identityPublicKey: z.string().base64().min(40).max(128),
  protocolVersion: z.literal("nexa-box-v1"),
});

export const encryptedEnvelopeSchema = z.object({
  recipientDeviceId: z.string().uuid(),
  nonce: z.string().base64().min(16).max(128),
  ciphertext: z.string().base64().min(16).max(40000),
});

export const encryptedMessageSchema = z.object({
  conversationId: z.number().int().positive(),
  senderDeviceId: z.string().uuid(),
  type: messageTypeSchema.default("text"),
  replyToId: z.number().int().positive().nullable().optional(),
  envelopes: z.array(encryptedEnvelopeSchema).min(1).max(250),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type PrivacyUpdateInput = z.infer<typeof privacyUpdateSchema>;
export type ConversationReadReceiptInput = z.infer<typeof conversationReadReceiptSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type DeviceRegistrationInput = z.infer<typeof deviceRegistrationSchema>;
export type EncryptedMessageInput = z.infer<typeof encryptedMessageSchema>;
