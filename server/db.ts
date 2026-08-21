import { and, desc, eq, inArray, isNull, like, ne, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  attachments,
  conversationMembers,
  conversations,
  InsertUser,
  messageReceipts,
  messages,
  userBlocks,
  users,
} from "../drizzle/schema";
import type { CreateGroupInput, ProfileUpdateInput, SendMessageInput } from "./schemas";
import { ENV } from "./_core/env";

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
      mutedUntil: conversationMembers.mutedUntil,
      lastReadMessageId: conversationMembers.lastReadMessageId,
    })
    .from(conversationMembers)
    .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
    .where(eq(conversationMembers.userId, userId))
    .orderBy(desc(conversations.lastMessageAt));

  return Promise.all(memberships.map(async (conversation) => {
    const [lastMessage] = await db
      .select({ id: messages.id, content: messages.content, type: messages.type, createdAt: messages.createdAt, senderId: messages.senderId })
      .from(messages)
      .where(and(eq(messages.conversationId, conversation.id), isNull(messages.deletedAt)))
      .orderBy(desc(messages.createdAt))
      .limit(1);
    const members = await db
      .select({ id: conversationMembers.userId, displayName: users.displayName, username: users.username, avatarUrl: users.avatarUrl })
      .from(conversationMembers)
      .innerJoin(users, eq(conversationMembers.userId, users.id))
      .where(eq(conversationMembers.conversationId, conversation.id));

    return { ...conversation, lastMessage: lastMessage ?? null, members };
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
    })
    .from(conversationMembers)
    .innerJoin(users, eq(conversationMembers.userId, users.id))
    .where(eq(conversationMembers.conversationId, conversationId));
  return { ...conversation, members };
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
  if (conversationMessages.length) {
    await db.update(messageReceipts).set({ readAt: new Date() })
      .where(and(
        eq(messageReceipts.userId, userId),
        inArray(messageReceipts.messageId, conversationMessages.map((entry) => entry.id)),
        isNull(messageReceipts.readAt),
      ));
  }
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
