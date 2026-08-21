import { and, desc, eq, gt, inArray, isNull, like, lt, ne, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  attachments,
  conversationMembers,
  conversations,
  deviceKeys,
  encryptedMessageEnvelopes,
  InsertUser,
  messageReceipts,
  messages,
  userBlocks,
  users,
} from "../drizzle/schema";
import type { ConversationReadReceiptInput, CreateGroupInput, DeviceRegistrationInput, EncryptedMessageInput, PrivacyUpdateInput, ProfileUpdateInput, SendMessageInput } from "./schemas";
import { ENV } from "./_core/env";
import { storageCreateEncryptedUpload } from "./storage";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

function asInsertId(result: unknown) {
  const value = Array.isArray(result) ? result[0] : result;
  const insertId = (value as { insertId?: number }).insertId;
  if (!insertId) throw new Error("تعذر إنشاء السجل.");
  return Number(insertId);
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة حاليًا.");
  return db;
}

async function isMember(userId: number, conversationId: number) {
  const db = await requireDb();
  const membership = await db
    .select({ id: conversationMembers.id })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.userId, userId), eq(conversationMembers.conversationId, conversationId)))
    .limit(1);
  return membership.length > 0;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;

  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getProfile(userId: number) {
  const db = await requireDb();
  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!result[0]) throw new Error("لم يتم العثور على الحساب.");
  return result[0];
}

export async function updateProfile(userId: number, input: ProfileUpdateInput) {
  const db = await requireDb();
  if (input.username) {
    const duplicate = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, input.username), ne(users.id, userId)))
      .limit(1);
    if (duplicate.length) throw new Error("اسم المستخدم مستخدم بالفعل.");
  }

  await db.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, userId));
  return getProfile(userId);
}

export async function updatePrivacy(userId: number, input: PrivacyUpdateInput) {
  const db = await requireDb();
  await db.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, userId));
  return getProfile(userId);
}

export async function updatePresence(userId: number, availability: "online" | "away" | "offline") {
  const db = await requireDb();
  await db.update(users).set({ availability, lastSeenAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
  return { success: true };
}

export async function searchUsers(userId: number, query: string) {
  const db = await requireDb();
  const term = `%${query.trim()}%`;
  return db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      availability: users.availability,
    })
    .from(users)
    .where(and(ne(users.id, userId), or(like(users.username, term), like(users.displayName, term))))
    .limit(20);
}

export async function listConversationSummaries(userId: number) {
  const db = await requireDb();
  const memberships = await db
    .select({
      id: conversations.id,
      type: conversations.type,
      title: conversations.title,
      avatarUrl: conversations.avatarUrl,
      lastMessageAt: conversations.lastMessageAt,
      disappearingMessageSeconds: conversations.disappearingMessageSeconds,
      mutedUntil: conversationMembers.mutedUntil,
      readReceiptPreference: conversationMembers.readReceiptPreference,
      lastReadMessageId: conversationMembers.lastReadMessageId,
    })
    .from(conversationMembers)
    .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
    .where(eq(conversationMembers.userId, userId))
    .orderBy(desc(conversations.lastMessageAt));

  return Promise.all(memberships.map(async (conversation) => {
    const [lastMessage] = await db
      .select({ id: messages.id, type: messages.type, createdAt: messages.createdAt, senderId: messages.senderId, encryptionScheme: messages.encryptionScheme })
      .from(messages)
      .where(and(eq(messages.conversationId, conversation.id), isNull(messages.deletedAt)))
      .orderBy(desc(messages.createdAt))
      .limit(1);
    const members = await db
      .select({ id: conversationMembers.userId, displayName: users.displayName, username: users.username, avatarUrl: users.avatarUrl })
      .from(conversationMembers)
      .innerJoin(users, eq(conversationMembers.userId, users.id))
      .where(eq(conversationMembers.conversationId, conversation.id));

    return { ...conversation, lastMessage: lastMessage ? { ...lastMessage, content: "" } : null, members };
  }));
}

export async function getConversation(userId: number, conversationId: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  const [conversation] = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  if (!conversation) throw new Error("المحادثة غير موجودة.");
  const members = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      availability: users.availability,
      role: conversationMembers.role,
      mutedUntil: conversationMembers.mutedUntil,
      readReceiptPreference: conversationMembers.readReceiptPreference,
    })
    .from(conversationMembers)
    .innerJoin(users, eq(conversationMembers.userId, users.id))
    .where(eq(conversationMembers.conversationId, conversationId));
  return { ...conversation, members };
}

export async function setConversationDisappearingDuration(userId: number, conversationId: number, seconds: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية ضبط هذه المحادثة.");
  const db = await requireDb();
  const [conversation] = await db.select({ type: conversations.type }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  const [membership] = await db.select({ role: conversationMembers.role }).from(conversationMembers)
    .where(and(eq(conversationMembers.userId, userId), eq(conversationMembers.conversationId, conversationId))).limit(1);
  if (!conversation || !membership) throw new Error("المحادثة غير متاحة.");
  if (conversation.type === "group" && membership.role === "member") throw new Error("يمكن للمشرفين فقط تغيير مدة اختفاء رسائل المجموعة.");
  await db.update(conversations).set({ disappearingMessageSeconds: seconds, updatedAt: new Date() }).where(eq(conversations.id, conversationId));
  return { seconds };
}

export async function listMessages(userId: number, conversationId: number, limit = 50) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  const rows = await db
    .select({
      id: messages.id,
      conversationId: messages.conversationId,
      senderId: messages.senderId,
      type: messages.type,
      content: messages.content,
      replyToId: messages.replyToId,
      editedAt: messages.editedAt,
      deletedAt: messages.deletedAt,
      createdAt: messages.createdAt,
      senderName: users.displayName,
      senderUsername: users.username,
      senderAvatarUrl: users.avatarUrl,
    })
    .from(messages)
    .innerJoin(users, eq(messages.senderId, users.id))
    .where(and(eq(messages.conversationId, conversationId), isNull(messages.deletedAt)))
    .orderBy(desc(messages.createdAt))
    .limit(limit);

  return Promise.all(rows.reverse().map(async (message) => {
    const files = await db.select().from(attachments).where(eq(attachments.messageId, message.id));
    return { ...message, attachments: files };
  }));
}

export async function createDirectConversation(userId: number, participantId: number) {
  if (userId === participantId) throw new Error("لا يمكنك بدء محادثة مع نفسك.");
  const db = await requireDb();
  const [participant] = await db.select({ id: users.id }).from(users).where(eq(users.id, participantId)).limit(1);
  if (!participant) throw new Error("المستخدم غير موجود.");

  const ownPrivate = await db
    .select({ conversationId: conversationMembers.conversationId })
    .from(conversationMembers)
    .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
    .where(and(eq(conversationMembers.userId, userId), eq(conversations.type, "private")));
  const otherPrivate = await db
    .select({ conversationId: conversationMembers.conversationId })
    .from(conversationMembers)
    .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
    .where(and(eq(conversationMembers.userId, participantId), eq(conversations.type, "private")));
  const otherIds = new Set(otherPrivate.map((item) => item.conversationId));
  const existing = ownPrivate.find((item) => otherIds.has(item.conversationId));
  if (existing) return getConversation(userId, existing.conversationId);

  const created = await db.insert(conversations).values({ type: "private", createdBy: userId });
  const conversationId = asInsertId(created);
  await db.insert(conversationMembers).values([
    { conversationId, userId, role: "owner" },
    { conversationId, userId: participantId, role: "member" },
  ]);
  return getConversation(userId, conversationId);
}

export async function createGroupConversation(userId: number, input: CreateGroupInput) {
  const db = await requireDb();
  const memberIds = [...new Set([userId, ...input.memberIds])];
  const existingUsers = await db.select({ id: users.id }).from(users).where(inArray(users.id, memberIds));
  if (existingUsers.length !== memberIds.length) throw new Error("يوجد مستخدم غير صالح في قائمة المجموعة.");

  const created = await db.insert(conversations).values({ type: "group", title: input.title, createdBy: userId });
  const conversationId = asInsertId(created);
  await db.insert(conversationMembers).values(memberIds.map((memberId) => ({
    conversationId,
    userId: memberId,
    role: (memberId === userId ? "owner" : "member") as "owner" | "member",
  })));
  return getConversation(userId, conversationId);
}

export async function sendMessage(userId: number, input: SendMessageInput) {
  if (!(await isMember(userId, input.conversationId))) throw new Error("لا تملك صلاحية الإرسال إلى هذه المحادثة.");
  const db = await requireDb();
  if (input.replyToId) {
    const [reply] = await db.select({ conversationId: messages.conversationId }).from(messages).where(eq(messages.id, input.replyToId)).limit(1);
    if (!reply || reply.conversationId !== input.conversationId) throw new Error("الرسالة الأصلية غير صالحة.");
  }

  const created = await db.insert(messages).values({
    conversationId: input.conversationId,
    senderId: userId,
    type: input.type,
    content: input.content,
    replyToId: input.replyToId ?? null,
  });
  const messageId = asInsertId(created);
  await db.update(conversations).set({ lastMessageAt: new Date(), updatedAt: new Date() }).where(eq(conversations.id, input.conversationId));

  const recipients = await db.select({ userId: conversationMembers.userId }).from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, input.conversationId), ne(conversationMembers.userId, userId)));
  if (recipients.length) {
    await db.insert(messageReceipts).values(recipients.map((recipient) => ({ messageId, userId: recipient.userId })));
  }
  return { id: messageId };
}

export async function editMessage(userId: number, messageId: number, content: string) {
  const db = await requireDb();
  const [message] = await db.select({ senderId: messages.senderId, deletedAt: messages.deletedAt }).from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!message || message.deletedAt || message.senderId !== userId) throw new Error("لا يمكن تعديل هذه الرسالة.");
  await db.update(messages).set({ content, editedAt: new Date(), updatedAt: new Date() }).where(eq(messages.id, messageId));
  return { success: true };
}

export async function removeMessage(userId: number, messageId: number) {
  const db = await requireDb();
  const [message] = await db.select({ senderId: messages.senderId, deletedAt: messages.deletedAt }).from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!message || message.deletedAt || message.senderId !== userId) throw new Error("لا يمكن حذف هذه الرسالة.");
  await db.update(messages).set({ content: "", deletedAt: new Date(), updatedAt: new Date() }).where(eq(messages.id, messageId));
  return { success: true };
}

export async function markConversationRead(userId: number, conversationId: number, messageId: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  const [message] = await db.select({ conversationId: messages.conversationId }).from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!message || message.conversationId !== conversationId) throw new Error("الرسالة غير صالحة.");
  await db.update(conversationMembers).set({ lastReadMessageId: messageId })
    .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));
  const conversationMessages = await db.select({ id: messages.id }).from(messages)
    .where(eq(messages.conversationId, conversationId));
  const eligibleMessageIds = conversationMessages.filter((entry) => entry.id <= messageId).map((entry) => entry.id);
  const [reader] = await db.select({ readReceipts: users.readReceipts }).from(users).where(eq(users.id, userId)).limit(1);
  const [membership] = await db.select({ readReceiptPreference: conversationMembers.readReceiptPreference }).from(conversationMembers)
    .where(and(eq(conversationMembers.userId, userId), eq(conversationMembers.conversationId, conversationId))).limit(1);
  const allowReadReceipts = membership?.readReceiptPreference === "enabled" || (membership?.readReceiptPreference !== "disabled" && reader?.readReceipts);
  if (eligibleMessageIds.length && allowReadReceipts) {
    await db.update(messageReceipts).set({ readAt: new Date() })
      .where(and(
        eq(messageReceipts.userId, userId),
        inArray(messageReceipts.messageId, eligibleMessageIds),
        isNull(messageReceipts.readAt),
      ));
  }
  return { success: true };
}

export async function setConversationReadReceiptPreference(userId: number, input: ConversationReadReceiptInput) {
  if (!(await isMember(userId, input.conversationId))) throw new Error("لا تملك صلاحية ضبط هذه المحادثة.");
  const db = await requireDb();
  await db.update(conversationMembers).set({ readReceiptPreference: input.preference })
    .where(and(eq(conversationMembers.userId, userId), eq(conversationMembers.conversationId, input.conversationId)));
  return { preference: input.preference };
}

export async function markConversationDelivered(userId: number, conversationId: number, messageId: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  const [message] = await db.select({ conversationId: messages.conversationId }).from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!message || message.conversationId !== conversationId) throw new Error("الرسالة غير صالحة.");
  const conversationMessages = await db.select({ id: messages.id }).from(messages).where(eq(messages.conversationId, conversationId));
  const eligibleMessageIds = conversationMessages.filter((entry) => entry.id <= messageId).map((entry) => entry.id);
  if (eligibleMessageIds.length) await db.update(messageReceipts).set({ deliveredAt: new Date() }).where(and(
    eq(messageReceipts.userId, userId),
    inArray(messageReceipts.messageId, eligibleMessageIds),
    isNull(messageReceipts.deliveredAt),
  ));
  return { success: true };
}

export async function setConversationMuted(userId: number, conversationId: number, mutedUntil: Date | null) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  await db.update(conversationMembers).set({ mutedUntil })
    .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));
  return { success: true };
}

export async function blockUser(userId: number, blockedUserId: number) {
  if (userId === blockedUserId) throw new Error("لا يمكنك حظر نفسك.");
  const db = await requireDb();
  const [blockedUser] = await db.select({ id: users.id }).from(users).where(eq(users.id, blockedUserId)).limit(1);
  if (!blockedUser) throw new Error("المستخدم غير موجود.");
  await db.insert(userBlocks).values({ userId, blockedUserId }).onDuplicateKeyUpdate({ set: { createdAt: new Date() } });
  return { success: true };
}

export async function registerDeviceKey(userId: number, input: DeviceRegistrationInput) {
  const db = await requireDb();
  const existing = await db.select({ userId: deviceKeys.userId }).from(deviceKeys).where(eq(deviceKeys.deviceId, input.deviceId)).limit(1);
  if (existing[0] && existing[0].userId !== userId) throw new Error("معرّف الجهاز مستخدم لحساب آخر.");
  await db.insert(deviceKeys).values({
    deviceId: input.deviceId,
    userId,
    identityPublicKey: input.identityPublicKey,
    protocolVersion: input.protocolVersion,
    lastSeenAt: new Date(),
  }).onDuplicateKeyUpdate({ set: {
    identityPublicKey: input.identityPublicKey,
    protocolVersion: input.protocolVersion,
    lastSeenAt: new Date(),
    revokedAt: null,
  } });
  return { deviceId: input.deviceId };
}

export async function listOwnDeviceKeys(userId: number) {
  const db = await requireDb();
  return db.select({
    deviceId: deviceKeys.deviceId,
    identityPublicKey: deviceKeys.identityPublicKey,
    protocolVersion: deviceKeys.protocolVersion,
    createdAt: deviceKeys.createdAt,
    lastSeenAt: deviceKeys.lastSeenAt,
    revokedAt: deviceKeys.revokedAt,
  }).from(deviceKeys).where(eq(deviceKeys.userId, userId)).orderBy(desc(deviceKeys.lastSeenAt));
}

export async function revokeDeviceKey(userId: number, deviceId: string) {
  const db = await requireDb();
  const [device] = await db.select({ userId: deviceKeys.userId, revokedAt: deviceKeys.revokedAt }).from(deviceKeys).where(eq(deviceKeys.deviceId, deviceId)).limit(1);
  if (!device || device.userId !== userId || device.revokedAt) throw new Error("الجهاز المطلوب غير متاح.");
  await db.update(deviceKeys).set({ revokedAt: new Date(), lastSeenAt: new Date() }).where(eq(deviceKeys.deviceId, deviceId));
  return { success: true };
}

export async function prepareEncryptedAttachmentUpload(userId: number, conversationId: number, sizeBytes: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية رفع مرفق لهذه المحادثة.");
  if (sizeBytes > 20 * 1024 * 1024) throw new Error("حجم الملف المشفر يتجاوز الحد المسموح.");
  return storageCreateEncryptedUpload(`${userId}/encrypted/${crypto.randomUUID()}.bin`);
}

export async function listConversationDeviceKeys(userId: number, conversationId: number) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  return db.select({
    deviceId: deviceKeys.deviceId,
    userId: deviceKeys.userId,
    identityPublicKey: deviceKeys.identityPublicKey,
    protocolVersion: deviceKeys.protocolVersion,
  }).from(conversationMembers)
    .innerJoin(deviceKeys, eq(conversationMembers.userId, deviceKeys.userId))
    .where(and(eq(conversationMembers.conversationId, conversationId), isNull(deviceKeys.revokedAt)));
}

export async function sendEncryptedMessage(userId: number, input: EncryptedMessageInput) {
  if (!(await isMember(userId, input.conversationId))) throw new Error("لا تملك صلاحية الإرسال إلى هذه المحادثة.");
  const db = await requireDb();
  const [senderDevice] = await db.select().from(deviceKeys)
    .where(and(eq(deviceKeys.deviceId, input.senderDeviceId), eq(deviceKeys.userId, userId), isNull(deviceKeys.revokedAt))).limit(1);
  if (!senderDevice) throw new Error("جهاز الإرسال غير مسجل أو لم يعد موثوقًا.");
  if (input.replyToId) {
    const [reply] = await db.select({ conversationId: messages.conversationId }).from(messages).where(eq(messages.id, input.replyToId)).limit(1);
    if (!reply || reply.conversationId !== input.conversationId) throw new Error("الرسالة الأصلية غير صالحة.");
  }
  const receivers = await listConversationDeviceKeys(userId, input.conversationId);
  const members = await db.select({ userId: conversationMembers.userId }).from(conversationMembers)
    .where(eq(conversationMembers.conversationId, input.conversationId));
  const deviceOwners = new Set(receivers.map((device) => device.userId));
  if (members.some((member) => !deviceOwners.has(member.userId))) {
    throw new Error("يجب أن يسجل كل أعضاء المحادثة جهازًا موثوقًا قبل إرسال رسالة مشفرة.");
  }
  const expectedIds = new Set(receivers.map((device) => device.deviceId));
  const suppliedIds = new Set(input.envelopes.map((envelope) => envelope.recipientDeviceId));
  if (suppliedIds.size !== input.envelopes.length || [...expectedIds].some((deviceId) => !suppliedIds.has(deviceId))) {
    throw new Error("يلزم تشفير الرسالة لكل الأجهزة النشطة في المحادثة.");
  }
  const [conversation] = await db.select({ disappearingMessageSeconds: conversations.disappearingMessageSeconds }).from(conversations).where(eq(conversations.id, input.conversationId)).limit(1);
  const expiresAt = conversation?.disappearingMessageSeconds ? new Date(Date.now() + conversation.disappearingMessageSeconds * 1000) : null;
  const created = await db.insert(messages).values({
    conversationId: input.conversationId,
    senderId: userId,
    type: input.type,
    content: "",
    encryptionScheme: "nexa_box_v1",
    replyToId: input.replyToId ?? null,
    expiresAt,
  });
  const messageId = asInsertId(created);
  await db.insert(encryptedMessageEnvelopes).values(input.envelopes.map((envelope) => ({
    messageId,
    recipientDeviceId: envelope.recipientDeviceId,
    senderDeviceId: input.senderDeviceId,
    senderPublicKey: senderDevice.identityPublicKey,
    nonce: envelope.nonce,
    ciphertext: envelope.ciphertext,
  })));
  await db.update(conversations).set({ lastMessageAt: new Date(), updatedAt: new Date() }).where(eq(conversations.id, input.conversationId));
  const recipients = await db.select({ userId: conversationMembers.userId }).from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, input.conversationId), ne(conversationMembers.userId, userId)));
  if (recipients.length) await db.insert(messageReceipts).values(recipients.map((recipient) => ({ messageId, userId: recipient.userId })));
  return { id: messageId };
}

export async function listEncryptedMessages(userId: number, conversationId: number, deviceId: string, limit = 50) {
  if (!(await isMember(userId, conversationId))) throw new Error("لا تملك صلاحية الوصول لهذه المحادثة.");
  const db = await requireDb();
  await db.delete(messages).where(and(eq(messages.conversationId, conversationId), lt(messages.expiresAt, new Date())));
  const [device] = await db.select({ userId: deviceKeys.userId }).from(deviceKeys)
    .where(and(eq(deviceKeys.deviceId, deviceId), isNull(deviceKeys.revokedAt))).limit(1);
  if (!device || device.userId !== userId) throw new Error("الجهاز المطلوب لا ينتمي إلى هذه الجلسة.");
  const rows = await db.select({
    id: messages.id,
    conversationId: messages.conversationId,
    senderId: messages.senderId,
    senderDeviceId: encryptedMessageEnvelopes.senderDeviceId,
    senderPublicKey: encryptedMessageEnvelopes.senderPublicKey,
    type: messages.type,
    replyToId: messages.replyToId,
    editedAt: messages.editedAt,
    expiresAt: messages.expiresAt,
    createdAt: messages.createdAt,
    nonce: encryptedMessageEnvelopes.nonce,
    ciphertext: encryptedMessageEnvelopes.ciphertext,
    senderName: users.displayName,
    senderUsername: users.username,
    senderAvatarUrl: users.avatarUrl,
  }).from(encryptedMessageEnvelopes)
    .innerJoin(messages, eq(encryptedMessageEnvelopes.messageId, messages.id))
    .innerJoin(users, eq(messages.senderId, users.id))
    .where(and(
      eq(encryptedMessageEnvelopes.recipientDeviceId, deviceId),
      eq(messages.conversationId, conversationId),
      eq(messages.encryptionScheme, "nexa_box_v1"),
      isNull(messages.deletedAt),
      or(isNull(messages.expiresAt), gt(messages.expiresAt, new Date())),
    )).orderBy(desc(messages.createdAt)).limit(limit);
  const messageIds = rows.map((row) => row.id);
  const receiptRows = messageIds.length ? await db.select({ messageId: messageReceipts.messageId, deliveredAt: messageReceipts.deliveredAt, readAt: messageReceipts.readAt })
    .from(messageReceipts).where(inArray(messageReceipts.messageId, messageIds)) : [];
  const receiptsByMessage = new Map<number, { recipientCount: number; deliveredCount: number; readCount: number }>();
  for (const receipt of receiptRows) {
    const current = receiptsByMessage.get(receipt.messageId) ?? { recipientCount: 0, deliveredCount: 0, readCount: 0 };
    current.recipientCount += 1;
    if (receipt.deliveredAt) current.deliveredCount += 1;
    if (receipt.readAt) current.readCount += 1;
    receiptsByMessage.set(receipt.messageId, current);
  }
  return rows.reverse().map((row) => ({ ...row, receipt: receiptsByMessage.get(row.id) ?? { recipientCount: 0, deliveredCount: 0, readCount: 0 } }));
}
