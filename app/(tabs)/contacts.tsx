import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar, IconButton, nexaColors, Notice } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa } from "@/lib/nexa-store";

export default function ContactsScreen() {
  const { contacts, startDirectConversation } = useNexa();
  return (
    <ScreenContainer>
      <View style={styles.header}><View><Text style={styles.eyebrow}>NEXA DIRECTORY</Text><Text style={styles.heading}>جهات الاتصال</Text></View><IconButton icon="person-add-alt-1" label="بدء محادثة جديدة" onPress={() => router.push("/new-chat" as Href)} color={nexaColors.blue} /></View>
      <Notice icon="alternate-email">ابحث عن الأشخاص ومشاركتهم باسم المستخدم؛ لا يظهر رقم هاتفك للآخرين.</Notice>
      <FlatList data={contacts} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} renderItem={({ item }) => <Pressable onPress={() => void startDirectConversation(item.id).then((id) => router.push(`/chat/${id}` as Href))} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`بدء محادثة مع ${item.name}`}><Avatar name={item.name} color={item.avatarColor} online={item.presence === "online"} /><View style={styles.body}><View style={styles.nameLine}><Text style={styles.name}>{item.name}</Text>{item.presence === "online" ? <Text style={styles.online}>متصل</Text> : null}</View><Text style={styles.username}>@{item.username}</Text></View><MaterialIcons name="chevron-left" size={25} color="#94A3B8" /></Pressable>} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { color: nexaColors.blue, fontSize: 11, fontWeight: "900", letterSpacing: 1.3, textAlign: "right" },
  heading: { color: nexaColors.navy, fontSize: 30, lineHeight: 37, fontWeight: "800", textAlign: "right" },
  list: { paddingTop: 14, paddingBottom: 22 },
  row: { minHeight: 73, paddingHorizontal: 20, flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  body: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: "row-reverse", gap: 8, alignItems: "center" },
  name: { color: nexaColors.ink, fontSize: 16, fontWeight: "700", textAlign: "right" },
  online: { color: nexaColors.green, fontSize: 10, fontWeight: "800" },
  username: { color: nexaColors.slate, fontSize: 12, marginTop: 3, textAlign: "right" },
  pressed: { backgroundColor: "#F8FAFC", opacity: 0.9 },
});
