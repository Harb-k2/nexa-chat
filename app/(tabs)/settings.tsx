import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Avatar, nexaColors, SectionLabel } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa } from "@/lib/nexa-store";

function SettingsRow({ icon, title, subtitle, onPress, warning }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; title: string; subtitle?: string; onPress: () => void; warning?: boolean }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={title}><View style={[styles.iconBox, warning && styles.warningBox]}><MaterialIcons name={icon} size={21} color={warning ? nexaColors.red : nexaColors.blue} /></View><View style={styles.rowBody}><Text style={[styles.rowTitle, warning && styles.warningText]}>{title}</Text>{subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}</View><MaterialIcons name="chevron-left" size={24} color="#94A3B8" /></Pressable>;
}

export default function SettingsScreen() {
  const { profile, privacy } = useNexa();
  const lastSeenLabel = privacy.lastSeen === "everyone" ? "الجميع" : privacy.lastSeen === "contacts" ? "جهات الاتصال" : "لا أحد";
  return (
    <ScreenContainer><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}><Text style={styles.heading}>الإعدادات</Text><Pressable onPress={() => router.push("/profile" as Href)} style={({ pressed }) => [styles.profile, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="تعديل الملف الشخصي"><Avatar name={profile.name} color={profile.avatarColor} size={58} /><View style={styles.profileBody}><Text style={styles.profileName}>{profile.name}</Text><Text style={styles.profileHandle}>@{profile.username}</Text><Text numberOfLines={1} style={styles.profileBio}>{profile.bio}</Text></View><MaterialIcons name="chevron-left" size={25} color="#94A3B8" /></Pressable><SectionLabel>الحساب</SectionLabel><SettingsRow icon="person-outline" title="الملف الشخصي" subtitle="الاسم، اسم المستخدم، النبذة" onPress={() => router.push("/profile" as Href)} /><SettingsRow icon="security" title="الخصوصية والأمان" subtitle={`آخر ظهور: ${lastSeenLabel}`} onPress={() => router.push("/privacy" as Href)} /><SectionLabel>المراسلة</SectionLabel><SettingsRow icon="notifications-none" title="الإشعارات" subtitle="إدارة التنبيهات والمحادثات المكتومة" onPress={() => router.push("/")} /><SettingsRow icon="storage" title="البيانات والتخزين" subtitle="إدارة الوسائط وجودة التنزيل" onPress={() => router.push("/")} /><SectionLabel>حول Nexa</SectionLabel><SettingsRow icon="info-outline" title="عن Nexa Chat" subtitle="نسخة تجريبية 0.1.0" onPress={() => router.push("/")} /><SettingsRow icon="support-agent" title="المساعدة والملاحظات" subtitle="إرشادات الخصوصية وتواصل الدعم" onPress={() => router.push("/")} /></ScrollView></ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 30 },
  heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, color: nexaColors.navy, fontSize: 30, fontWeight: "800", textAlign: "right" },
  profile: { minHeight: 90, marginHorizontal: 20, marginBottom: 16, padding: 13, flexDirection: "row-reverse", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
  profileBody: { flex: 1, minWidth: 0 },
  profileName: { color: nexaColors.ink, fontSize: 16, fontWeight: "800", textAlign: "right" },
  profileHandle: { color: nexaColors.blue, fontSize: 12, fontWeight: "700", marginTop: 2, textAlign: "right" },
  profileBio: { color: nexaColors.slate, fontSize: 11, marginTop: 4, textAlign: "right" },
  row: { minHeight: 71, paddingHorizontal: 20, flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  iconBox: { width: 39, height: 39, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#EFF6FF" },
  warningBox: { backgroundColor: "#FEF2F2" },
  rowBody: { flex: 1 },
  rowTitle: { color: nexaColors.ink, fontSize: 15, fontWeight: "700", textAlign: "right" },
  warningText: { color: nexaColors.red },
  rowSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 3, textAlign: "right" },
  pressed: { opacity: 0.7, backgroundColor: "#F8FAFC" },
});
