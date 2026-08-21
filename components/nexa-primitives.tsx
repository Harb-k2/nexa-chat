import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

export const nexaColors = {
  blue: "#2563EB",
  navy: "#0F172A",
  ink: "#1E293B",
  slate: "#64748B",
  pale: "#F8FAFC",
  border: "#E2E8F0",
  surface: "#FFFFFF",
  sent: "#DBEAFE",
  green: "#16A34A",
  red: "#DC2626",
  amber: "#D97706",
};

export function Avatar({ name, color, size = 48, online = false }: { name: string; color: string; size?: number; online?: boolean }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <View style={[styles.avatarWrap, { width: size, height: size }]}>
      <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        <Text style={[styles.avatarText, { fontSize: Math.max(12, size * 0.34) }]}>{initials}</Text>
      </View>
      {online ? <View style={styles.presence} /> : null}
    </View>
  );
}

export function IconButton({ icon, label, onPress, color = nexaColors.ink, style }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, style]}>
      <MaterialIcons name={icon} size={23} color={color} />
    </Pressable>
  );
}

export function SectionLabel({ children, trailing }: { children: string; trailing?: ReactNode }) {
  return <View style={styles.sectionHeader}><Text style={styles.sectionLabel}>{children}</Text>{trailing}</View>;
}

export function Notice({ icon, children }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; children: string }) {
  return (
    <View style={styles.notice}>
      <MaterialIcons name={icon} size={18} color={nexaColors.blue} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatarWrap: { position: "relative" },
  avatar: { alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontWeight: "800" },
  presence: { position: "absolute", right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: nexaColors.green, borderWidth: 2, borderColor: "#FFFFFF" },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.62, transform: [{ scale: 0.97 }] },
  sectionHeader: { minHeight: 34, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionLabel: { color: nexaColors.slate, fontSize: 13, fontWeight: "800", letterSpacing: 0.1 },
  notice: { marginHorizontal: 20, marginTop: 8, flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: "#EFF6FF", borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, borderWidth: 1, borderColor: "#DBEAFE" },
  noticeText: { color: "#1E40AF", fontSize: 12, lineHeight: 18, flex: 1, textAlign: "right" },
});
