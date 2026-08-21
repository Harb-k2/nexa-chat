import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/haptic-tab";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Platform } from "react-native";
import { useColors } from "@/hooks/use-colors";

export default function TabLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#2563EB",
        tabBarInactiveTintColor: "#94A3B8",
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: {
          paddingTop: 8,
          paddingBottom: bottomPadding,
          height: tabBarHeight,
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 0.5,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "المحادثات",
          tabBarIcon: ({ color }) => <MaterialIcons size={25} name="chat-bubble-outline" color={color} />,
        }}
      />
      <Tabs.Screen name="contacts" options={{ title: "جهات الاتصال", tabBarIcon: ({ color }) => <MaterialIcons size={25} name="person-outline" color={color} /> }} />
      <Tabs.Screen name="calls" options={{ title: "المكالمات", tabBarIcon: ({ color }) => <MaterialIcons size={25} name="phone-in-talk" color={color} /> }} />
      <Tabs.Screen name="settings" options={{ title: "الإعدادات", tabBarIcon: ({ color }) => <MaterialIcons size={25} name="tune" color={color} /> }} />
    </Tabs>
  );
}
