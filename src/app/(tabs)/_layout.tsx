import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, View, type ColorValue } from 'react-native';

import { BrandColors as colors } from '@/constants/theme';

type TabIconName = 'home' | 'workouts' | 'results';

function TabIcon({ name, color }: { name: TabIconName; color: ColorValue }) {
  if (name === 'home') {
    return (
      <View accessibilityElementsHidden pointerEvents="none" style={styles.icon}>
        <View style={[styles.roofLeft, { backgroundColor: color }]} />
        <View style={[styles.roofRight, { backgroundColor: color }]} />
        <View style={[styles.houseBody, { borderColor: color }]} />
        <View style={[styles.door, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'workouts') {
    return (
      <View accessibilityElementsHidden pointerEvents="none" style={styles.icon}>
        <View style={[styles.dumbbellBar, { backgroundColor: color }]} />
        <View
          style={[styles.dumbbellPlate, styles.dumbbellOuterLeft, { backgroundColor: color }]}
        />
        <View
          style={[styles.dumbbellPlate, styles.dumbbellInnerLeft, { backgroundColor: color }]}
        />
        <View
          style={[styles.dumbbellPlate, styles.dumbbellInnerRight, { backgroundColor: color }]}
        />
        <View
          style={[styles.dumbbellPlate, styles.dumbbellOuterRight, { backgroundColor: color }]}
        />
      </View>
    );
  }

  return (
    <View accessibilityElementsHidden pointerEvents="none" style={styles.icon}>
      <View style={[styles.chartBar, styles.chartBarSmall, { backgroundColor: color }]} />
      <View style={[styles.chartBar, styles.chartBarMedium, { backgroundColor: color }]} />
      <View style={[styles.chartBar, styles.chartBarLarge, { backgroundColor: color }]} />
    </View>
  );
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
          tabBarIcon: ({ color }) => <TabIcon color={color} name="home" />,
        }}
      />
      <Tabs.Screen
        name="workouts"
        options={{
          title: 'Treenit',
          tabBarAccessibilityLabel: 'Treenit',
          tabBarIcon: ({ color }) => <TabIcon color={color} name="workouts" />,
        }}
      />
      <Tabs.Screen
        name="results"
        options={{
          title: 'Tulokset',
          tabBarAccessibilityLabel: 'Tulokset',
          tabBarIcon: ({ color }) => <TabIcon color={color} name="results" />,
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
  icon: {
    width: 24,
    height: 24,
    position: 'relative',
  },
  roofLeft: {
    position: 'absolute',
    width: 13,
    height: 2.5,
    top: 7,
    left: 2,
    borderRadius: 2,
    transform: [{ rotate: '-45deg' }],
  },
  roofRight: {
    position: 'absolute',
    width: 13,
    height: 2.5,
    top: 7,
    right: 2,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  houseBody: {
    position: 'absolute',
    width: 15,
    height: 10,
    left: 4.5,
    top: 11,
    borderWidth: 2,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  door: {
    position: 'absolute',
    width: 4,
    height: 7,
    left: 10,
    top: 14,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  dumbbellBar: {
    position: 'absolute',
    width: 13,
    height: 2.5,
    left: 5.5,
    top: 10.75,
    borderRadius: 2,
  },
  dumbbellPlate: {
    position: 'absolute',
    borderRadius: 2,
  },
  dumbbellOuterLeft: {
    width: 3,
    height: 13,
    left: 2,
    top: 5.5,
  },
  dumbbellInnerLeft: {
    width: 2.5,
    height: 8,
    left: 6,
    top: 8,
  },
  dumbbellInnerRight: {
    width: 2.5,
    height: 8,
    right: 6,
    top: 8,
  },
  dumbbellOuterRight: {
    width: 3,
    height: 13,
    right: 2,
    top: 5.5,
  },
  chartBar: {
    position: 'absolute',
    width: 4,
    bottom: 3,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  chartBarSmall: {
    left: 3,
    height: 7,
  },
  chartBarMedium: {
    left: 10,
    height: 12,
  },
  chartBarLarge: {
    left: 17,
    height: 18,
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
  },
});
