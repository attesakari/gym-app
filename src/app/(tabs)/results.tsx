import { useCallback, useMemo, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandColors as colors } from '@/constants/theme';
import { EXERCISE_OPTIONS } from '@/utils/workout-templates';
import { loadWorkoutSessions, type WorkoutSessionRecord } from '@/utils/workout-sessions';

type ExerciseProgressOption = {
  id: string;
  name: string;
};

type ProgressPoint = {
  sessionId: string;
  completedAt: string;
  weightKg: number;
  reps: number;
  estimatedOneRepMaxKg: number;
};

const weightFormatter = new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 1 });

function getCompletedSetCount(session: WorkoutSessionRecord) {
  return session.exercises.reduce(
    (count, exercise) => count + exercise.sets.filter((set) => set.completed).length,
    0,
  );
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });
}

function formatWeight(weightKg: number) {
  return `${weightFormatter.format(weightKg)} kg`;
}

function estimateOneRepMax(weightKg: number, reps: number) {
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

function getExerciseName(exerciseId: string, savedName?: string) {
  return (
    savedName ||
    EXERCISE_OPTIONS.find((exercise) => exercise.id === exerciseId)?.name ||
    exerciseId
  );
}

export default function ResultsScreen() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reloadSessions = useCallback(async (isFocused: () => boolean = () => true) => {
    setErrorMessage(null);
    try {
      const savedSessions = await loadWorkoutSessions();
      if (isFocused()) setSessions(savedSessions);
    } catch (error) {
      if (isFocused()) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Tuloksia ei voitu ladata.',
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

  const exerciseOptions = useMemo(() => {
    const options = new Map<string, ExerciseProgressOption>();

    for (const session of sessions) {
      for (const exercise of session.exercises) {
        const hasWeightedSets = exercise.sets.some(
          (set) => set.completed && set.weightKg !== null && set.weightKg > 0,
        );
        if (hasWeightedSets && !options.has(exercise.exerciseId)) {
          options.set(exercise.exerciseId, {
            id: exercise.exerciseId,
            name: getExerciseName(exercise.exerciseId, exercise.exerciseName),
          });
        }
      }
    }

    return [...options.values()];
  }, [sessions]);

  const selectedExercise =
    exerciseOptions.find((exercise) => exercise.id === selectedExerciseId) ??
    exerciseOptions[0] ??
    null;

  const progressPoints = useMemo<ProgressPoint[]>(() => {
    if (!selectedExercise) return [];

    return [...sessions]
      .reverse()
      .flatMap((session) => {
        const bestSet = session.exercises
          .filter((exercise) => exercise.exerciseId === selectedExercise.id)
          .flatMap((exercise) => exercise.sets)
          .filter(
            (set) => set.completed && set.weightKg !== null && set.weightKg > 0,
          )
          .reduce<ProgressPoint | null>((best, set) => {
            const weightKg = set.weightKg ?? 0;
            const estimateKg = estimateOneRepMax(weightKg, set.reps);
            return !best || estimateKg > best.estimatedOneRepMaxKg
              ? {
                  sessionId: session.id,
                  completedAt: session.completedAt,
                  weightKg,
                  reps: set.reps,
                  estimatedOneRepMaxKg: estimateKg,
                }
              : best;
          }, null);

        return bestSet ? [bestSet] : [];
      });
  }, [selectedExercise, sessions]);

  const visibleProgressPoints = progressPoints.slice(-6);
  const completedSets = sessions.reduce(
    (count, session) => count + getCompletedSetCount(session),
    0,
  );
  const completedExercises = new Set(
    sessions.flatMap((session) =>
      session.exercises
        .filter((exercise) => exercise.sets.some((set) => set.completed))
        .map((exercise) => exercise.exerciseId),
    ),
  ).size;
  const personalBest = Math.max(
    0,
    ...progressPoints.map((point) => point.estimatedOneRepMaxKg),
  );
  const chartMinimum = Math.min(
    ...visibleProgressPoints.map((point) => point.estimatedOneRepMaxKg),
  );
  const chartMaximum = Math.max(
    0,
    ...visibleProgressPoints.map((point) => point.estimatedOneRepMaxKg),
  );
  const chartPadding = visibleProgressPoints.length > 0
    ? Math.max(1.5, (chartMaximum - chartMinimum) * 0.25)
    : 0;
  const chartFloor = Math.max(0, chartMinimum - chartPadding);
  const chartCeiling = chartMaximum + chartPadding;
  const chartScale = Math.max(1, chartCeiling - chartFloor);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>KEHITYS</Text>
            <Text style={styles.title}>Tulokset</Text>
            <Text style={styles.subtitle}>Seuraa treeniesi kehitystä.</Text>
          </View>

          {isLoading ? (
            <Text style={styles.mutedText}>Ladataan tuloksia…</Text>
          ) : errorMessage && sessions.length === 0 ? (
            <View style={styles.card}>
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errorMessage}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void reloadSessions()}
                style={({ pressed }) => pressed && styles.pressed}>
                <Text style={styles.retryText}>Yritä uudelleen</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {errorMessage ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {errorMessage}
                </Text>
              ) : null}

              <View style={styles.statsRow}>
                <View style={styles.statCard}>
                  <Text style={styles.statValue}>{sessions.length}</Text>
                  <Text style={styles.statLabel}>TREENIÄ</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statValue}>{completedSets}</Text>
                  <Text style={styles.statLabel}>TEHTYÄ SARJAA</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statValue}>{completedExercises}</Text>
                  <Text style={styles.statLabel}>LIIKETTÄ</Text>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.chartHeading}>
                  <View style={styles.chartTitleGroup}>
                    <Text style={styles.cardTitle}>Arvioitu maksimivoima</Text>
                    <Text style={styles.mutedText}>Paino ja toistot huomioiva 1RM-arvio</Text>
                  </View>
                  {personalBest > 0 ? (
                    <View style={styles.recordBadge}>
                      <Text style={styles.recordValue}>{formatWeight(personalBest)}</Text>
                      <Text style={styles.recordLabel}>ARVIOITU 1RM</Text>
                    </View>
                  ) : null}
                </View>

                {exerciseOptions.length > 0 ? (
                  <>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.exerciseOptions}>
                      {exerciseOptions.map((exercise) => {
                        const isSelected = exercise.id === selectedExercise?.id;
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            key={exercise.id}
                            onPress={() => setSelectedExerciseId(exercise.id)}
                            style={({ pressed }) => [
                              styles.exerciseChip,
                              isSelected && styles.exerciseChipSelected,
                              pressed && styles.pressed,
                            ]}>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.exerciseChipText,
                                isSelected && styles.exerciseChipTextSelected,
                              ]}>
                              {exercise.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    <View
                      accessibilityLabel={`${selectedExercise?.name} arvioitu maksimivoima. Ennätys ${formatWeight(personalBest)}.`}
                      style={styles.chart}>
                      {visibleProgressPoints.map((point) => {
                        const barHeight = Math.max(
                          12,
                          ((point.estimatedOneRepMaxKg - chartFloor) / chartScale) * 112,
                        );
                        return (
                          <View key={point.sessionId} style={styles.chartColumn}>
                            <View style={styles.barArea}>
                              <Text style={styles.barValue}>
                                {formatWeight(point.estimatedOneRepMaxKg)}
                              </Text>
                              <View style={[styles.bar, { height: barHeight }]} />
                            </View>
                            <Text style={styles.chartDate}>{formatShortDate(point.completedAt)}</Text>
                            <Text style={styles.chartSet}>
                              {weightFormatter.format(point.weightKg)} × {point.reps}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </>
                ) : (
                  <Text style={styles.emptyDescription}>
                    Kun kirjaat treeneihin painollisia tehtyjä sarjoja, näet niiden kehityksen täällä.
                  </Text>
                )}
              </View>

              {sessions.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Ei vielä tallennettuja treenejä</Text>
                  <Text style={styles.emptyDescription}>
                    Valmiiden treenien määrä, sarjat ja liikkeiden painokehitys kertyvät tänne.
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate('/workouts')}
                style={({ pressed }) => [styles.historyButton, pressed && styles.pressed]}>
                <Text style={styles.historyButtonText}>Avaa treenihistoria</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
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
  subtitle: {
    color: colors.muted,
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 9,
  },
  statCard: {
    flex: 1,
    minHeight: 88,
    justifyContent: 'center',
    gap: 5,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statValue: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  card: {
    gap: 16,
    padding: 17,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chartHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chartTitleGroup: {
    flex: 1,
    gap: 5,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  mutedText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  recordBadge: {
    alignItems: 'flex-end',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.pinkTint,
  },
  recordValue: {
    color: colors.pink,
    fontSize: 14,
    fontWeight: '800',
  },
  recordLabel: {
    color: colors.muted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  exerciseOptions: {
    gap: 8,
    paddingRight: 2,
  },
  exerciseChip: {
    maxWidth: 210,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  exerciseChipSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  exerciseChipText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  exerciseChipTextSelected: {
    color: colors.pink,
  },
  chart: {
    minHeight: 174,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    paddingTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  chartColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  barArea: {
    height: 140,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  barValue: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
  },
  bar: {
    width: 18,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    backgroundColor: colors.pink,
  },
  chartDate: {
    color: colors.muted,
    fontSize: 9,
  },
  chartSet: {
    marginBottom: 8,
    color: colors.muted,
    fontSize: 8,
    fontWeight: '700',
  },
  emptyDescription: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },
  errorText: {
    color: '#FF8FAF',
    fontSize: 13,
    lineHeight: 19,
  },
  retryText: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  historyButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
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
