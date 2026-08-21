import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, IconButton, nexaColors, Notice, SectionLabel } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { ConnectionBadge, LoadingPulse } from "@/components/realtime-feedback";
import { relativeTime, useNexa, type Conversation } from "@/lib/nexa-store";
import { useRealtime } from "@/lib/realtime";

function ConversationRow({ conversation }: { conversation: Conversation }) {
  const { getConversationTitle, getParticipant, toggleMute, profile } = useNexa();
  const title = getConversationTitle(conversation);
  const otherId = conversation.participantIds.find((id) => id !== profile.id);
  const other = otherId ? getParticipant(otherId) : undefined;
  const preview = conversation.lastPreview;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`فتح محادثة ${title}`}
      onPress={() => router.push(`/chat/${conversation.id}` as Href)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Avatar name={title} color={conversation.avatarColor} online={conversation.kind === "private" && !!other && "presence" in other && other.presence === "online"} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text numberOfLines={1} style={[styles.title, conversation.unreadCount > 0 && styles.titleUnread]}>{title}</Text>
          <Text style={[styles.time, conversation.unreadCount > 0 && styles.timeUnread]}>{relativeTime(conversation.updatedAt)}</Text>
        </View>
        <View style={styles.rowBottom}>
          <Text numberOfLines={1} style={[styles.preview, conversation.unreadCount > 0 && styles.previewUnread]}>{preview}</Text>
          {conversation.unreadCount > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{conversation.unreadCount}</Text></View> : conversation.isMuted ? <Pressable onPress={(event) => { event.stopPropagation(); toggleMute(conversation.id); }} style={styles.muteHit}><MaterialIcons name="notifications-off" size={17} color={nexaColors.slate} /></Pressable> : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function ChatsScreen() {
  const { conversations, isReady, isAuthenticated, beginLogin } = useNexa();
  const { connectionStatus } = useRealtime();
  const [query, setQuery] = useState("");
  const insets = useSafeAreaInsets();
  const filtered = useMemo(() => conversations.filter((conversation) => conversation.title?.includes(query.trim()) || !query.trim()), [conversations, query]);

  if (!isReady) return <ScreenContainer><View style={styles.loading}><LoadingPulse label="يتم تجهيز محادثاتك…" /></View></ScreenContainer>;

  if (!isAuthenticated) return <ScreenContainer><View style={styles.signIn}><MaterialIcons name="lock-outline" size={46} color={nexaColors.blue} /><Text style={styles.signInTitle}>ابدأ محادثاتك الخاصة</Text><Text style={styles.signInText}>سجّل الدخول لعرض حسابك ومحادثاتك المحفوظة بأمان.</Text><Pressable onPress={() => void beginLogin()} style={({ pressed }) => [styles.signInButton, pressed && styles.fabPressed]} accessibilityRole="button"><Text style={styles.signInButtonText}>تسجيل الدخول</Text></Pressable></View></ScreenContainer>;

  return (
    <ScreenContainer edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <View><Text style={styles.eyebrow}>NEXA CHAT</Text><Text style={styles.heading}>المحادثات</Text><ConnectionBadge status={connectionStatus} /></View>
        <View style={styles.headerActions}>
          <IconButton icon="edit-square" label="بدء محادثة" onPress={() => router.push("/new-chat" as Href)} color={nexaColors.blue} />
          <IconButton icon="more-horiz" label="خيارات المحادثات" onPress={() => router.push("/settings" as Href)} />
        </View>
      </View>
      <View style={styles.searchWrap}>
        <MaterialIcons name="search" size={20} color={nexaColors.slate} />
        <TextInput value={query} onChangeText={setQuery} placeholder="ابحث في محادثاتك" placeholderTextColor="#94A3B8" style={styles.search} textAlign="right" returnKeyType="search" />
      </View>
      <Notice icon="verified-user">تُعرض المحادثات من حسابك المتصل. لا تُرسل الرسائل المشفرة كنص صريح إلى الخادم.</Notice>
      <SectionLabel>كل المحادثات</SectionLabel>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ConversationRow conversation={item} />}
        contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<View style={styles.empty}><MaterialIcons name="forum" size={42} color="#94A3B8" /><Text style={styles.emptyTitle}>لا توجد نتائج</Text><Text style={styles.emptyText}>جرّب اسمًا آخر أو ابدأ محادثة جديدة.</Text></View>}
      />
      <Pressable onPress={() => router.push("/new-chat" as Href)} style={({ pressed }) => [styles.fab, { bottom: 22 + insets.bottom }, pressed && styles.fabPressed]} accessibilityRole="button" accessibilityLabel="بدء محادثة جديدة">
        <MaterialIcons name="edit" size={22} color="#FFFFFF" /><Text style={styles.fabText}>محادثة جديدة</Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { color: nexaColors.blue, fontSize: 11, fontWeight: "900", letterSpacing: 1.3, textAlign: "right" },
  heading: { color: nexaColors.navy, fontSize: 30, lineHeight: 37, fontWeight: "800", textAlign: "right" },
  headerActions: { flexDirection: "row", gap: 2 },
  searchWrap: { height: 46, flexDirection: "row-reverse", alignItems: "center", gap: 9, marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 13, borderRadius: 15, borderWidth: 1, borderColor: nexaColors.border, backgroundColor: "#F8FAFC" },
  search: { flex: 1, height: "100%", color: nexaColors.ink, fontSize: 15 },
  list: { paddingTop: 4 },
  row: { minHeight: 74, paddingHorizontal: 20, paddingVertical: 10, flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  rowPressed: { backgroundColor: "#F8FAFC", opacity: 0.9 },
  rowBody: { flex: 1, gap: 5, minWidth: 0 },
  rowTop: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 },
  title: { flex: 1, color: nexaColors.ink, fontSize: 16, fontWeight: "700", textAlign: "right" },
  titleUnread: { fontWeight: "900" },
  time: { color: "#94A3B8", fontSize: 11, fontWeight: "600" },
  timeUnread: { color: nexaColors.blue },
  rowBottom: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  preview: { flex: 1, color: nexaColors.slate, fontSize: 13, textAlign: "right" },
  previewUnread: { color: "#475569", fontWeight: "700" },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: nexaColors.blue },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  muteHit: { padding: 4 },
  fab: { position: "absolute", right: 20, height: 50, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 25, backgroundColor: nexaColors.blue, shadowColor: "#1E3A8A", shadowOpacity: 0.23, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  fabPressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  fabText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: nexaColors.slate, fontSize: 14 },
  signIn: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 34, gap: 12 },
  signInTitle: { color: nexaColors.navy, fontSize: 22, fontWeight: "800", textAlign: "center" },
  signInText: { color: nexaColors.slate, fontSize: 14, lineHeight: 22, textAlign: "center" },
  signInButton: { marginTop: 8, minWidth: 155, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24, backgroundColor: nexaColors.blue },
  signInButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  empty: { alignItems: "center", paddingTop: 64, gap: 8 },
  emptyTitle: { color: nexaColors.ink, fontSize: 17, fontWeight: "800" },
  emptyText: { color: nexaColors.slate, fontSize: 13 },
});
