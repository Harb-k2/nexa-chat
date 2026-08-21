import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar, nexaColors, Notice } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa } from "@/lib/nexa-store";

export default function CallsScreen() {
  const { contacts, startDirectConversation } = useNexa();
  const selected = contacts.filter((contact) => contact.presence === "online").slice(0, 2);
  return (
    <ScreenContainer>
      <View style={styles.header}><Text style={styles.heading}>المكالمات</Text><View style={styles.newBadge}><MaterialIcons name="lock-outline" size={14} color={nexaColors.blue} /><Text style={styles.badgeText}>قريبًا</Text></View></View>
      <Notice icon="info-outline">ستصل المكالمات الصوتية والمرئية مع حماية الاتصال وخدمة الإشعارات في إصدار لاحق.</Notice>
      <View style={styles.illustration}><View style={styles.phoneCircle}><MaterialIcons name="phone-in-talk" size={40} color={nexaColors.blue} /></View><Text style={styles.title}>لم تبدأ أي مكالمات بعد</Text><Text style={styles.description}>يمكنك فتح محادثة مع أحد المتصلين الآن، ثم تفعيل المكالمة عند اكتمال البنية الآمنة للاتصال.</Text></View>
      <Text style={styles.section}>متاحون للمحادثة الآن</Text>
      {selected.map((contact) => <Pressable key={contact.id} onPress={() => void startDirectConversation(contact.id).then((id) => router.push(`/chat/${id}` as Href))} style={({ pressed }) => [styles.contact, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`فتح محادثة ${contact.name}`}><Avatar name={contact.name} color={contact.avatarColor} online /><View style={styles.contactBody}><Text style={styles.contactName}>{contact.name}</Text><Text style={styles.contactStatus}>متصل الآن</Text></View><MaterialIcons name="chat-bubble-outline" size={21} color={nexaColors.blue} /></Pressable>)}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 17, flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  heading: { color: nexaColors.navy, fontSize: 30, fontWeight: "800" },
  newBadge: { flexDirection: "row-reverse", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12, backgroundColor: "#EFF6FF" },
  badgeText: { color: nexaColors.blue, fontSize: 11, fontWeight: "800" },
  illustration: { paddingHorizontal: 40, paddingTop: 45, alignItems: "center" },
  phoneCircle: { width: 90, height: 90, borderRadius: 45, alignItems: "center", justifyContent: "center", backgroundColor: "#DBEAFE" },
  title: { marginTop: 18, color: nexaColors.ink, fontSize: 18, fontWeight: "800" },
  description: { marginTop: 8, color: nexaColors.slate, fontSize: 13, lineHeight: 21, textAlign: "center" },
  section: { marginTop: 36, paddingHorizontal: 20, color: nexaColors.slate, fontSize: 12, fontWeight: "800", textAlign: "right" },
  contact: { minHeight: 68, paddingHorizontal: 20, flexDirection: "row-reverse", gap: 12, alignItems: "center" },
  contactBody: { flex: 1 },
  contactName: { color: nexaColors.ink, fontSize: 15, fontWeight: "700", textAlign: "right" },
  contactStatus: { color: nexaColors.green, fontSize: 12, marginTop: 3, textAlign: "right" },
  pressed: { opacity: 0.7, backgroundColor: "#F8FAFC" },
});
