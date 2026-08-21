import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { systemRouter } from "./_core/systemRouter";
import * as db from "./db";
import { publishConversationEvent } from "./realtime";
import { conversationReadReceiptSchema, createGroupSchema, deviceRegistrationSchema, encryptedMessageSchema, privacyUpdateSchema, profileUpdateSchema, sendMessageSchema } from "./schemas";

const idSchema = z.object({ id: z.number().int().positive() });

export const appRouter = router({
  system: systemRouter,
  health: publicProcedure.query(() => ({ status: "ok", service: "nexa-chat" })),
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  profile: router({
    mine: protectedProcedure.query(({ ctx }) => db.getProfile(ctx.user.id)),
    update: protectedProcedure.input(profileUpdateSchema).mutation(({ ctx, input }) => db.updateProfile(ctx.user.id, input)),
    privacy: protectedProcedure.input(privacyUpdateSchema).mutation(({ ctx, input }) => db.updatePrivacy(ctx.user.id, input)),
    search: protectedProcedure.input(z.object({ query: z.string().trim().min(1).max(80) }))
      .query(({ ctx, input }) => db.searchUsers(ctx.user.id, input.query)),
    block: protectedProcedure.input(z.object({ userId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.blockUser(ctx.user.id, input.userId)),
  }),
  conversations: router({
    list: protectedProcedure.query(({ ctx }) => db.listConversationSummaries(ctx.user.id)),
    get: protectedProcedure.input(idSchema).query(({ ctx, input }) => db.getConversation(ctx.user.id, input.id)),
    startDirect: protectedProcedure.input(z.object({ userId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.createDirectConversation(ctx.user.id, input.userId)),
    createGroup: protectedProcedure.input(createGroupSchema)
      .mutation(({ ctx, input }) => db.createGroupConversation(ctx.user.id, input)),
    mute: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), mutedUntil: z.date().nullable() }))
      .mutation(({ ctx, input }) => db.setConversationMuted(ctx.user.id, input.conversationId, input.mutedUntil)),
    readReceipts: protectedProcedure.input(conversationReadReceiptSchema)
      .mutation(({ ctx, input }) => db.setConversationReadReceiptPreference(ctx.user.id, input)),
    disappearingMessages: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), seconds: z.union([z.literal(0), z.literal(3600), z.literal(86400), z.literal(604800), z.literal(2592000)]) }))
      .mutation(({ ctx, input }) => db.setConversationDisappearingDuration(ctx.user.id, input.conversationId, input.seconds)),
  }),
  messages: router({
    markRead: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), messageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => { const result = await db.markConversationRead(ctx.user.id, input.conversationId, input.messageId); publishConversationEvent(input.conversationId, { type: "receipt", conversationId: input.conversationId }); return result; }),
  }),
  attachments: router({
    prepare: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), sizeBytes: z.number().int().positive().max(20 * 1024 * 1024) }))
      .mutation(({ ctx, input }) => db.prepareEncryptedAttachmentUpload(ctx.user.id, input.conversationId, input.sizeBytes)),
  }),
  e2ee: router({
    registerDevice: protectedProcedure.input(deviceRegistrationSchema)
      .mutation(({ ctx, input }) => db.registerDeviceKey(ctx.user.id, input)),
    myDevices: protectedProcedure.query(({ ctx }) => db.listOwnDeviceKeys(ctx.user.id)),
    revokeDevice: protectedProcedure.input(z.object({ deviceId: z.string().uuid() }))
      .mutation(({ ctx, input }) => db.revokeDeviceKey(ctx.user.id, input.deviceId)),
    conversationDevices: protectedProcedure.input(z.object({ conversationId: z.number().int().positive() }))
      .query(({ ctx, input }) => db.listConversationDeviceKeys(ctx.user.id, input.conversationId)),
    send: protectedProcedure.input(encryptedMessageSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await db.sendEncryptedMessage(ctx.user.id, input);
        publishConversationEvent(input.conversationId, { type: "message", conversationId: input.conversationId, messageId: result.id });
        return result;
      }),
    list: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), deviceId: z.string().uuid(), limit: z.number().int().min(1).max(100).default(50) }))
      .query(({ ctx, input }) => db.listEncryptedMessages(ctx.user.id, input.conversationId, input.deviceId, input.limit)),
    markRead: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), messageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => { const result = await db.markConversationRead(ctx.user.id, input.conversationId, input.messageId); publishConversationEvent(input.conversationId, { type: "receipt", conversationId: input.conversationId }); return result; }),
    markDelivered: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), messageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => { const result = await db.markConversationDelivered(ctx.user.id, input.conversationId, input.messageId); publishConversationEvent(input.conversationId, { type: "receipt", conversationId: input.conversationId }); return result; }),
  }),
});

export type AppRouter = typeof appRouter;
