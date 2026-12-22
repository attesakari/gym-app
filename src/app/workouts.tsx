import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { BrandColors as colors } from '@/constants/theme';
import { loadWorkoutSessions, type WorkoutSessionRecord } from '@/utils/workout-sessions';

function formatWorkoutDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Päivämäärä ei saatavilla';
  return date.toLocaleDateString('fi-FI', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getCompletedSetCount(session: WorkoutSessionRecord) {
  return session.exercises.reduce(
    (count, exercise) => count + exercise.sets.filter((set) => set.completed).length,
    0,
  );
}

export default function WorkoutsScreen() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reloadSessions = useCallback(async (isFocused: () => boolean = () => true) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const savedSessions = await loadWorkoutSessions();
      if (isFocused()) setSessions(savedSessions);
    } catch (error) {
      if (isFocused()) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Treenihistoriaa ei voitu ladata.',
        );
      }
    } finally {
      if (isFocused()) setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;
      void reloadSessions(() => isFocused);
      return () => {
        isFocused = false;
      };
    }, [reloadSessions]),
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>TREENIT</Text>
            <Text style={styles.title}>Treenihistoria</Text>
            <Text style={styles.subtitle}>Tarkastele aiempia treenejäsi ja niiden tuloksia.</Text>
          </View>

          {isLoading ? (
            <Text style={styles.mutedText}>Ladataan treenejä…</Text>
          ) : errorMessage ? (
            <View style={styles.emptyCard}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void reloadSessions()}
                style={({ pressed }) => pressed && styles.pressed}>
                <Text style={styles.retryText}>Yritä uudelleen</Text>
              </Pressable>
            </View>
          ) : sessions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Ei vielä tallennettuja treenejä</Text>
              <Text style={styles.mutedText}>
                Valmiit treenit ilmestyvät tänne, kun olet kirjannut ensimmäisen treenisi.
              </Text>
            </View>
          ) : (
            sessions.map((session) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Avaa treeni ${session.templateName}, ${formatWorkoutDate(session.completedAt)}`}
                key={session.id}
                onPress={() =>
                  router.push({
                    pathname: '/workout-details',
                    params: { sessionId: session.id },
                  })
                }
                style={({ pressed }) => [styles.sessionCard, pressed && styles.pressed]}>
                <View style={styles.sessionIcon}>
                  <Text style={styles.sessionIconText}>
                    {session.templateName.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.sessionInfo}>
                  <Text style={styles.sessionName}>{session.templateName}</Text>
                  <Text style={styles.sessionDate}>{formatWorkoutDate(session.completedAt)}</Text>
                  <Text style={styles.sessionSummary}>
                    {session.exercises.length} liikettä · {getCompletedSetCount(session)} tehtyä sarjaa
                  </Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
            ))
          )}
        </ScrollView>

        <BottomNavigation activeTab="workouts" />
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
    gap: 16,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 24,
  },
  heading: {
    gap: 6,
    marginBottom: 8,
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
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  emptyCard: {
    gap: 8,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  errorText: {
    color: '#FF8EA8',
    fontSize: 13,
    lineHeight: 19,
  },
  retryText: {
    marginTop: 4,
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sessionIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.pinkTint,
  },
  sessionIconText: {
    color: colors.pink,
    fontSize: 17,
    fontWeight: '800',
  },
  sessionInfo: {
    flex: 1,
    gap: 4,
  },
  sessionName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  sessionDate: {
    color: colors.muted,
    fontSize: 11,
    textTransform: 'capitalize',
  },
  sessionSummary: {
    color: colors.muted,
    fontSize: 11,
  },
  arrow: {
    color: colors.muted,
    fontSize: 26,
    lineHeight: 26,
  },
  pressed: {
    opacity: 0.75,
  },
});
