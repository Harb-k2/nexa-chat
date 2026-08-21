import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";

export type ConversationKind = "private" | "group";
export type DeliveryState = "sent" | "delivered" | "read";

export type Participant = {
  id: string;
  name: string;
  username: string;
  avatarColor: string;
  presence: "online" | "away" | "offline";
  lastSeen: string;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
  state: DeliveryState;
  replyTo?: string;
  edited?: boolean;
  attachment?: LocalAttachment;
};

export type LocalAttachment = {
  id: string;
  kind: "image" | "video" | "file" | "audio";
  uri: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
};

export type Conversation = {
  id: string;
  kind: ConversationKind;
  title?: string;
  participantIds: string[];
  avatarColor: string;
  updatedAt: string;
  isMuted: boolean;
  unreadCount: number;
  isPinned?: boolean;
};

export type Profile = {
  id: string;
  name: string;
  username: string;
  bio: string;
  avatarColor: string;
};

export type PrivacyPreferences = {
  readReceipts: boolean;
  lastSeen: "everyone" | "contacts" | "nobody";
  profilePhoto: "everyone" | "contacts" | "nobody";
};

const CURRENT_USER_ID = "me";
const STORAGE_KEY = "nexa-chat-v1-preview";

const contacts: Participant[] = [
  { id: "sara", name: "سارة علي", username: "saraali", avatarColor: "#F59E0B", presence: "online", lastSeen: "متصلة الآن" },
  { id: "omar", name: "عمر ناصر", username: "omarn", avatarColor: "#8B5CF6", presence: "away", lastSeen: "آخر ظهور منذ 12 د" },
  { id: "lina", name: "لينا خليل", username: "linak", avatarColor: "#EC4899", presence: "online", lastSeen: "متصلة الآن" },
  { id: "yousef", name: "يوسف فؤاد", username: "youseff", avatarColor: "#14B8A6", presence: "offline", lastSeen: "آخر ظهور أمس" },
  { id: "dana", name: "دانا سمير", username: "danas", avatarColor: "#EF4444", presence: "offline", lastSeen: "آخر ظهور الجمعة" },
];

const starterConversations: Conversation[] = [
  { id: "design", kind: "group", title: "فريق التصميم", participantIds: [CURRENT_USER_ID, "sara", "omar", "lina"], avatarColor: "#2563EB", updatedAt: "2026-08-22T10:25:00.000Z", unreadCount: 2, isMuted: false, isPinned: true },
  { id: "sara", kind: "private", participantIds: [CURRENT_USER_ID, "sara"], avatarColor: "#F59E0B", updatedAt: "2026-08-22T10:18:00.000Z", unreadCount: 0, isMuted: false },
  { id: "omar", kind: "private", participantIds: [CURRENT_USER_ID, "omar"], avatarColor: "#8B5CF6", updatedAt: "2026-08-22T09:42:00.000Z", unreadCount: 1, isMuted: true },
  { id: "growth", kind: "group", title: "نمو المنتج", participantIds: [CURRENT_USER_ID, "dana", "yousef"], avatarColor: "#0EA5E9", updatedAt: "2026-08-21T20:10:00.000Z", unreadCount: 0, isMuted: false },
];

const starterMessages: ChatMessage[] = [
  { id: "m1", conversationId: "design", senderId: "sara", text: "صباح الخير، أضفت النسخة الأخيرة من واجهة المحادثة.", createdAt: "2026-08-22T09:31:00.000Z", state: "read" },
  { id: "m2", conversationId: "design", senderId: CURRENT_USER_ID, text: "ممتاز. لنراجع تدفق إنشاء المجموعة قبل الظهر.", createdAt: "2026-08-22T09:34:00.000Z", state: "read" },
  { id: "m3", conversationId: "design", senderId: "omar", text: "سأراجع حالات القراءة والتنبيهات معكم.", createdAt: "2026-08-22T10:12:00.000Z", state: "delivered" },
  { id: "m4", conversationId: "design", senderId: "sara", text: "هل نعتمد اللون الأزرق للهوية النهائية؟", createdAt: "2026-08-22T10:25:00.000Z", state: "delivered" },
  { id: "m5", conversationId: "sara", senderId: "sara", text: "أرسلت الملاحظات في المجموعة أيضًا.", createdAt: "2026-08-22T10:18:00.000Z", state: "read" },
  { id: "m6", conversationId: "omar", senderId: "omar", text: "سأكون متاحًا بعد الاجتماع القصير.", createdAt: "2026-08-22T09:42:00.000Z", state: "delivered" },
  { id: "m7", conversationId: "growth", senderId: "dana", text: "لدينا 3 أفكار جيدة لحملة الإطلاق.", createdAt: "2026-08-21T20:10:00.000Z", state: "read" },
];

const starterProfile: Profile = {
  id: CURRENT_USER_ID,
  name: "أحمد خالد",
  username: "ahmadk",
  bio: "أبني تجارب رقمية أوضح وأكثر أمانًا.",
  avatarColor: "#0F172A",
};

const starterPrivacy: PrivacyPreferences = { readReceipts: true, lastSeen: "contacts", profilePhoto: "everyone" };

type NexaContextValue = {
  profile: Profile;
  contacts: Participant[];
  conversations: Conversation[];
  messages: ChatMessage[];
  privacy: PrivacyPreferences;
  isReady: boolean;
  getConversationTitle: (conversation: Conversation) => string;
  getParticipant: (id: string) => Participant | Profile | undefined;
  getMessages: (conversationId: string) => ChatMessage[];
  startDirectConversation: (participantId: string) => string;
  createGroup: (title: string, memberIds: string[]) => string;
  sendMessage: (conversationId: string, text: string, replyTo?: string) => void;
  sendAttachment: (conversationId: string, attachment: LocalAttachment) => void;
  editMessage: (messageId: string, text: string) => void;
  deleteMessage: (messageId: string) => void;
  markRead: (conversationId: string) => void;
  toggleMute: (conversationId: string) => void;
  updateProfile: (input: Pick<Profile, "name" | "username" | "bio">) => void;
  updatePrivacy: (input: Partial<PrivacyPreferences>) => void;
};

const NexaContext = createContext<NexaContextValue | null>(null);

function buildConversationId() {
  return `group-${Date.now()}`;
}

export function relativeTime(value: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "الآن";
  if (minutes < 60) return `منذ ${minutes} د`;
  if (minutes < 24 * 60) return `منذ ${Math.floor(minutes / 60)} س`;
  return "أمس";
}

export function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat("ar", { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function NexaProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState(starterProfile);
  const [conversations, setConversations] = useState(starterConversations);
  const [messages, setMessages] = useState(starterMessages);
  const [privacy, setPrivacy] = useState(starterPrivacy);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw || !active) return;
        const saved = JSON.parse(raw) as Partial<{
          profile: Profile;
          conversations: Conversation[];
          messages: ChatMessage[];
          privacy: PrivacyPreferences;
        }>;
        if (saved.profile) setProfile(saved.profile);
        if (saved.conversations) setConversations(saved.conversations);
        if (saved.messages) setMessages(saved.messages);
        if (saved.privacy) setPrivacy(saved.privacy);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ profile, conversations, messages, privacy })).catch(() => undefined);
  }, [conversations, isReady, messages, privacy, profile]);

  const getParticipant = useCallback((id: string) => {
    if (id === CURRENT_USER_ID) return profile;
    return contacts.find((participant) => participant.id === id);
  }, [profile]);

  const getConversationTitle = useCallback((conversation: Conversation) => {
    if (conversation.kind === "group") return conversation.title ?? "مجموعة جديدة";
    const otherId = conversation.participantIds.find((id) => id !== CURRENT_USER_ID);
    return otherId ? getParticipant(otherId)?.name ?? "مستخدم Nexa" : "محادثة خاصة";
  }, [getParticipant]);

  const getMessages = useCallback((conversationId: string) => (
    messages.filter((message) => message.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  ), [messages]);

  const moveConversationToTop = useCallback((conversationId: string, updatedAt: string) => {
    setConversations((current) => current
      .map((conversation) => conversation.id === conversationId ? { ...conversation, updatedAt } : conversation)
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
  }, []);

  const startDirectConversation = useCallback((participantId: string) => {
    const existing = conversations.find((conversation) => conversation.kind === "private" && conversation.participantIds.includes(participantId));
    if (existing) return existing.id;
    const createdAt = new Date().toISOString();
    const id = `direct-${participantId}`;
    const participant = contacts.find((item) => item.id === participantId);
    setConversations((current) => [{
      id,
      kind: "private",
      participantIds: [CURRENT_USER_ID, participantId],
      avatarColor: participant?.avatarColor ?? "#64748B",
      updatedAt: createdAt,
      isMuted: false,
      unreadCount: 0,
    }, ...current]);
    return id;
  }, [conversations]);

  const createGroup = useCallback((title: string, memberIds: string[]) => {
    const id = buildConversationId();
    const createdAt = new Date().toISOString();
    setConversations((current) => [{
      id,
      kind: "group",
      title: title.trim(),
      participantIds: [CURRENT_USER_ID, ...memberIds],
      avatarColor: "#2563EB",
      updatedAt: createdAt,
      isMuted: false,
      unreadCount: 0,
    }, ...current]);
    setMessages((current) => [...current, {
      id: `system-${Date.now()}`,
      conversationId: id,
      senderId: CURRENT_USER_ID,
      text: `تم إنشاء مجموعة «${title.trim()}».`,
      createdAt,
      state: "read",
    }]);
    return id;
  }, []);

  const sendMessage = useCallback((conversationId: string, text: string, replyTo?: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const createdAt = new Date().toISOString();
    setMessages((current) => [...current, {
      id: `message-${Date.now()}`,
      conversationId,
      senderId: CURRENT_USER_ID,
      text: cleaned,
      createdAt,
      state: "sent",
      replyTo,
    }]);
    moveConversationToTop(conversationId, createdAt);
  }, [moveConversationToTop]);

  const sendAttachment = useCallback((conversationId: string, attachment: LocalAttachment) => {
    const createdAt = new Date().toISOString();
    const label = attachment.kind === "image" ? "صورة" : attachment.kind === "video" ? "فيديو" : attachment.kind === "audio" ? "رسالة صوتية" : attachment.name;
    setMessages((current) => [...current, {
      id: `attachment-${Date.now()}`,
      conversationId,
      senderId: CURRENT_USER_ID,
      text: label,
      createdAt,
      state: "sent",
      attachment,
    }]);
    moveConversationToTop(conversationId, createdAt);
  }, [moveConversationToTop]);

  const editMessage = useCallback((messageId: string, text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    setMessages((current) => current.map((message) => message.id === messageId ? { ...message, text: cleaned, edited: true } : message));
  }, []);

  const deleteMessage = useCallback((messageId: string) => {
    setMessages((current) => current.filter((message) => message.id !== messageId));
  }, []);

  const markRead = useCallback((conversationId: string) => {
    setConversations((current) => current.map((conversation) => conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation));
  }, []);

  const toggleMute = useCallback((conversationId: string) => {
    setConversations((current) => current.map((conversation) => conversation.id === conversationId ? { ...conversation, isMuted: !conversation.isMuted } : conversation));
  }, []);

  const updateProfile = useCallback((input: Pick<Profile, "name" | "username" | "bio">) => setProfile((current) => ({ ...current, ...input })), []);
  const updatePrivacy = useCallback((input: Partial<PrivacyPreferences>) => setPrivacy((current) => ({ ...current, ...input })), []);

  const value = useMemo<NexaContextValue>(() => ({
    profile,
    contacts,
    conversations,
    messages,
    privacy,
    isReady,
    getConversationTitle,
    getParticipant,
    getMessages,
    startDirectConversation,
    createGroup,
    sendMessage,
    sendAttachment,
    editMessage,
    deleteMessage,
    markRead,
    toggleMute,
    updateProfile,
    updatePrivacy,
  }), [conversations, createGroup, deleteMessage, editMessage, getConversationTitle, getMessages, getParticipant, isReady, markRead, messages, privacy, profile, sendAttachment, sendMessage, startDirectConversation, toggleMute, updatePrivacy, updateProfile]);

  return <NexaContext.Provider value={value}>{children}</NexaContext.Provider>;
}

export function useNexa() {
  const context = useContext(NexaContext);
  if (!context) throw new Error("useNexa must be used within NexaProvider");
  return context;
}

export const nexaUserId = CURRENT_USER_ID;
