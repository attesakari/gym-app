import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandColors as colors } from '@/constants/theme';

export type BottomTab = 'home' | 'workouts' | 'results';

const tabs: { id: BottomTab; label: string; route: '/' | '/workouts' | '/results' }[] = [
  { id: 'home', label: 'Koti', route: '/' },
  { id: 'workouts', label: 'Treenit', route: '/workouts' },
  { id: 'results', label: 'Tulokset', route: '/results' },
];

export function BottomNavigation({ activeTab }: { activeTab: BottomTab }) {
  const router = useRouter();

  return (
    <View style={styles.navigation}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            key={tab.id}
            onPress={() => {
              if (!isActive) router.replace(tab.route);
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <View style={[styles.indicator, isActive && styles.indicatorActive]} />
            <Text style={[styles.label, isActive && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  navigation: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  item: {
    minWidth: 72,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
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
    color: colors.muted,
    fontSize: 10,
    fontWeight: '600',
  },
  labelActive: {
    color: colors.pink,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
});
