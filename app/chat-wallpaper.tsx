import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, ImageBackground, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { WALLPAPER_PRESETS, type PresetWallpaperId, useChatWallpapers } from "@/lib/chat-wallpapers";
import { useThemeContext } from "@/lib/theme-provider";

export default function ChatWallpaperScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = id ?? "";
  const { getWallpaper, setPresetWallpaper, setImageWallpaper, resetWallpaper } = useChatWallpapers();
  const { palette, fontScale } = useThemeContext();
  const wallpaper = getWallpaper(conversationId);
  const chooseImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [9, 16], quality: 0.72 });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 8 * 1024 * 1024) { Alert.alert("الصورة كبيرة", "اختر صورة بحجم أقل من 8 ميغابايت لخلفية سلسة."); return; }
      await setImageWallpaper(conversationId, asset.uri, asset.fileName);
      Alert.alert("تم تغيير الخلفية", Platform.OS === "web" ? "سيحتفظ المتصفح بالخلفية خلال الجلسة الحالية." : "حُفظت الصورة محليًا على هذا الجهاز فقط.");
    } catch { Alert.alert("تعذر اختيار الصورة", "تحقق من إمكانية الوصول إلى الصور ثم حاول مرة أخرى."); }
  };
  const selectedPreset = wallpaper.kind === "preset" ? wallpaper.id : undefined;
  return <ScreenContainer><ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}><View style={styles.header}><Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="رجوع"><MaterialIcons name="arrow-forward" size={23} color={palette.foreground} /></Pressable><View><Text style={[styles.title, { color: palette.foreground, fontSize: 24 * fontScale }]}>خلفية المحادثة</Text><Text style={[styles.subtitle, { color: palette.muted, fontSize: 12 * fontScale }]}>تظهر على هذا الجهاز وفي هذه المحادثة فقط</Text></View></View>
    <WallpaperPreview wallpaper={wallpaper} color={palette.primarySoft} textColor={palette.foreground} />
    <Text style={[styles.label, { color: palette.muted, fontSize: 13 * fontScale }]}>خلفيات جاهزة</Text><View style={styles.grid}>{(Object.entries(WALLPAPER_PRESETS) as [PresetWallpaperId, typeof WALLPAPER_PRESETS[PresetWallpaperId]][]).map(([preset, option]) => <Pressable key={preset} accessibilityRole="radio" accessibilityState={{ checked: selectedPreset === preset }} onPress={() => setPresetWallpaper(conversationId, preset)} style={({ pressed }) => [styles.preset, { backgroundColor: option.color, borderColor: selectedPreset === preset ? palette.primary : palette.border }, pressed && styles.pressed]}><View style={[styles.presetMark, selectedPreset === preset && { backgroundColor: palette.primary }]}>{selectedPreset === preset ? <MaterialIcons name="check" size={14} color="#FFFFFF" /> : null}</View><Text style={[styles.presetText, { color: palette.foreground, fontSize: 11 * fontScale }]}>{option.label}</Text></Pressable>)}</View>
    <Text style={[styles.label, { color: palette.muted, fontSize: 13 * fontScale }]}>صورة من جهازك</Text><Pressable onPress={() => void chooseImage()} style={({ pressed }) => [styles.upload, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]} accessibilityRole="button"><View style={[styles.uploadIcon, { backgroundColor: palette.primarySoft }]}><MaterialIcons name="add-photo-alternate" size={24} color={palette.primary} /></View><View style={styles.uploadCopy}><Text style={[styles.uploadTitle, { color: palette.foreground, fontSize: 14 * fontScale }]}>اختيار صورة</Text><Text style={[styles.uploadSubtitle, { color: palette.muted, fontSize: 11 * fontScale }]}>تُخزّن محليًا ولا تُرفع إلى الخادم</Text></View><MaterialIcons name="chevron-left" size={24} color={palette.muted} /></Pressable>
    {wallpaper.kind === "image" ? <Pressable onPress={() => resetWallpaper(conversationId)} style={({ pressed }) => [styles.reset, { borderColor: palette.border }, pressed && styles.pressed]} accessibilityRole="button"><MaterialIcons name="restart-alt" size={19} color={palette.muted} /><Text style={[styles.resetText, { color: palette.muted, fontSize: 12 * fontScale }]}>إزالة الصورة والعودة للافتراضي</Text></Pressable> : null}</ScrollView></ScreenContainer>;
}

function WallpaperPreview({ wallpaper, color, textColor }: { wallpaper: ReturnType<ReturnType<typeof useChatWallpapers>["getWallpaper"]>; color: string; textColor: string }) {
  const body = <View style={[styles.preview, { backgroundColor: wallpaper.kind === "preset" ? WALLPAPER_PRESETS[wallpaper.id].color : color }]}><View style={styles.previewIncoming}><Text style={[styles.previewText, { color: textColor }]}>مرحبًا، هذه معاينة الخلفية</Text></View><View style={[styles.previewMine, { backgroundColor: "#FFFFFFCC" }]}><Text style={[styles.previewText, { color: textColor }]}>تبدو مناسبة للمحادثة</Text></View></View>;
  return wallpaper.kind === "image" ? <ImageBackground source={{ uri: wallpaper.uri }} style={styles.imagePreview} imageStyle={styles.image} resizeMode="cover">{body}</ImageBackground> : body;
}

const styles = StyleSheet.create({ scroll: { padding: 20, paddingBottom: 42, gap: 12 }, header: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }, back: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20 }, title: { fontWeight: "800", textAlign: "right" }, subtitle: { marginTop: 3, textAlign: "right" }, preview: { minHeight: 175, padding: 16, justifyContent: "center", gap: 9, borderRadius: 22, overflow: "hidden" }, imagePreview: { minHeight: 175, borderRadius: 22, overflow: "hidden" }, image: { opacity: 0.38 }, previewIncoming: { alignSelf: "flex-end", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 15, borderBottomRightRadius: 4, backgroundColor: "#FFFFFFE6" }, previewMine: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 15, borderBottomLeftRadius: 4 }, previewText: { fontSize: 13, fontWeight: "700", textAlign: "right" }, label: { marginTop: 8, fontWeight: "800", textAlign: "right" }, grid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 9 }, preset: { width: "31%", minHeight: 88, padding: 9, borderRadius: 16, borderWidth: 2, justifyContent: "space-between" }, presetMark: { width: 22, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#FFFFFFAA" }, presetText: { fontWeight: "800", textAlign: "right" }, upload: { minHeight: 77, padding: 12, flexDirection: "row-reverse", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 18 }, uploadIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14 }, uploadCopy: { flex: 1 }, uploadTitle: { fontWeight: "800", textAlign: "right" }, uploadSubtitle: { marginTop: 3, textAlign: "right" }, reset: { minHeight: 45, marginTop: 4, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderRadius: 15 }, resetText: { fontWeight: "700" }, pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] } });
