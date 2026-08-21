import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { systemRouter } from "./_core/systemRouter";
import * as db from "./db";
import { createGroupSchema, profileUpdateSchema, sendMessageSchema } from "./schemas";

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
  }),
  messages: router({
    list: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), limit: z.number().int().min(1).max(100).default(50) }))
      .query(({ ctx, input }) => db.listMessages(ctx.user.id, input.conversationId, input.limit)),
    send: protectedProcedure.input(sendMessageSchema).mutation(({ ctx, input }) => db.sendMessage(ctx.user.id, input)),
    edit: protectedProcedure.input(z.object({ id: z.number().int().positive(), content: z.string().trim().min(1).max(4000) }))
      .mutation(({ ctx, input }) => db.editMessage(ctx.user.id, input.id, input.content)),
    remove: protectedProcedure.input(idSchema).mutation(({ ctx, input }) => db.removeMessage(ctx.user.id, input.id)),
    markRead: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), messageId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.markConversationRead(ctx.user.id, input.conversationId, input.messageId)),
  }),
});

export type AppRouter = typeof appRouter;
