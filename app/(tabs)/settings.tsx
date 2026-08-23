import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Avatar, nexaColors, SectionLabel } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { fingerprint, getOrCreateDeviceIdentity, rotateDeviceIdentity, type DeviceIdentity } from "@/lib/e2ee";
import { useNexa } from "@/lib/nexa-store";
import { trpc } from "@/lib/trpc";

function SettingsRow({ icon, title, subtitle, onPress, warning }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; title: string; subtitle?: string; onPress: () => void; warning?: boolean }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={title}><View style={[styles.iconBox, warning && styles.warningBox]}><MaterialIcons name={icon} size={21} color={warning ? nexaColors.red : nexaColors.blue} /></View><View style={styles.rowBody}><Text style={[styles.rowTitle, warning && styles.warningText]}>{title}</Text>{subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}</View><MaterialIcons name="chevron-left" size={24} color="#94A3B8" /></Pressable>;
}

export default function SettingsScreen() {
  const { profile, privacy } = useNexa();
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const devices = trpc.e2ee.myDevices.useQuery(undefined, { enabled: Boolean(profile.id) });
  const revokeDevice = trpc.e2ee.revokeDevice.useMutation();
  const registerDevice = trpc.e2ee.registerDevice.useMutation();
  useEffect(() => { if (profile.id) void getOrCreateDeviceIdentity(Number(profile.id)).then(setIdentity); }, [profile.id]);
  const lastSeenLabel = privacy.lastSeen === "everyone" ? "الجميع" : privacy.lastSeen === "contacts" ? "جهات الاتصال" : "لا أحد";
  const showFingerprints = async () => {
    const rows = await Promise.all((devices.data ?? []).filter((device) => !device.revokedAt).map(async (device) => `• ${device.deviceId === identity?.deviceId ? "هذا الجهاز" : "جهاز مرتبط"}\n${await fingerprint(device.identityPublicKey)}`));
    Alert.alert("بصمات أمان الأجهزة", rows.length ? `${rows.join("\n\n")}\n\nقارن البصمة خارج التطبيق مع مالك الجهاز قبل الوثوق به.` : "لا توجد أجهزة مسجلة بعد.");
  };
  const rotateKey = () => Alert.alert("تدوير مفتاح الجهاز", "سيتوقف المفتاح الحالي ويُنشأ مفتاح جديد. يلزم التحقق من البصمة الجديدة عند جهات الاتصال.", [{ text: "إلغاء", style: "cancel" }, { text: "تدوير المفتاح", style: "destructive", onPress: () => void (async () => {
    if (!profile.id || !identity) return;
    try {
      await revokeDevice.mutateAsync({ deviceId: identity.deviceId });
      const next = await rotateDeviceIdentity(Number(profile.id));
      await registerDevice.mutateAsync({ deviceId: next.deviceId, identityPublicKey: next.publicKey, protocolVersion: next.protocolVersion });
      setIdentity(next); await devices.refetch(); Alert.alert("تم تدوير المفتاح", "سجل Nexa هوية تشفير جديدة لهذا الجهاز.");
    } catch { Alert.alert("تعذر تدوير المفتاح", "تحقق من الاتصال ثم حاول مرة أخرى."); }
  })() }]);
  return <ScreenContainer><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}><Text style={styles.heading}>الإعدادات</Text><Pressable onPress={() => router.push("/profile" as Href)} style={({ pressed }) => [styles.profile, pressed && styles.pressed]} accessibilityRole="button"><Avatar name={profile.name} color={profile.avatarColor} size={58} /><View style={styles.profileBody}><Text style={styles.profileName}>{profile.name}</Text><Text style={styles.profileHandle}>@{profile.username}</Text><Text numberOfLines={1} style={styles.profileBio}>{profile.bio}</Text></View><MaterialIcons name="chevron-left" size={25} color="#94A3B8" /></Pressable><SectionLabel>الحساب</SectionLabel><SettingsRow icon="person-outline" title="الملف الشخصي" subtitle="الاسم، اسم المستخدم، النبذة" onPress={() => router.push("/profile" as Href)} /><SettingsRow icon="security" title="الخصوصية والأمان" subtitle={`آخر ظهور: ${lastSeenLabel}`} onPress={() => router.push("/privacy" as Href)} /><SettingsRow icon="palette" title="المظهر والألوان" subtitle="الثيم، اللون المميز، وحجم الخط" onPress={() => router.push("/appearance" as Href)} /><SectionLabel>تشفير الأجهزة</SectionLabel><SettingsRow icon="verified-user" title="التحقق من بصمات الأجهزة" subtitle="قارن البصمات خارج التطبيق قبل الوثوق بجهاز جديد" onPress={() => void showFingerprints()} /><SettingsRow icon="key" title="تدوير مفتاح هذا الجهاز" subtitle="ينشئ هوية جديدة ويلغي المفتاح الحالي" onPress={rotateKey} warning /><SectionLabel>المراسلة</SectionLabel><SettingsRow icon="notifications-none" title="الإشعارات" subtitle="إدارة التنبيهات والمحادثات المكتومة" onPress={() => router.push("/" as Href)} /><SettingsRow icon="storage" title="البيانات والتخزين" subtitle="إدارة الوسائط وجودة التنزيل" onPress={() => router.push("/" as Href)} /><SectionLabel>حول Nexa</SectionLabel><SettingsRow icon="info-outline" title="عن Nexa Chat" subtitle="نسخة تجريبية 0.1.0" onPress={() => router.push("/" as Href)} /></ScrollView></ScreenContainer>;
}

const styles = StyleSheet.create({ scroll: { paddingBottom: 30 }, heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, color: nexaColors.navy, fontSize: 30, fontWeight: "800", textAlign: "right" }, profile: { minHeight: 90, marginHorizontal: 20, marginBottom: 16, padding: 13, flexDirection: "row-reverse", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" }, profileBody: { flex: 1, minWidth: 0 }, profileName: { color: nexaColors.ink, fontSize: 16, fontWeight: "800", textAlign: "right" }, profileHandle: { color: nexaColors.blue, fontSize: 12, fontWeight: "700", marginTop: 2, textAlign: "right" }, profileBio: { color: nexaColors.slate, fontSize: 11, marginTop: 4, textAlign: "right" }, row: { minHeight: 71, paddingHorizontal: 20, flexDirection: "row-reverse", alignItems: "center", gap: 12 }, iconBox: { width: 39, height: 39, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#EFF6FF" }, warningBox: { backgroundColor: "#FEF2F2" }, rowBody: { flex: 1 }, rowTitle: { color: nexaColors.ink, fontSize: 15, fontWeight: "700", textAlign: "right" }, warningText: { color: nexaColors.red }, rowSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 3, textAlign: "right" }, pressed: { opacity: 0.7, backgroundColor: "#F8FAFC" } });
