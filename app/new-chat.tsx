import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar, IconButton, nexaColors } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa } from "@/lib/nexa-store";
import { trpc } from "@/lib/trpc";

export default function NewChatScreen() {
  const { startDirectConversation, createGroup } = useNexa();
  const [query, setQuery] = useState("");
  const [groupMode, setGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const userSearch = trpc.profile.search.useQuery({ query: query.trim() }, { enabled: query.trim().length >= 1 });
  const filtered = useMemo(() => (userSearch.data ?? []).map((user) => ({
    id: String(user.id), name: user.displayName ?? user.username ?? "مستخدم Nexa", username: user.username ?? "", avatarColor: "#2563EB", presence: user.availability,
  })), [userSearch.data]);

  const openDirect = async (participantId: string) => {
    const id = await startDirectConversation(participantId);
    router.replace(`/chat/${id}` as Href);
  };

  const toggleContact = (participantId: string) => setSelected((current) => current.includes(participantId) ? current.filter((id) => id !== participantId) : [...current, participantId]);
  const create = async () => {
    if (groupTitle.trim().length < 2 || !selected.length) return;
    const id = await createGroup(groupTitle, selected);
    router.replace(`/chat/${id}` as Href);
  };

  return (
    <ScreenContainer edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}><IconButton icon="arrow-forward" label="رجوع" onPress={() => router.back()} /><Text style={styles.headerTitle}>{groupMode ? "مجموعة جديدة" : "محادثة جديدة"}</Text><IconButton icon={groupMode ? "close" : "group-add"} label={groupMode ? "إلغاء إنشاء المجموعة" : "إنشاء مجموعة"} onPress={() => { setGroupMode((value) => !value); setSelected([]); }} color={nexaColors.blue} /></View>
      {groupMode ? <View style={styles.groupIntro}><Text style={styles.introTitle}>أنشئ مساحة لفريقك</Text><Text style={styles.introText}>اختر اسمًا واضحًا ثم أضف عضوًا واحدًا على الأقل.</Text><TextInput value={groupTitle} onChangeText={setGroupTitle} placeholder="اسم المجموعة" placeholderTextColor="#94A3B8" style={styles.groupInput} textAlign="right" maxLength={80} /></View> : null}
      <View style={styles.searchWrap}><MaterialIcons name="search" size={20} color={nexaColors.slate} /><TextInput value={query} onChangeText={setQuery} placeholder="ابحث بالاسم أو @username" placeholderTextColor="#94A3B8" style={styles.search} textAlign="right" returnKeyType="search" /></View>
      <Text style={styles.section}>{groupMode ? `حدد الأعضاء (${selected.length})` : "ابحث عن مستخدم Nexa"}</Text>
      <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} renderItem={({ item }) => {
        const selectedItem = selected.includes(item.id);
        return <Pressable onPress={() => { if (groupMode) toggleContact(item.id); else void openDirect(item.id); }} style={({ pressed }) => [styles.contact, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={groupMode ? `تحديد ${item.name}` : `بدء محادثة مع ${item.name}`}><Avatar name={item.name} color={item.avatarColor} online={item.presence === "online"} /><View style={styles.contactText}><Text style={styles.contactName}>{item.name}</Text><Text style={styles.username}>@{item.username}</Text></View>{groupMode ? <View style={[styles.selection, selectedItem && styles.selected]}>{selectedItem ? <MaterialIcons name="check" size={18} color="#FFFFFF" /> : null}</View> : <MaterialIcons name="chevron-left" size={25} color="#94A3B8" />}</Pressable>;
      }} />
      {groupMode ? <Pressable onPress={() => void create()} disabled={groupTitle.trim().length < 2 || !selected.length} style={({ pressed }) => [styles.create, (groupTitle.trim().length < 2 || !selected.length) && styles.createDisabled, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="إنشاء المجموعة"><Text style={styles.createText}>إنشاء المجموعة</Text><MaterialIcons name="arrow-back" size={20} color="#FFFFFF" /></Pressable> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { height: 64, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  headerTitle: { color: nexaColors.ink, fontSize: 17, fontWeight: "800" },
  groupIntro: { margin: 20, marginBottom: 8, padding: 16, borderRadius: 18, backgroundColor: "#EFF6FF" },
  introTitle: { color: "#1E3A8A", fontSize: 16, fontWeight: "800", textAlign: "right" },
  introText: { color: "#475569", fontSize: 12, marginTop: 4, textAlign: "right" },
  groupInput: { height: 45, marginTop: 12, paddingHorizontal: 13, borderRadius: 12, backgroundColor: "#FFFFFF", color: nexaColors.ink, fontSize: 14 },
  searchWrap: { height: 46, marginHorizontal: 20, marginTop: 14, paddingHorizontal: 13, flexDirection: "row-reverse", gap: 8, alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#F8FAFC" },
  search: { flex: 1, height: "100%", color: nexaColors.ink, fontSize: 14 },
  section: { marginTop: 21, marginHorizontal: 20, color: nexaColors.slate, fontSize: 12, fontWeight: "800", textAlign: "right" },
  list: { paddingTop: 8, paddingBottom: 84 },
  contact: { minHeight: 70, paddingHorizontal: 20, flexDirection: "row-reverse", gap: 12, alignItems: "center" },
  contactText: { flex: 1, minWidth: 0 },
  contactName: { color: nexaColors.ink, fontSize: 15, fontWeight: "700", textAlign: "right" },
  username: { color: nexaColors.slate, fontSize: 12, marginTop: 3, textAlign: "right" },
  selection: { width: 24, height: 24, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1.5, borderColor: "#CBD5E1" },
  selected: { backgroundColor: nexaColors.blue, borderColor: nexaColors.blue },
  create: { position: "absolute", left: 20, right: 20, bottom: 20, height: 52, borderRadius: 16, backgroundColor: nexaColors.blue, flexDirection: "row-reverse", gap: 8, alignItems: "center", justifyContent: "center" },
  createDisabled: { backgroundColor: "#CBD5E1" },
  createText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
});
