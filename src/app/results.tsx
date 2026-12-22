import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { BrandColors as colors } from '@/constants/theme';

export default function ResultsScreen() {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>KEHITYS</Text>
            <Text style={styles.title}>Tulokset</Text>
          </View>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Graafit seuraavaksi</Text>
            <Text style={styles.description}>
              Täällä näet myöhemmin esimerkiksi liikkeiden painokehityksen, treenimäärät ja
              ennätyksesi. Treenihistoriastasi pääset jo nyt katsomaan tallennettujen treenien
              tuloksia.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/workouts')}
              style={({ pressed }) => [styles.historyButton, pressed && styles.pressed]}>
              <Text style={styles.historyButtonText}>Avaa treenihistoria</Text>
            </Pressable>
          </View>
        </ScrollView>
        <BottomNavigation activeTab="results" />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screen: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: 18,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 24,
  },
  heading: {
    gap: 6,
  },
  eyebrow: {
    color: colors.pink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
  },
  emptyCard: {
    gap: 11,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },
  historyButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
    borderRadius: 14,
    backgroundColor: colors.pink,
  },
  historyButtonText: {
    color: '#1A0B11',
    fontSize: 13,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.75,
  },
});
