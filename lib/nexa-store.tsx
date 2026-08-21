import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from "react";
import { startOAuthLogin } from "@/constants/oauth";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

export type ConversationKind = "private" | "group";
export type DeliveryState = "sent" | "delivered" | "read";
export type Participant = { id: string; name: string; username: string; avatarColor: string; presence: "online" | "away" | "offline"; lastSeen: string };
export type LocalAttachment = { id: string; kind: "image" | "video" | "file" | "audio"; uri: string; name: string; mimeType: string; sizeBytes?: number };
export type ChatMessage = { id: string; conversationId: string; senderId: string; text: string; createdAt: string; state: DeliveryState; replyTo?: string; edited?: boolean; attachment?: LocalAttachment };
export type Conversation = { id: string; kind: ConversationKind; title?: string; participantIds: string[]; avatarColor: string; updatedAt: string; isMuted: boolean; readReceiptPreference: "inherit" | "enabled" | "disabled"; disappearingMessageSeconds: number; unreadCount: number; lastPreview: string };
export type Profile = { id: string; name: string; username: string; bio: string; avatarColor: string };
export type PrivacyPreferences = { readReceipts: boolean; lastSeen: "everyone" | "contacts" | "nobody"; profilePhoto: "everyone" | "contacts" | "nobody" };

type NexaContextValue = {
  profile: Profile; contacts: Participant[]; conversations: Conversation[]; messages: ChatMessage[]; privacy: PrivacyPreferences;
  isReady: boolean; isAuthenticated: boolean; beginLogin: () => Promise<void>; refresh: () => Promise<void>;
  getConversationTitle: (conversation: Conversation) => string; getParticipant: (id: string) => Participant | Profile | undefined; getMessages: (conversationId: string) => ChatMessage[];
  startDirectConversation: (participantId: string) => Promise<string>; createGroup: (title: string, memberIds: string[]) => Promise<string>;
  sendMessage: (conversationId: string, text: string, replyTo?: string) => Promise<void>; sendAttachment: (conversationId: string, attachment: LocalAttachment) => Promise<void>;
  editMessage: (messageId: string, text: string) => Promise<void>; deleteMessage: (messageId: string) => Promise<void>; markRead: (conversationId: string) => Promise<void>; toggleMute: (conversationId: string) => Promise<void>;
  updateProfile: (input: Pick<Profile, "name" | "username" | "bio">) => Promise<void>; updatePrivacy: (input: Partial<PrivacyPreferences>) => Promise<void>;
};

const EMPTY_PROFILE: Profile = { id: "", name: "", username: "", bio: "", avatarColor: "#2563EB" };
const EMPTY_PRIVACY: PrivacyPreferences = { readReceipts: true, lastSeen: "contacts", profilePhoto: "everyone" };
const NexaContext = createContext<NexaContextValue | null>(null);
const palette = ["#2563EB", "#7C3AED", "#D97706", "#DB2777", "#0F766E", "#DC2626"];
const colorForId = (id: string) => palette[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length];

export function relativeTime(value: string) { const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000)); return minutes < 1 ? "الآن" : minutes < 60 ? `منذ ${minutes} د` : minutes < 1440 ? `منذ ${Math.floor(minutes / 60)} س` : "أمس"; }
export function formatMessageTime(value: string) { return new Intl.DateTimeFormat("ar", { hour: "numeric", minute: "2-digit" }).format(new Date(value)); }

export function NexaProvider({ children }: PropsWithChildren) {
  const auth = useAuth();
  const profileQuery = trpc.profile.mine.useQuery(undefined, { enabled: auth.isAuthenticated });
  const conversationsQuery = trpc.conversations.list.useQuery(undefined, { enabled: auth.isAuthenticated });
  const updateProfileMutation = trpc.profile.update.useMutation();
  const updatePrivacyMutation = trpc.profile.privacy.useMutation();
  const directMutation = trpc.conversations.startDirect.useMutation();
  const groupMutation = trpc.conversations.createGroup.useMutation();
  const muteMutation = trpc.conversations.mute.useMutation();

  const profile = useMemo<Profile>(() => {
    const user = profileQuery.data;
    return user ? { id: String(user.id), name: user.displayName ?? user.name ?? "حساب Nexa", username: user.username ?? "", bio: user.bio ?? "", avatarColor: colorForId(String(user.id)) } : EMPTY_PROFILE;
  }, [profileQuery.data]);
  const privacy = useMemo<PrivacyPreferences>(() => ({ readReceipts: profileQuery.data?.readReceipts ?? true, lastSeen: profileQuery.data?.lastSeenVisibility ?? "contacts", profilePhoto: profileQuery.data?.profilePhotoVisibility ?? "everyone" }), [profileQuery.data]);
  const conversations = useMemo<Conversation[]>(() => (conversationsQuery.data ?? []).map((item) => ({
    id: String(item.id), kind: item.type === "group" ? "group" : "private", title: item.type === "group" ? (item.title ?? "مجموعة Nexa") : undefined,
    participantIds: item.members.map((member) => String(member.id)), avatarColor: colorForId(String(item.id)), updatedAt: item.lastMessageAt.toISOString(),
    isMuted: Boolean(item.mutedUntil && new Date(item.mutedUntil).getTime() > Date.now()), readReceiptPreference: item.readReceiptPreference, disappearingMessageSeconds: item.disappearingMessageSeconds, unreadCount: 0,
    lastPreview: item.lastMessage ? (item.lastMessage.content || "رسالة مشفرة") : "لا توجد رسائل بعد",
  })), [conversationsQuery.data]);
  const contacts = useMemo<Participant[]>(() => {
    const people = new Map<string, Participant>();
    for (const chat of conversationsQuery.data ?? []) for (const member of chat.members) {
      const id = String(member.id); if (member.id === profileQuery.data?.id || people.has(id)) continue;
      people.set(id, { id, name: member.displayName ?? member.username ?? "مستخدم Nexa", username: member.username ?? "", avatarColor: colorForId(id), presence: "offline", lastSeen: "آخر ظهور غير متاح" });
    }
    return [...people.values()];
  }, [conversationsQuery.data, profileQuery.data?.id]);
  const getParticipant = useCallback((id: string) => id === profile.id ? profile : contacts.find((item) => item.id === id), [contacts, profile]);
  const getConversationTitle = useCallback((chat: Conversation) => chat.kind === "group" ? (chat.title ?? "مجموعة Nexa") : getParticipant(chat.participantIds.find((id) => id !== profile.id) ?? "")?.name ?? "محادثة خاصة", [getParticipant, profile.id]);
  const getMessages = useCallback((_conversationId: string) => [], []);
  const refresh = useCallback(async () => { await Promise.all([auth.refresh(), profileQuery.refetch(), conversationsQuery.refetch()]); }, [auth, conversationsQuery, profileQuery]);
  const beginLogin = useCallback(async () => { await startOAuthLogin(); }, []);
  const startDirectConversation = useCallback(async (participantId: string) => { const chat = await directMutation.mutateAsync({ userId: Number(participantId) }); await conversationsQuery.refetch(); return String(chat.id); }, [conversationsQuery, directMutation]);
  const createGroup = useCallback(async (title: string, memberIds: string[]) => { const chat = await groupMutation.mutateAsync({ title: title.trim(), memberIds: memberIds.map(Number) }); await conversationsQuery.refetch(); return String(chat.id); }, [conversationsQuery, groupMutation]);
  const updateProfile = useCallback(async (input: Pick<Profile, "name" | "username" | "bio">) => { await updateProfileMutation.mutateAsync({ displayName: input.name.trim(), username: input.username.trim(), bio: input.bio.trim() }); await profileQuery.refetch(); }, [profileQuery, updateProfileMutation]);
  const updatePrivacy = useCallback(async (input: Partial<PrivacyPreferences>) => { await updatePrivacyMutation.mutateAsync({ readReceipts: input.readReceipts, lastSeenVisibility: input.lastSeen, profilePhotoVisibility: input.profilePhoto }); await profileQuery.refetch(); }, [profileQuery, updatePrivacyMutation]);
  const toggleMute = useCallback(async (conversationId: string) => { const chat = conversations.find((item) => item.id === conversationId); await muteMutation.mutateAsync({ conversationId: Number(conversationId), mutedUntil: chat?.isMuted ? null : new Date(Date.now() + 6.3e11) }); await conversationsQuery.refetch(); }, [conversations, conversationsQuery, muteMutation]);
  const disallowPlaintext = useCallback(async () => { throw new Error("لا يمكن إرسال محتوى غير مشفر. استخدم مسار التشفير الطرفي."); }, []);
  const markRead = useCallback(async (_conversationId: string) => undefined, []);
  const value = useMemo<NexaContextValue>(() => ({
    profile, contacts, conversations, messages: [], privacy, isReady: !auth.loading && (!auth.isAuthenticated || (!profileQuery.isLoading && !conversationsQuery.isLoading)), isAuthenticated: auth.isAuthenticated,
    beginLogin, refresh, getConversationTitle, getParticipant, getMessages, startDirectConversation, createGroup, sendMessage: disallowPlaintext, sendAttachment: disallowPlaintext, editMessage: disallowPlaintext, deleteMessage: disallowPlaintext, markRead, toggleMute, updateProfile, updatePrivacy,
  }), [auth.isAuthenticated, auth.loading, beginLogin, contacts, conversations, conversationsQuery.isLoading, createGroup, disallowPlaintext, getConversationTitle, getMessages, getParticipant, markRead, privacy, profile, profileQuery.isLoading, refresh, startDirectConversation, toggleMute, updatePrivacy, updateProfile]);
  return <NexaContext.Provider value={value}>{children}</NexaContext.Provider>;
}

export function useNexa() { const value = useContext(NexaContext); if (!value) throw new Error("useNexa must be used within NexaProvider"); return value; }
export const nexaUserId = "";
