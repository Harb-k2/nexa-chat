import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { IconButton, nexaColors, Notice, SectionLabel } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa, type PrivacyPreferences } from "@/lib/nexa-store";

const visibilityOptions: { value: PrivacyPreferences["lastSeen"]; label: string }[] = [{ value: "everyone", label: "الجميع" }, { value: "contacts", label: "جهات اتصالي" }, { value: "nobody", label: "لا أحد" }];

export default function PrivacyScreen() {
  const { privacy, updatePrivacy } = useNexa();
  return <ScreenContainer edges={["top", "left", "right", "bottom"]}><View style={styles.header}><IconButton icon="arrow-forward" label="رجوع" onPress={() => router.back()} /><Text style={styles.headerTitle}>الخصوصية والأمان</Text><View style={styles.placeholder} /></View><Notice icon="lock-outline">تُحفظ تفضيلات الخصوصية في معاينتك المحلية الآن، وتُطبق على حسابك عند ربط الخدمة.</Notice><SectionLabel>الظهور</SectionLabel><OptionGroup title="من يمكنه رؤية آخر ظهور؟" value={privacy.lastSeen} onChange={(value) => updatePrivacy({ lastSeen: value })} /><OptionGroup title="من يمكنه رؤية صورتي؟" value={privacy.profilePhoto} onChange={(value) => updatePrivacy({ profilePhoto: value })} /><SectionLabel>الرسائل</SectionLabel><View style={styles.switchRow}><View style={styles.switchBody}><Text style={styles.switchTitle}>إيصالات القراءة</Text><Text style={styles.switchSubtitle}>إظهار حالة قراءة الرسائل للطرف الآخر.</Text></View><Switch value={privacy.readReceipts} onValueChange={(readReceipts) => updatePrivacy({ readReceipts })} trackColor={{ false: "#CBD5E1", true: "#93C5FD" }} thumbColor={privacy.readReceipts ? nexaColors.blue : "#FFFFFF"} /></View><SectionLabel>حسابك</SectionLabel><Pressable onPress={() => router.push("/settings" as Href)} style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="إدارة الحظر والجلسات"><View style={styles.linkIcon}><MaterialIcons name="block" size={20} color={nexaColors.red} /></View><View style={styles.linkBody}><Text style={styles.linkTitle}>الحسابات المحظورة والجلسات</Text><Text style={styles.linkSubtitle}>تتوفر إدارة الجلسات والأجهزة في النسخة المتصلة.</Text></View><MaterialIcons name="chevron-left" size={24} color="#94A3B8" /></Pressable></ScreenContainer>;
}

function OptionGroup({ title, value, onChange }: { title: string; value: PrivacyPreferences["lastSeen"]; onChange: (value: PrivacyPreferences["lastSeen"]) => void }) {
  return <View style={styles.optionGroup}><Text style={styles.optionTitle}>{title}</Text><View style={styles.options}>{visibilityOptions.map((option) => <Pressable key={option.value} onPress={() => onChange(option.value)} style={({ pressed }) => [styles.option, value === option.value && styles.optionSelected, pressed && styles.pressed]} accessibilityRole="radio" accessibilityState={{ selected: value === option.value }}><View style={[styles.radio, value === option.value && styles.radioSelected]}>{value === option.value ? <View style={styles.radioDot} /> : null}</View><Text style={[styles.optionText, value === option.value && styles.optionTextSelected]}>{option.label}</Text></Pressable>)}</View></View>;
}

const styles = StyleSheet.create({
  header: { height: 64, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  headerTitle: { color: nexaColors.ink, fontSize: 17, fontWeight: "800" },
  placeholder: { width: 40 },
  optionGroup: { marginHorizontal: 20, marginBottom: 16, padding: 14, borderRadius: 17, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
  optionTitle: { color: nexaColors.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  options: { marginTop: 12, gap: 7 },
  option: { minHeight: 40, paddingHorizontal: 11, flexDirection: "row-reverse", alignItems: "center", gap: 10, borderRadius: 11 },
  optionSelected: { backgroundColor: "#EFF6FF" },
  radio: { width: 18, height: 18, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1.5, borderColor: "#94A3B8" },
  radioSelected: { borderColor: nexaColors.blue },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: nexaColors.blue },
  optionText: { color: nexaColors.ink, fontSize: 13 },
  optionTextSelected: { color: "#1E40AF", fontWeight: "800" },
  switchRow: { minHeight: 77, marginHorizontal: 20, paddingHorizontal: 14, flexDirection: "row-reverse", gap: 13, alignItems: "center", borderRadius: 17, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
  switchBody: { flex: 1 },
  switchTitle: { color: nexaColors.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  switchSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 4, textAlign: "right" },
  linkRow: { minHeight: 73, marginHorizontal: 20, paddingHorizontal: 13, flexDirection: "row-reverse", alignItems: "center", gap: 11, borderRadius: 17, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" },
  linkIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#FEF2F2" },
  linkBody: { flex: 1 },
  linkTitle: { color: nexaColors.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  linkSubtitle: { color: nexaColors.slate, fontSize: 11, marginTop: 3, textAlign: "right" },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
});
