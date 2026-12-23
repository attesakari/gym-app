import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { BrandColors as colors } from '@/constants/theme';

function TabIndicator({ focused }: { focused: boolean }) {
  return <View style={[styles.indicator, focused && styles.indicatorActive]} />;
}

export default function MainTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.pink,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarButton: ({ ref, ...props }) => {
          void ref;
          return <Pressable {...props} android_ripple={{ color: 'transparent' }} />;
        },
        tabBarStyle: styles.navigation,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Koti',
          tabBarAccessibilityLabel: 'Koti',
          tabBarIcon: ({ focused }) => <TabIndicator focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="workouts"
        options={{
          title: 'Treenit',
          tabBarAccessibilityLabel: 'Treenit',
          tabBarIcon: ({ focused }) => <TabIndicator focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="results"
        options={{
          title: 'Tulokset',
          tabBarAccessibilityLabel: 'Tulokset',
          tabBarIcon: ({ focused }) => <TabIndicator focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  navigation: {
    minHeight: 58,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    elevation: 0,
  },
  item: {
    minHeight: 48,
    justifyContent: 'center',
  },
  indicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'transparent',
  },
  indicatorActive: {
    backgroundColor: colors.pink,
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
  },
});
