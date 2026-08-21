import { useEffect, useRef } from "react";
import { ActivityIndicator, Animated, StyleSheet, Text, View } from "react-native";
import { nexaColors } from "@/components/nexa-primitives";
import type { RealtimeStatus } from "@/lib/realtime";

export function LoadingPulse({ label = "جارٍ التحميل" }: { label?: string }) {
  const opacity = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.35, duration: 520, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <View style={styles.loading}><Animated.View style={[styles.dot, { opacity }]} /><Text style={styles.loadingText}>{label}</Text></View>;
}

const statusCopy: Record<RealtimeStatus, { label: string; color: string; spinner?: boolean }> = {
  offline: { label: "غير متصل", color: "#94A3B8" },
  connecting: { label: "جارٍ الاتصال", color: "#D97706", spinner: true },
  authenticating: { label: "يتم تأمين الجلسة", color: "#D97706", spinner: true },
  reconnecting: { label: "إعادة الاتصال", color: "#D97706", spinner: true },
  connected: { label: "متصل الآن", color: "#16A34A" },
};

export function ConnectionBadge({ status, compact = false }: { status: RealtimeStatus; compact?: boolean }) {
  const item = statusCopy[status];
  return <View accessibilityRole="text" accessibilityLabel={`حالة الاتصال: ${item.label}`} style={[styles.badge, compact && styles.badgeCompact, { backgroundColor: `${item.color}14` }]}>{item.spinner ? <ActivityIndicator size="small" color={item.color} /> : <View style={[styles.statusDot, { backgroundColor: item.color }]} />}{!compact ? <Text style={[styles.badgeText, { color: item.color }]}>{item.label}</Text> : null}</View>;
}

const styles = StyleSheet.create({
  loading: { alignItems: "center", justifyContent: "center", gap: 10 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: nexaColors.blue },
  loadingText: { color: nexaColors.slate, fontSize: 13, fontWeight: "600" },
  badge: { minHeight: 26, paddingHorizontal: 9, flexDirection: "row-reverse", alignItems: "center", gap: 5, borderRadius: 13 },
  badgeCompact: { width: 26, paddingHorizontal: 0, justifyContent: "center" },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 11, fontWeight: "800" },
});
