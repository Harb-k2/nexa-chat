import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, ImageBackground, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, IconButton, nexaColors } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { ConnectionBadge, LoadingPulse } from "@/components/realtime-feedback";
import { decryptAttachmentBytes, decryptEnvelope, encryptAttachmentBytes, encryptForDevices, getOrCreateDeviceIdentity, type DeviceIdentity } from "@/lib/e2ee";
import { formatMessageTime, useNexa, type ChatMessage } from "@/lib/nexa-store";
import { trpc } from "@/lib/trpc";
import { useRealtime } from "@/lib/realtime";
import { WALLPAPER_PRESETS, useChatWallpapers } from "@/lib/chat-wallpapers";
import { useThemeContext } from "@/lib/theme-provider";

type SecureAttachment = { url: string; key: string; nonce: string; name: string; mimeType: string; kind: "image" | "video" | "file" | "audio" };
type ReceiptSummary = { recipientCount: number; deliveredCount: number; readCount: number };
type DisplayMessage = ChatMessage & { secureAttachment?: SecureAttachment; receipt?: ReceiptSummary; expiresAt?: string };
const durationLabels: Record<number, string> = { 0: "إيقاف الرسائل ذاتية الاختفاء", 3600: "ساعة واحدة", 86400: "24 ساعة", 604800: "7 أيام", 2592000: "30 يومًا" };
function expiryLabel(value?: string, now = Date.now()) { if (!value) return null; const seconds = Math.max(0, Math.ceil((new Date(value).getTime() - now) / 1000)); if (seconds <= 0) return "تنتهي الآن"; if (seconds < 3600) return `تختفي خلال ${Math.ceil(seconds / 60)} د`; if (seconds < 86400) return `تختفي خلال ${Math.ceil(seconds / 3600)} س`; return `تختفي خلال ${Math.ceil(seconds / 86400)} ي`; }

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { conversations, profile, getConversationTitle, getParticipant, toggleMute } = useNexa();
  const conversationId = Number(id ?? 0);
  const conversation = conversations.find((item) => item.id === id);
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const insets = useSafeAreaInsets();
  const registerDevice = trpc.e2ee.registerDevice.useMutation();
  const deviceQuery = trpc.e2ee.conversationDevices.useQuery({ conversationId }, { enabled: Boolean(profile.id && conversationId && identity) });
  const messagesQuery = trpc.e2ee.list.useQuery({ conversationId, deviceId: identity?.deviceId ?? "00000000-0000-4000-8000-000000000000" }, { enabled: Boolean(profile.id && conversationId && identity) });
  const sendEncrypted = trpc.e2ee.send.useMutation({ onSuccess: () => void messagesQuery.refetch() });
  const utils = trpc.useUtils();
  const updateConversationReceipts = trpc.conversations.readReceipts.useMutation({ onSuccess: () => void utils.conversations.list.invalidate() });
  const updateDisappearingMessages = trpc.conversations.disappearingMessages.useMutation({ onSuccess: () => void utils.conversations.list.invalidate() });
  const markDelivered = trpc.e2ee.markDelivered.useMutation();
  const markRead = trpc.e2ee.markRead.useMutation();
  const receiptCursor = useRef(0);
  const prepareAttachment = trpc.attachments.prepare.useMutation();
  const { subscribe, sendTyping, connectionStatus, typingUserIds } = useRealtime();
  const { getWallpaper } = useChatWallpapers();
  const { palette } = useThemeContext();

  useEffect(() => {
    let active = true;
    if (!profile.id) return;
    getOrCreateDeviceIdentity(Number(profile.id)).then(async (device) => {
      await registerDevice.mutateAsync({ deviceId: device.deviceId, identityPublicKey: device.publicKey, protocolVersion: device.protocolVersion });
      if (active) setIdentity(device);
    }).catch(() => { if (active) Alert.alert("تعذر تهيئة التشفير", "لم نتمكن من إنشاء هوية التشفير لهذا الجهاز."); });
    return () => { active = false; };
  }, [profile.id, registerDevice]);
  useEffect(() => { if (conversationId) subscribe(conversationId); }, [conversationId, subscribe]);

  const messages = useMemo<DisplayMessage[]>(() => (messagesQuery.data ?? []).map((item) => {
    let text = "رسالة لا يمكن فكها على هذا الجهاز.";
    let secureAttachment: SecureAttachment | undefined;
    try {
      if (identity) {
        const decrypted = decryptEnvelope(item, identity);
        const payload = JSON.parse(decrypted) as { kind?: string; attachment?: SecureAttachment };
        if (payload.kind === "attachment" && payload.attachment) { secureAttachment = payload.attachment; text = `مرفق مشفر: ${payload.attachment.name}`; } else text = decrypted;
      }
    } catch { /* preserve authenticated failure notice */ }
    const receipt: ReceiptSummary = item.receipt;
    return { id: String(item.id), conversationId: String(item.conversationId), senderId: String(item.senderId), text, createdAt: item.createdAt.toISOString(), expiresAt: item.expiresAt?.toISOString(), state: receipt.readCount ? "read" : receipt.deliveredCount ? "delivered" : "sent", replyTo: item.replyToId ? String(item.replyToId) : undefined, edited: Boolean(item.editedAt), secureAttachment, receipt };
  }), [identity, messagesQuery.data]);
  useEffect(() => { const timer = setInterval(() => { setNow(Date.now()); void messagesQuery.refetch(); }, 30_000); return () => clearInterval(timer); }, [messagesQuery]);
  useEffect(() => {
    const incoming = [...(messagesQuery.data ?? [])].reverse().find((message) => message.senderId !== Number(profile.id));
    if (!incoming || incoming.id <= receiptCursor.current) return;
    receiptCursor.current = incoming.id;
    void markDelivered.mutateAsync({ conversationId, messageId: incoming.id }).then(() => markRead.mutateAsync({ conversationId, messageId: incoming.id }));
  }, [conversationId, markDelivered, markRead, messagesQuery.data, profile.id]);

  if (!conversation || !id) return <ScreenContainer><View style={styles.missing}><MaterialIcons name="chat-bubble-outline" size={42} color="#94A3B8" /><Text style={styles.missingTitle}>المحادثة غير متاحة</Text><Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backButtonText}>العودة للمحادثات</Text></Pressable></View></ScreenContainer>;
  const title = getConversationTitle(conversation);
  const otherId = conversation.participantIds.find((memberId) => memberId !== profile.id);
  const other = otherId ? getParticipant(otherId) : undefined;
  const online = !!other && "presence" in other && other.presence === "online";
  const subtitle = conversation.kind === "group" ? `${conversation.participantIds.length} أعضاء` : online ? "متصل الآن" : "محادثة مشفرة";
  const receiptSubtitle = conversation.disappearingMessageSeconds ? `رسائل تختفي بعد ${durationLabels[conversation.disappearingMessageSeconds]}` : conversation.readReceiptPreference === "disabled" ? "إيصالات القراءة موقفة لهذه المحادثة" : subtitle;
  const typers = typingUserIds(conversationId).filter((userId) => String(userId) !== profile.id).map((userId) => getParticipant(String(userId))?.name ?? "أحد المشاركين");
  const wallpaper = getWallpaper(String(conversationId));

  const handleSend = async () => {
    if (!draft.trim() || !identity || !deviceQuery.data?.length) return;
    try {
      const envelopes = encryptForDevices(draft.trim(), identity, deviceQuery.data);
      await sendEncrypted.mutateAsync({ conversationId, senderDeviceId: identity.deviceId, type: "text", replyToId: replyTo ? Number(replyTo.id) : null, envelopes });
      setDraft(""); setReplyTo(null);
    } catch { Alert.alert("تعذر إرسال الرسالة", "تحقق من اتصالك ومن مفاتيح أجهزة المشاركين ثم أعد المحاولة."); }
  };
  const handleLongPress = (message: ChatMessage) => Alert.alert("إدارة الرسالة", "يمكنك الرد على الرسائل المشفرة. يُعطّل تعديل النص المشفر في هذه المرحلة.", [
    { text: "رد", onPress: () => setReplyTo(message) },
    { text: "إلغاء", style: "cancel" },
  ]);
  const updateReadReceiptPreference = (preference: "inherit" | "enabled" | "disabled") => void updateConversationReceipts.mutateAsync({ conversationId, preference }).catch(() => Alert.alert("تعذر حفظ الإعداد", "تحقق من الاتصال ثم حاول مرة أخرى."));
  const showConversationOptions = () => Alert.alert("إعدادات المحادثة", "تؤثر هذه الخيارات في هذه المحادثة فقط.", [
    { text: conversation.isMuted ? "تشغيل التنبيهات" : "كتم التنبيهات", onPress: () => void toggleMute(id) },
    { text: conversation.readReceiptPreference === "disabled" ? "تفعيل إيصالات القراءة" : "تعطيل إيصالات القراءة", onPress: () => updateReadReceiptPreference(conversation.readReceiptPreference === "disabled" ? "enabled" : "disabled") },
    ...(conversation.readReceiptPreference !== "inherit" ? [{ text: "استخدام إعداد الخصوصية العام", onPress: () => updateReadReceiptPreference("inherit") }] : []),
    { text: "إلغاء", style: "cancel" },
  ]);
  const showDisappearingOptions = () => Alert.alert("الرسائل ذاتية الاختفاء", "تسري المدة على الرسائل الجديدة فقط، وتبدأ من وقت إرسالها.", [...[0, 3600, 86400, 604800, 2592000].map((seconds) => ({ text: durationLabels[seconds], onPress: () => void updateDisappearingMessages.mutateAsync({ conversationId, seconds: seconds as 0 | 3600 | 86400 | 604800 | 2592000 }).catch(() => Alert.alert("تعذر حفظ المدة", "تحقق من الاتصال ثم حاول مرة أخرى.")) })), { text: "إلغاء", style: "cancel" }]);
  const sendAttachment = async (asset: { uri: string; name: string; mimeType: string; sizeBytes: number; kind: SecureAttachment["kind"] }) => {
    if (!identity || !deviceQuery.data?.length || asset.sizeBytes > 20 * 1024 * 1024) { Alert.alert("تعذر إرسال المرفق", "يلزم توفر مفاتيح الأجهزة وأن يكون الحجم أقل من 20 ميغابايت."); return; }
    try {
      const source = new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());
      const encrypted = encryptAttachmentBytes(source);
      const upload = await prepareAttachment.mutateAsync({ conversationId, sizeBytes: encrypted.ciphertext.byteLength });
      const uploaded = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: new Blob([encrypted.ciphertext as unknown as BlobPart], { type: "application/octet-stream" }) });
      if (!uploaded.ok) throw new Error("upload failed");
      const attachment: SecureAttachment = { url: upload.url, key: encrypted.key, nonce: encrypted.nonce, name: asset.name, mimeType: asset.mimeType, kind: asset.kind };
      const envelopes = encryptForDevices(JSON.stringify({ kind: "attachment", attachment }), identity, deviceQuery.data);
      await sendEncrypted.mutateAsync({ conversationId, senderDeviceId: identity.deviceId, type: asset.kind, replyToId: replyTo ? Number(replyTo.id) : null, envelopes });
      setReplyTo(null);
    } catch { Alert.alert("تعذر إرسال المرفق", "لم يتم رفع أي بيانات قبل تشفيرها محليًا. تحقق من الاتصال وحاول مرة أخرى."); }
  };
  const pickMedia = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.All, quality: 0.86 });
    if (result.canceled) return;
    const asset = result.assets[0];
    await sendAttachment({ uri: asset.uri, name: asset.fileName ?? (asset.type === "video" ? "فيديو" : "صورة"), mimeType: asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/jpeg"), sizeBytes: asset.fileSize ?? 0, kind: asset.type === "video" ? "video" : "image" });
  };
  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: "*/*" });
    if (result.canceled) return;
    const asset = result.assets[0];
    await sendAttachment({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? "application/octet-stream", sizeBytes: asset.size ?? 0, kind: "file" });
  };
  const showAttachmentMenu = () => Alert.alert("مرفق مشفر", "يشفّر Nexa الملف على الجهاز قبل الرفع.", [{ text: "صورة أو فيديو", onPress: () => void pickMedia() }, { text: "ملف", onPress: () => void pickDocument() }, { text: "إلغاء", style: "cancel" }]);
  const openAttachment = async (attachment: SecureAttachment) => {
    try {
      const encrypted = new Uint8Array(await (await fetch(attachment.url)).arrayBuffer());
      const bytes = decryptAttachmentBytes(encrypted, attachment.key, attachment.nonce);
      const file = new File(Paths.cache, `nexa-${Date.now()}-${attachment.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`);
      file.create({ overwrite: true, intermediates: true }); file.write(bytes);
      Alert.alert("تم فك تشفير المرفق", `حُفظ ${attachment.name} مؤقتًا داخل مساحة التطبيق.`);
    } catch { Alert.alert("تعذر فتح المرفق", "فشل التحقق من تشفير المرفق أو تنزيله."); }
  };

  return <ScreenContainer edges={["top", "left", "right", "bottom"]}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.header}>
        <IconButton icon="arrow-forward" label="العودة" onPress={() => router.back()} />
        <View style={styles.identity}><Avatar name={title} color={conversation.avatarColor} size={38} online={online} /><View style={styles.identityText}><Text numberOfLines={1} style={styles.chatTitle}>{title}</Text><Text numberOfLines={1} style={[styles.chatSubtitle, online && styles.online]}>{receiptSubtitle}</Text></View></View>
        <ConnectionBadge status={connectionStatus} compact />
        <IconButton icon={conversation.disappearingMessageSeconds ? "timer" : conversation.isMuted ? "notifications-off" : "more-vert"} label="إعدادات المحادثة" onPress={() => Alert.alert("إعدادات المحادثة", "اختر ما تريد تعديله.", [{ text: "خلفية المحادثة", onPress: () => router.push({ pathname: "/chat-wallpaper", params: { id: String(conversationId) } }) }, { text: "الرسائل ذاتية الاختفاء", onPress: showDisappearingOptions }, { text: "إعدادات الخصوصية", onPress: showConversationOptions }, { text: "إلغاء", style: "cancel" }])} color={conversation.disappearingMessageSeconds ? nexaColors.blue : conversation.isMuted ? nexaColors.slate : nexaColors.ink} />
      </View>
      <ImageBackground source={wallpaper.kind === "image" ? { uri: wallpaper.uri } : undefined} imageStyle={styles.wallpaperImage} style={[styles.messageArea, { backgroundColor: wallpaper.kind === "preset" ? WALLPAPER_PRESETS[wallpaper.id].color : palette.primarySoft }]} resizeMode="cover"><FlatList data={messages} keyExtractor={(item) => item.id} renderItem={({ item }) => <MessageBubble message={item} reply={item.replyTo ? messages.find((row) => row.id === item.replyTo) : undefined} onLongPress={() => handleLongPress(item)} onOpenAttachment={() => item.secureAttachment && void openAttachment(item.secureAttachment)} mine={item.senderId === profile.id} now={now} />} contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false} ListHeaderComponent={<View style={styles.encryption}><MaterialIcons name="lock" size={15} color="#166534" /><Text style={styles.encryptionText}>{identity ? "تُشفّر الرسائل والمرفقات على جهازك وتُرسل كبيانات مشفّرة فقط." : "يتم تجهيز هوية التشفير لهذا الجهاز…"}</Text></View>} ListEmptyComponent={messagesQuery.isLoading ? <View style={styles.empty}><LoadingPulse label="يتم تحميل الرسائل المشفرة…" /></View> : <View style={styles.empty}><Text style={styles.emptyText}>لا توجد رسائل مشفرة بعد.</Text></View>} ListFooterComponent={typers.length ? <View style={styles.typing}><ActivityIndicator size="small" color={nexaColors.blue} /><Text style={styles.typingText}>{typers[0]} {typers.length > 1 ? "وآخرون" : ""} يكتب الآن…</Text></View> : null} /></ImageBackground>
      {replyTo ? <View style={styles.replyBar}><Text numberOfLines={1} style={styles.replyBarText}>رد على: {replyTo.text}</Text><IconButton icon="close" label="إلغاء الرد" onPress={() => setReplyTo(null)} /></View> : null}
      <View style={[styles.composer, { paddingBottom: Math.max(12, insets.bottom) }]}>
        <Pressable onPress={showAttachmentMenu} style={styles.attach} accessibilityRole="button"><MaterialIcons name="attach-file" size={23} color={nexaColors.slate} /></Pressable>
        <TextInput value={draft} onChangeText={(value) => { setDraft(value); sendTyping(conversationId, value.length > 0); }} placeholder={sendEncrypted.isPending ? "يتم تشفير الرسالة…" : identity ? "اكتب رسالة مشفرة" : "يتم تهيئة التشفير…"} placeholderTextColor="#94A3B8" style={styles.input} textAlign="right" multiline maxLength={4000} editable={Boolean(identity) && !sendEncrypted.isPending} returnKeyType="send" onSubmitEditing={() => void handleSend()} />
        <Pressable disabled={!draft.trim() || !identity || sendEncrypted.isPending} onPress={() => void handleSend()} style={({ pressed }) => [styles.send, (!draft.trim() || !identity || sendEncrypted.isPending) && styles.sendDisabled, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={sendEncrypted.isPending ? "يتم تشفير وإرسال الرسالة" : "إرسال الرسالة المشفرة"}>{sendEncrypted.isPending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <MaterialIcons name="send" size={20} color="#FFFFFF" />}</Pressable>
      </View>
    </KeyboardAvoidingView>
  </ScreenContainer>;
}

function MessageBubble({ message, reply, mine, now, onLongPress, onOpenAttachment }: { message: DisplayMessage; reply?: ChatMessage; mine: boolean; now: number; onLongPress: () => void; onOpenAttachment: () => void }) {
  const receipt = message.receipt;
  const status = !receipt || !receipt.recipientCount ? "sent" : receipt.readCount ? "read" : receipt.deliveredCount ? "delivered" : "sent";
  const icon = status === "sent" ? "check" : "done-all";
  const iconColor = status === "read" ? nexaColors.blue : status === "delivered" ? "#16A34A" : "#64748B";
  const receiptLabel = status === "read" ? `قُرئت بواسطة ${receipt?.readCount} من ${receipt?.recipientCount}` : status === "delivered" ? `سُلّمت إلى ${receipt?.deliveredCount} من ${receipt?.recipientCount}` : "أُرسلت بأمان";
  const count = status === "read" ? receipt?.readCount : status === "delivered" ? receipt?.deliveredCount : 0;
  const expiry = expiryLabel(message.expiresAt, now);
  return <View style={[styles.messageRow, mine ? styles.mineRow : styles.theirRow]}><Pressable onLongPress={onLongPress} onPress={message.secureAttachment ? onOpenAttachment : undefined} delayLongPress={300} style={({ pressed }) => [styles.bubble, mine ? styles.mineBubble : styles.theirBubble, pressed && styles.pressed]}>{reply ? <View style={styles.reply}><Text numberOfLines={1} style={styles.replyText}>{reply.text}</Text></View> : null}{message.secureAttachment ? <View style={styles.attachmentLabel}><MaterialIcons name="lock" size={16} color={nexaColors.blue} /><Text style={styles.attachmentLabelText}>اضغط لفك المرفق محليًا</Text></View> : null}<Text style={[styles.messageText, mine && styles.mineText]}>{message.text}</Text><View style={styles.meta}><Text style={styles.time}>{formatMessageTime(message.createdAt)}</Text>{expiry ? <View style={styles.expiry}><MaterialIcons name="timer" size={11} color={nexaColors.slate} /><Text style={styles.expiryText}>{expiry}</Text></View> : null}{mine ? <View style={styles.receipt} accessibilityRole="text" accessibilityLabel={receiptLabel}><MaterialIcons name={icon} size={15} color={iconColor} />{receipt && receipt.recipientCount > 1 ? <Text style={[styles.receiptCount, { color: iconColor }]}>{count}/{receipt.recipientCount}</Text> : null}</View> : null}</View></Pressable></View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, header: { minHeight: 64, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", backgroundColor: "#FFFFFF", flexDirection: "row-reverse", alignItems: "center", gap: 4 }, identity: { flex: 1, minWidth: 0, flexDirection: "row-reverse", alignItems: "center", gap: 10 }, identityText: { flex: 1, minWidth: 0 }, chatTitle: { color: nexaColors.ink, fontSize: 16, fontWeight: "800", textAlign: "right" }, chatSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 2, textAlign: "right" }, online: { color: nexaColors.green, fontWeight: "700" }, messageArea: { flex: 1 }, wallpaperImage: { opacity: 0.22 }, messages: { paddingHorizontal: 16, paddingVertical: 12, gap: 5, flexGrow: 1 }, encryption: { marginVertical: 8, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row-reverse", gap: 7, alignItems: "center", borderRadius: 13, backgroundColor: "#DCFCE7" }, encryptionText: { color: "#166534", fontSize: 11, lineHeight: 16, textAlign: "right", flex: 1 }, typing: { alignSelf: "flex-end", marginTop: 7, paddingHorizontal: 11, paddingVertical: 7, flexDirection: "row-reverse", alignItems: "center", gap: 6, borderRadius: 14, backgroundColor: "#EFF6FF" }, typingText: { color: nexaColors.blue, fontSize: 11, fontWeight: "700" }, messageRow: { width: "100%", marginVertical: 3, flexDirection: "row" }, mineRow: { justifyContent: "flex-start" }, theirRow: { justifyContent: "flex-end" }, bubble: { maxWidth: "82%", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 }, mineBubble: { backgroundColor: nexaColors.sent, borderBottomLeftRadius: 5 }, theirBubble: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderBottomRightRadius: 5 }, reply: { borderRightWidth: 3, borderRightColor: nexaColors.blue, paddingRight: 7, marginBottom: 6 }, replyText: { color: nexaColors.slate, fontSize: 11, textAlign: "right" }, attachmentLabel: { marginBottom: 5, flexDirection: "row-reverse", alignItems: "center", gap: 4 }, attachmentLabelText: { color: nexaColors.blue, fontSize: 10, fontWeight: "700" }, messageText: { color: nexaColors.ink, fontSize: 15, lineHeight: 22, textAlign: "right" }, mineText: { color: "#172554" }, meta: { marginTop: 5, flexDirection: "row-reverse", gap: 4, alignItems: "center" }, time: { color: "#64748B", fontSize: 10 }, expiry: { flexDirection: "row-reverse", alignItems: "center", gap: 2 }, expiryText: { color: nexaColors.slate, fontSize: 9 }, receipt: { flexDirection: "row-reverse", alignItems: "center", gap: 2 }, receiptCount: { fontSize: 9, fontWeight: "800" }, replyBar: { minHeight: 45, paddingHorizontal: 16, flexDirection: "row-reverse", alignItems: "center", backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0" }, replyBarText: { flex: 1, color: nexaColors.slate, fontSize: 12, textAlign: "right" }, composer: { minHeight: 62, paddingTop: 9, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "flex-end", gap: 7, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0" }, attach: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" }, input: { flex: 1, maxHeight: 105, minHeight: 40, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 20, backgroundColor: "#F1F5F9", color: nexaColors.ink, fontSize: 15 }, send: { width: 40, height: 40, borderRadius: 20, backgroundColor: nexaColors.blue, alignItems: "center", justifyContent: "center" }, sendDisabled: { backgroundColor: "#CBD5E1" }, pressed: { opacity: 0.72 }, missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 13 }, missingTitle: { color: nexaColors.ink, fontSize: 18, fontWeight: "800" }, backButton: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 18, backgroundColor: nexaColors.blue }, backButtonText: { color: "#FFFFFF", fontWeight: "800" }, empty: { alignItems: "center", paddingTop: 50 }, emptyText: { color: nexaColors.slate, fontSize: 13 },
});
