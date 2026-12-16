import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/ui';
import { C, FONT } from '@/lib/theme';

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: {
          backgroundColor: C.surface,
          borderTopWidth: 0,
          elevation: 0,
          height: 64 + bottom,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 12, fontFamily: FONT[600] },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Decks', tabBarIcon: ({ color }) => <Icon name="cards" color={color as string} size={25} /> }}
      />
      <Tabs.Screen
        name="cards"
        options={{ title: 'Cartas', tabBarIcon: ({ color }) => <Icon name="magnify" color={color as string} size={25} /> }}
      />
    </Tabs>
  );
}
