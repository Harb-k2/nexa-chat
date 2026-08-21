import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar, IconButton, nexaColors } from "@/components/nexa-primitives";
import { ScreenContainer } from "@/components/screen-container";
import { useNexa } from "@/lib/nexa-store";

export default function ProfileScreen() {
  const { profile, updateProfile } = useNexa();
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const save = () => {
    const cleanUsername = username.trim().replace(/^@/, "");
    if (name.trim().length < 1 || !/^[a-zA-Z0-9_]{3,32}$/.test(cleanUsername)) {
      Alert.alert("تحقق من البيانات", "اكتب اسمًا، واسم مستخدم من 3–32 حرفًا أو رقمًا أو شرطة سفلية.");
      return;
    }
    updateProfile({ name: name.trim(), username: cleanUsername, bio: bio.trim() });
    router.back();
  };
  return <ScreenContainer edges={["top", "left", "right", "bottom"]}><View style={styles.header}><IconButton icon="arrow-forward" label="رجوع" onPress={() => router.back()} /><Text style={styles.headerTitle}>تعديل الملف الشخصي</Text><Pressable onPress={save} style={({ pressed }) => [styles.saveTop, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="حفظ التعديلات"><Text style={styles.saveTopText}>حفظ</Text></Pressable></View><View style={styles.content}><View style={styles.avatarArea}><Avatar name={name || profile.name} color={profile.avatarColor} size={84} /><Pressable onPress={() => Alert.alert("الصورة الشخصية", "سيتم إتاحة اختيار وتحرير الصورة مع رفع الوسائط.")} style={({ pressed }) => [styles.avatarEdit, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="تغيير الصورة"><MaterialIcons name="photo-camera" size={17} color="#FFFFFF" /></Pressable></View><Field label="الاسم الظاهر" value={name} onChangeText={setName} maxLength={80} /><Field label="اسم المستخدم" value={username} onChangeText={setUsername} prefix="@" autoCapitalize="none" maxLength={32} /><Field label="النبذة" value={bio} onChangeText={setBio} maxLength={280} multiline /><Text style={styles.hint}>اسم المستخدم هو وسيلة المشاركة العامة في Nexa. لا يظهر رقم هاتفك في الملف الشخصي.</Text></View></ScreenContainer>;
}

function Field({ label, prefix, ...props }: { label: string; prefix?: string } & React.ComponentProps<typeof TextInput>) { return <View style={styles.fieldWrap}><Text style={styles.label}>{label}</Text><View style={styles.field}>{prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}<TextInput {...props} style={[styles.input, props.multiline && styles.multiline]} textAlign="right" placeholderTextColor="#94A3B8" /></View></View>; }

const styles = StyleSheet.create({
  header: { height: 64, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  headerTitle: { color: nexaColors.ink, fontSize: 17, fontWeight: "800" },
  saveTop: { paddingHorizontal: 11, paddingVertical: 7 },
  saveTopText: { color: nexaColors.blue, fontSize: 14, fontWeight: "900" },
  content: { padding: 20 },
  avatarArea: { alignSelf: "center", marginTop: 8, marginBottom: 27 },
  avatarEdit: { position: "absolute", left: -3, bottom: -3, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: nexaColors.blue, borderWidth: 2, borderColor: "#FFFFFF" },
  fieldWrap: { marginBottom: 17 },
  label: { color: nexaColors.ink, fontSize: 13, fontWeight: "800", marginBottom: 7, textAlign: "right" },
  field: { minHeight: 47, paddingHorizontal: 13, flexDirection: "row-reverse", alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  prefix: { color: nexaColors.slate, fontSize: 15 },
  input: { flex: 1, minHeight: 45, paddingVertical: 10, color: nexaColors.ink, fontSize: 15 },
  multiline: { minHeight: 82, textAlignVertical: "top" },
  hint: { marginTop: 3, color: nexaColors.slate, fontSize: 12, lineHeight: 19, textAlign: "right" },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
});
