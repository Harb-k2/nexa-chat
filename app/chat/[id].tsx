import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, IconButton, nexaColors } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { formatMessageTime, nexaUserId, useNexa, type ChatMessage, type LocalAttachment } from "@/lib/nexa-store";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { conversations, getConversationTitle, getParticipant, getMessages, markRead, sendMessage, sendAttachment, editMessage, deleteMessage, toggleMute } = useNexa();
  const conversation = conversations.find((item) => item.id === id);
  const messages = useMemo(() => id ? getMessages(id) : [], [getMessages, id]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const insets = useSafeAreaInsets();
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  useEffect(() => { if (id) markRead(id); }, [id, markRead]);

  if (!conversation || !id) {
    return <ScreenContainer><View style={styles.missing}><MaterialIcons name="chat-bubble-outline" size={42} color="#94A3B8" /><Text style={styles.missingTitle}>المحادثة غير متاحة</Text><Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backButtonText}>العودة للمحادثات</Text></Pressable></View></ScreenContainer>;
  }

  const title = getConversationTitle(conversation);
  const otherId = conversation.participantIds.find((memberId) => memberId !== nexaUserId);
  const other = otherId ? getParticipant(otherId) : undefined;
  const online = !!other && "presence" in other && other.presence === "online";
  const subtitle = conversation.kind === "group" ? `${conversation.participantIds.length} أعضاء` : online ? "متصل الآن" : other && "lastSeen" in other ? other.lastSeen : "آخر ظهور غير متاح";

  const handleSend = () => {
    if (!draft.trim()) return;
    if (editing) {
      editMessage(editing.id, draft);
      setEditing(null);
    } else {
      sendMessage(id, draft, replyTo?.id);
      setReplyTo(null);
    }
    setDraft("");
  };

  const handleLongPress = (message: ChatMessage) => {
    const ownMessage = message.senderId === nexaUserId;
    Alert.alert("إدارة الرسالة", "اختر الإجراء المناسب.", [
      { text: "رد", onPress: () => { setReplyTo(message); setEditing(null); } },
      ...(ownMessage ? [{ text: "تعديل", onPress: () => { setEditing(message); setReplyTo(null); setDraft(message.text); } }] : []),
      ...(ownMessage ? [{ text: "حذف", style: "destructive" as const, onPress: () => deleteMessage(message.id) }] : []),
      { text: "إلغاء", style: "cancel" },
    ]);
  };

  const attachMedia = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.All, quality: 0.86 });
      if (result.canceled) return;
      const asset = result.assets[0];
      const kind: LocalAttachment["kind"] = asset.type === "video" ? "video" : "image";
      sendAttachment(id, {
        id: `media-${Date.now()}`,
        kind,
        uri: asset.uri,
        name: asset.fileName ?? (kind === "image" ? "صورة" : "فيديو"),
        mimeType: asset.mimeType ?? (kind === "image" ? "image/jpeg" : "video/mp4"),
        sizeBytes: asset.fileSize ?? undefined,
      });
    } catch {
      Alert.alert("تعذر إضافة الوسائط", "تحقق من أذونات الصور أو حاول مرة أخرى.");
    }
  };

  const attachDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: "*/*" });
      if (result.canceled) return;
      const asset = result.assets[0];
      sendAttachment(id, {
        id: `file-${Date.now()}`,
        kind: "file",
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? "application/octet-stream",
        sizeBytes: asset.size ?? undefined,
      });
    } catch {
      Alert.alert("تعذر إضافة الملف", "لم نتمكن من قراءة الملف المحدد. حاول مرة أخرى.");
    }
  };

  const toggleRecording = async () => {
    try {
      if (recorderState.isRecording) {
        await audioRecorder.stop();
        if (audioRecorder.uri) {
          sendAttachment(id, { id: `audio-${Date.now()}`, kind: "audio", uri: audioRecorder.uri, name: "رسالة صوتية", mimeType: "audio/m4a" });
        }
        return;
      }
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("نحتاج إذن الميكروفون", "فعّل إذن الميكروفون لتسجيل رسالة صوتية.");
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
    } catch {
      Alert.alert("تعذر بدء التسجيل", "تحقق من إذن الميكروفون وحاول مرة أخرى.");
    }
  };

  const showAttachmentMenu = () => Alert.alert("إضافة إلى الرسالة", "اختر نوع المرفق.", [
    { text: "صورة أو فيديو", onPress: () => void attachMedia() },
    { text: "ملف", onPress: () => void attachDocument() },
    { text: "رسالة صوتية", onPress: () => void toggleRecording() },
    { text: "إلغاء", style: "cancel" },
  ]);

  return (
    <ScreenContainer edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
        <View style={styles.header}>
          <IconButton icon="arrow-forward" label="العودة" onPress={() => router.back()} />
          <Pressable onPress={() => Alert.alert(title, conversation.kind === "group" ? "تتوفر إدارة الأعضاء في النسخة المتصلة." : subtitle)} style={styles.identity}>
            <Avatar name={title} color={conversation.avatarColor} size={38} online={online} />
            <View style={styles.identityText}><Text numberOfLines={1} style={styles.chatTitle}>{title}</Text><Text numberOfLines={1} style={[styles.chatSubtitle, online && styles.online]}>{subtitle}</Text></View>
          </Pressable>
          <IconButton icon={conversation.isMuted ? "notifications-off" : "more-vert"} label={conversation.isMuted ? "إلغاء كتم المحادثة" : "خيارات المحادثة"} onPress={() => toggleMute(id)} color={conversation.isMuted ? nexaColors.slate : nexaColors.ink} />
        </View>
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageBubble message={item} reply={item.replyTo ? messages.find((message) => message.id === item.replyTo) : undefined} onLongPress={() => handleLongPress(item)} />}
          contentContainerStyle={styles.messages}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={<View style={styles.encryption}><MaterialIcons name="lock-outline" size={15} color="#64748B" /><Text style={styles.encryptionText}>تعمل المحادثة في وضع العرض المحلي الآمن. ستصل المزامنة والتشفير الطرفي في إعداد الإنتاج.</Text></View>}
        />
        {(replyTo || editing || recorderState.isRecording) ? <View style={styles.composerContext}><View style={[styles.contextLine, recorderState.isRecording && styles.recordingLine]} /><View style={styles.contextBody}><Text style={[styles.contextTitle, recorderState.isRecording && styles.recordingTitle]}>{recorderState.isRecording ? "جاري تسجيل رسالة صوتية" : editing ? "تعديل الرسالة" : "رد على رسالة"}</Text><Text numberOfLines={1} style={styles.contextText}>{recorderState.isRecording ? "اضغط رمز الميكروفون للحفظ والإرسال." : (editing ?? replyTo)?.text}</Text></View><IconButton icon={recorderState.isRecording ? "stop-circle" : "close"} label={recorderState.isRecording ? "إيقاف التسجيل وإرسال الرسالة الصوتية" : "إلغاء"} onPress={() => { if (recorderState.isRecording) { void toggleRecording(); } else { setReplyTo(null); setEditing(null); setDraft(""); } }} color={recorderState.isRecording ? nexaColors.red : nexaColors.ink} /></View> : null}
        <View style={[styles.composer, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <Pressable onPress={showAttachmentMenu} style={({ pressed }) => [styles.attach, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="إضافة مرفق"><MaterialIcons name="attach-file" size={23} color={nexaColors.slate} /></Pressable>
          <TextInput value={draft} onChangeText={setDraft} placeholder="اكتب رسالة" placeholderTextColor="#94A3B8" style={styles.input} textAlign="right" multiline maxLength={4000} returnKeyType="send" onSubmitEditing={handleSend} />
          <Pressable disabled={!draft.trim() && !recorderState.isRecording} onPress={draft.trim() ? handleSend : () => void toggleRecording()} style={({ pressed }) => [styles.send, !draft.trim() && !recorderState.isRecording && styles.sendDisabled, recorderState.isRecording && styles.recordingSend, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={recorderState.isRecording ? "إيقاف التسجيل وإرسال الرسالة الصوتية" : editing ? "حفظ التعديل" : draft.trim() ? "إرسال الرسالة" : "تسجيل رسالة صوتية"}><MaterialIcons name={recorderState.isRecording ? "stop" : editing ? "check" : draft.trim() ? "send" : "mic-none"} size={20} color="#FFFFFF" /></Pressable>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

function MessageBubble({ message, reply, onLongPress }: { message: ChatMessage; reply?: ChatMessage; onLongPress: () => void }) {
  const { getParticipant } = useNexa();
  const isMine = message.senderId === nexaUserId;
  const sender = getParticipant(message.senderId);
  return (
    <View style={[styles.messageRow, isMine ? styles.mineRow : styles.theirRow]}>
      <Pressable onLongPress={onLongPress} delayLongPress={300} style={({ pressed }) => [styles.bubble, isMine ? styles.mineBubble : styles.theirBubble, pressed && styles.pressed]}>
        {!isMine ? <Text style={styles.senderName}>{sender?.name ?? "مستخدم Nexa"}</Text> : null}
        {reply ? <View style={[styles.reply, isMine ? styles.replyMine : styles.replyTheir]}><Text numberOfLines={1} style={styles.replyName}>{getParticipant(reply.senderId)?.name ?? "رسالة"}</Text><Text numberOfLines={1} style={styles.replyText}>{reply.text}</Text></View> : null}
        {message.attachment ? <AttachmentPreview attachment={message.attachment} mine={isMine} /> : null}
        <Text style={[styles.messageText, isMine && styles.mineText]}>{message.text}</Text>
        <View style={styles.messageMeta}><Text style={styles.messageTime}>{formatMessageTime(message.createdAt)}</Text>{message.edited ? <Text style={styles.edited}>معدلة</Text> : null}{isMine ? <MaterialIcons name={message.state === "read" ? "done-all" : "done"} size={16} color={message.state === "read" ? nexaColors.blue : "#64748B"} /> : null}</View>
      </Pressable>
    </View>
  );
}

function AttachmentPreview({ attachment, mine }: { attachment: LocalAttachment; mine: boolean }) {
  if (attachment.kind === "image") return <Image source={{ uri: attachment.uri }} style={styles.imageAttachment} resizeMode="cover" accessibilityLabel={`صورة مرفقة: ${attachment.name}`} />;
  const icon = attachment.kind === "video" ? "play-circle-outline" : attachment.kind === "audio" ? "graphic-eq" : "description";
  const title = attachment.kind === "audio" ? "رسالة صوتية" : attachment.name;
  return <View style={[styles.fileAttachment, mine && styles.fileAttachmentMine]}><View style={[styles.fileIcon, mine && styles.fileIconMine]}><MaterialIcons name={icon} size={22} color={mine ? "#1D4ED8" : nexaColors.blue} /></View><View style={styles.fileCopy}><Text numberOfLines={1} style={styles.fileTitle}>{title}</Text><Text style={styles.fileMeta}>{attachment.kind === "audio" ? "تسجيل صوتي" : attachment.mimeType}</Text></View></View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { minHeight: 64, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", backgroundColor: "#FFFFFF", flexDirection: "row-reverse", alignItems: "center", gap: 4 },
  identity: { flex: 1, minWidth: 0, flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  identityText: { flex: 1, minWidth: 0 },
  chatTitle: { color: nexaColors.ink, fontSize: 16, fontWeight: "800", textAlign: "right" },
  chatSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 2, textAlign: "right" },
  online: { color: nexaColors.green, fontWeight: "700" },
  messages: { paddingHorizontal: 16, paddingVertical: 12, gap: 5 },
  encryption: { marginVertical: 8, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row-reverse", gap: 7, alignItems: "center", borderRadius: 13, backgroundColor: "#F1F5F9" },
  encryptionText: { color: nexaColors.slate, fontSize: 11, lineHeight: 16, textAlign: "right", flex: 1 },
  messageRow: { width: "100%", marginVertical: 3, flexDirection: "row" },
  mineRow: { justifyContent: "flex-start" },
  theirRow: { justifyContent: "flex-end" },
  bubble: { maxWidth: "82%", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  mineBubble: { backgroundColor: nexaColors.sent, borderBottomLeftRadius: 5 },
  theirBubble: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderBottomRightRadius: 5 },
  senderName: { color: nexaColors.blue, fontSize: 11, fontWeight: "800", marginBottom: 3, textAlign: "right" },
  reply: { borderRadius: 9, borderRightWidth: 3, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 6 },
  replyMine: { backgroundColor: "#BFDBFE", borderRightColor: nexaColors.blue },
  replyTheir: { backgroundColor: "#F1F5F9", borderRightColor: "#94A3B8" },
  replyName: { color: nexaColors.blue, fontSize: 10, fontWeight: "800", textAlign: "right" },
  replyText: { color: nexaColors.slate, fontSize: 11, marginTop: 1, textAlign: "right" },
  messageText: { color: nexaColors.ink, fontSize: 15, lineHeight: 22, textAlign: "right" },
  mineText: { color: "#172554" },
  messageMeta: { marginTop: 5, flexDirection: "row-reverse", gap: 4, alignItems: "center", justifyContent: "flex-start" },
  messageTime: { color: "#64748B", fontSize: 10 },
  edited: { color: "#64748B", fontSize: 9 },
  composerContext: { minHeight: 49, paddingHorizontal: 16, paddingVertical: 6, flexDirection: "row-reverse", alignItems: "center", backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  contextLine: { width: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: nexaColors.blue, marginLeft: 9 },
  recordingLine: { backgroundColor: nexaColors.red },
  contextBody: { flex: 1, minWidth: 0 },
  contextTitle: { color: nexaColors.blue, fontSize: 11, fontWeight: "800", textAlign: "right" },
  recordingTitle: { color: nexaColors.red },
  contextText: { color: nexaColors.slate, fontSize: 12, marginTop: 1, textAlign: "right" },
  composer: { minHeight: 62, paddingTop: 9, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "flex-end", gap: 7, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  attach: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, maxHeight: 105, minHeight: 40, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 20, backgroundColor: "#F1F5F9", color: nexaColors.ink, fontSize: 15 },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: nexaColors.blue, alignItems: "center", justifyContent: "center" },
  sendDisabled: { backgroundColor: "#CBD5E1" },
  recordingSend: { backgroundColor: nexaColors.red },
  imageAttachment: { width: 210, height: 150, marginBottom: 7, borderRadius: 12, backgroundColor: "#E2E8F0" },
  fileAttachment: { marginBottom: 7, minWidth: 185, padding: 9, flexDirection: "row-reverse", gap: 8, alignItems: "center", borderRadius: 12, backgroundColor: "#F1F5F9" },
  fileAttachmentMine: { backgroundColor: "#BFDBFE" },
  fileIcon: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#FFFFFF" },
  fileIconMine: { backgroundColor: "#DBEAFE" },
  fileCopy: { flex: 1, minWidth: 0 },
  fileTitle: { color: nexaColors.ink, fontSize: 12, fontWeight: "800", textAlign: "right" },
  fileMeta: { color: nexaColors.slate, fontSize: 10, marginTop: 2, textAlign: "right" },
  pressed: { opacity: 0.68, transform: [{ scale: 0.97 }] },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 32 },
  missingTitle: { color: nexaColors.ink, fontSize: 19, fontWeight: "800" },
  backButton: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 13, backgroundColor: nexaColors.blue },
  backButtonText: { color: "#FFFFFF", fontWeight: "800" },
});
