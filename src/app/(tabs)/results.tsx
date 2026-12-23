import { useCallback, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandColors as colors } from '@/constants/theme';
import {
  EXERCISE_OPTIONS,
  loadCustomExercises,
  loadFavoriteExerciseIds,
  MUSCLE_GROUPS,
  saveFavoriteExerciseIds,
  type ExerciseOption,
  type MuscleGroupId,
} from '@/utils/workout-templates';
import { loadWorkoutSessions, type WorkoutSessionRecord } from '@/utils/workout-sessions';

type ExerciseProgressOption = {
  id: string;
  name: string;
  muscleGroup: MuscleGroupId;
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

function getExerciseName(
  exerciseId: string,
  savedName: string | undefined,
  exerciseCatalog: Map<string, ExerciseOption>,
) {
  return savedName || exerciseCatalog.get(exerciseId)?.name || exerciseId;
}

export default function ResultsScreen() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>([]);
  const [favoriteExerciseIds, setFavoriteExerciseIds] = useState<string[]>([]);
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<MuscleGroupId | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exerciseCatalogError, setExerciseCatalogError] = useState<string | null>(null);
  const [favoriteLoadError, setFavoriteLoadError] = useState<string | null>(null);
  const [favoriteSaveError, setFavoriteSaveError] = useState<string | null>(null);
  const [favoriteNotice, setFavoriteNotice] = useState<string | null>(null);
  const [isSavingFavorite, setIsSavingFavorite] = useState(false);
  const favoriteSaveInProgress = useRef(false);

  const reloadSessions = useCallback(async (isFocused: () => boolean = () => true) => {
    setErrorMessage(null);
    setExerciseCatalogError(null);
    setFavoriteSaveError(null);
    setFavoriteNotice(null);
    const [sessionsResult, exercisesResult, favoritesResult] = await Promise.allSettled([
      loadWorkoutSessions(),
      loadCustomExercises(),
      loadFavoriteExerciseIds(),
    ]);

    if (isFocused()) {
      if (sessionsResult.status === 'fulfilled') {
        setSessions(sessionsResult.value);
      } else {
        setErrorMessage(
          sessionsResult.reason instanceof Error
            ? sessionsResult.reason.message
            : 'Tuloksia ei voitu ladata.',
        );
      }

      if (exercisesResult.status === 'fulfilled') {
        setCustomExercises(exercisesResult.value);
      } else {
        setExerciseCatalogError(
          exercisesResult.reason instanceof Error
            ? exercisesResult.reason.message
            : 'Liikkeiden lihasryhmiä ei voitu ladata.',
        );
      }

      if (favoritesResult.status === 'fulfilled') {
        setFavoriteExerciseIds(favoritesResult.value);
        setFavoriteLoadError(null);
      } else {
        setFavoriteLoadError(
          favoritesResult.reason instanceof Error
            ? favoritesResult.reason.message
            : 'Suosikkiliikkeitä ei voitu ladata.',
        );
      }

      setIsLoading(false);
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

  const exerciseCatalog = useMemo(
    () =>
      new Map(
        [...EXERCISE_OPTIONS, ...customExercises].map((exercise) => [exercise.id, exercise]),
      ),
    [customExercises],
  );

  const exerciseOptions = useMemo(() => {
    const options = new Map<string, ExerciseProgressOption>();

    for (const session of sessions) {
      for (const exercise of session.exercises) {
        const catalogExercise = exerciseCatalog.get(exercise.exerciseId);
        const hasWeightedSets = exercise.sets.some(
          (set) => set.completed && set.weightKg !== null && set.weightKg > 0,
        );
        if (catalogExercise && hasWeightedSets && !options.has(exercise.exerciseId)) {
          options.set(exercise.exerciseId, {
            id: exercise.exerciseId,
            name: getExerciseName(exercise.exerciseId, exercise.exerciseName, exerciseCatalog),
            muscleGroup: catalogExercise.muscleGroup,
          });
        }
      }
    }

    return [...options.values()];
  }, [exerciseCatalog, sessions]);

  const selectedMuscleGroup =
    selectedMuscleGroupId ??
    MUSCLE_GROUPS.find((group) =>
      exerciseOptions.some((exercise) => exercise.muscleGroup === group.id),
    )?.id ??
    MUSCLE_GROUPS[0].id;
  const favorites = useMemo(() => new Set(favoriteExerciseIds), [favoriteExerciseIds]);
  const exercisesForSelectedGroup = useMemo(
    () =>
      exerciseOptions
        .filter((exercise) => exercise.muscleGroup === selectedMuscleGroup)
        .sort(
          (first, second) =>
            Number(favorites.has(second.id)) - Number(favorites.has(first.id)),
        ),
    [exerciseOptions, favorites, selectedMuscleGroup],
  );
  const selectedExercise =
    exercisesForSelectedGroup.find((exercise) => exercise.id === selectedExerciseId) ??
    exercisesForSelectedGroup[0] ??
    null;

  const toggleFavorite = async (exerciseId: string) => {
    if (favoriteSaveInProgress.current || favoriteLoadError) return;

    const previousFavorites = favoriteExerciseIds;
    const removingFavorite = favorites.has(exerciseId);
    const updatedFavorites = removingFavorite
      ? favoriteExerciseIds.filter((id) => id !== exerciseId)
      : [...favoriteExerciseIds, exerciseId];
    favoriteSaveInProgress.current = true;
    setIsSavingFavorite(true);
    setFavoriteSaveError(null);
    setFavoriteNotice(null);
    setFavoriteExerciseIds(updatedFavorites);

    try {
      await saveFavoriteExerciseIds(updatedFavorites);
      setFavoriteNotice(
        removingFavorite
          ? 'Poistettu suosikeista.'
          : 'Lisätty suosikiksi ja siirretty lihasryhmän listan kärkeen.',
      );
    } catch (error) {
      setFavoriteExerciseIds(previousFavorites);
      setFavoriteNotice(null);
      setFavoriteSaveError(
        error instanceof Error ? error.message : 'Suosikkia ei voitu tallentaa.',
      );
    } finally {
      favoriteSaveInProgress.current = false;
      setIsSavingFavorite(false);
    }
  };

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
              {exerciseCatalogError ? (
                <Text accessibilityRole="alert" style={styles.warningText}>
                  {exerciseCatalogError} Osa omista liikkeistä ei ehkä näy lihasryhmissä.
                </Text>
              ) : null}
              {favoriteLoadError || favoriteSaveError ? (
                <Text accessibilityRole="alert" style={styles.warningText}>
                  {favoriteLoadError ?? favoriteSaveError}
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

                <View style={styles.selectorBlock}>
                  <Text style={styles.selectorLabel}>Lihasryhmä</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.muscleGroupOptions}>
                    {MUSCLE_GROUPS.map((group) => {
                      const isSelected = group.id === selectedMuscleGroup;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          key={group.id}
                          onPress={() => {
                            setFavoriteNotice(null);
                            setSelectedMuscleGroupId(group.id);
                          }}
                          style={({ pressed }) => [
                            styles.muscleGroupChip,
                            isSelected && styles.muscleGroupChipSelected,
                            pressed && styles.pressed,
                          ]}>
                          <Text
                            style={[
                              styles.muscleGroupChipText,
                              isSelected && styles.muscleGroupChipTextSelected,
                            ]}>
                            {group.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {exercisesForSelectedGroup.length > 0 ? (
                  <>
                    <View style={styles.selectorBlock}>
                      <Text style={styles.selectorLabel}>Liikkeet · suosikit ensin</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.exerciseOptions}>
                        {exercisesForSelectedGroup.map((exercise) => {
                          const isSelected = exercise.id === selectedExercise?.id;
                          const isFavorite = favorites.has(exercise.id);
                          const favoriteDisabled = isSavingFavorite || favoriteLoadError !== null;
                          return (
                            <View
                              key={exercise.id}
                              style={[
                                styles.exerciseChoice,
                                isSelected && styles.exerciseChoiceSelected,
                              ]}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Näytä ${exercise.name} graafi`}
                                accessibilityState={{ selected: isSelected }}
                                onPress={() => {
                                  setFavoriteNotice(null);
                                  setSelectedExerciseId(exercise.id);
                                }}
                                style={({ pressed }) => [
                                  styles.exerciseChip,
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
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={
                                  isFavorite
                                    ? `Poista ${exercise.name} suosikeista`
                                    : `Lisää ${exercise.name} suosikiksi`
                                }
                                accessibilityState={{
                                  selected: isFavorite,
                                  disabled: favoriteDisabled,
                                }}
                                disabled={favoriteDisabled}
                                onPress={() => void toggleFavorite(exercise.id)}
                                style={({ pressed }) => [
                                  styles.favoriteButton,
                                  favoriteDisabled && styles.favoriteButtonDisabled,
                                  pressed && styles.pressed,
                                ]}>
                                <Text
                                  style={[
                                    styles.favoriteIcon,
                                    isFavorite && styles.favoriteIconSelected,
                                  ]}>
                                  {isFavorite ? '★' : '☆'}
                                </Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </ScrollView>
                      {favoriteNotice ? (
                        <Text accessibilityLiveRegion="polite" style={styles.favoriteNotice}>
                          {favoriteNotice}
                        </Text>
                      ) : null}
                    </View>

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
                    {exerciseOptions.length === 0
                      ? 'Kun kirjaat painollisia tehtyjä sarjoja, liikkeiden kehitys ilmestyy tänne.'
                      : `Ryhmälle ${MUSCLE_GROUPS.find((group) => group.id === selectedMuscleGroup)?.name ?? ''} ei ole vielä painollisia suorituksia.`}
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
    gap: 5,
    paddingRight: 2,
  },
  selectorBlock: {
    gap: 8,
  },
  selectorLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  muscleGroupOptions: {
    gap: 7,
    paddingRight: 2,
  },
  muscleGroupChip: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  muscleGroupChipSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  muscleGroupChipText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  muscleGroupChipTextSelected: {
    color: colors.pink,
  },
  exerciseChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  exerciseChoiceSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  exerciseChip: {
    maxWidth: 210,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  exerciseChipText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  exerciseChipTextSelected: {
    color: colors.pink,
  },
  favoriteButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  favoriteButtonDisabled: {
    opacity: 0.45,
  },
  favoriteIcon: {
    color: colors.muted,
    fontSize: 19,
  },
  favoriteIconSelected: {
    color: colors.pink,
  },
  favoriteNotice: {
    color: colors.pink,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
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
  warningText: {
    color: '#F6B96B',
    fontSize: 12,
    lineHeight: 18,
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
