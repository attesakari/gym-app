import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Sortable from 'react-native-sortables';

import { BrandColors as colors } from '@/constants/theme';
import {
  EXERCISE_OPTIONS,
  loadCustomExercises,
  loadWorkoutTemplates,
  MUSCLE_GROUPS,
  saveWorkoutTemplates,
  type ExerciseOption,
  type MuscleGroupId,
  type PlannedSet,
  type WorkoutTemplate,
} from '@/utils/workout-templates';
import {
  loadWorkoutSessions,
  saveWorkoutSession,
  type WorkoutSessionRecord,
} from '@/utils/workout-sessions';

const CONTENT_HORIZONTAL_PADDING = 22;
const MAX_CONTENT_WIDTH = 560;

type SetDraft = {
  reps: string;
  weightKg: string;
  completed: boolean;
};

type ExerciseDraft = {
  exerciseId: string;
  sets: SetDraft[];
};

function createWorkoutSessionId() {
  return `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultSets(): SetDraft[] {
  return Array.from({ length: 3 }, () => ({
    reps: '8',
    weightKg: '',
    completed: false,
  }));
}

function toDraftSets(sets: PlannedSet[]): SetDraft[] {
  return sets.map((set) => ({
    reps: String(set.reps),
    weightKg: set.weightKg === null ? '' : String(set.weightKg),
    completed: false,
  }));
}

function parseDraftSet(set: SetDraft): PlannedSet | null {
  const reps = Number(set.reps);
  const weightKg = set.weightKg.trim() === '' ? null : Number(set.weightKg.replace(',', '.'));

  if (
    !Number.isInteger(reps) ||
    reps <= 0 ||
    (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 0))
  ) {
    return null;
  }

  return { reps, weightKg };
}

function getPreviousPerformance(sessions: WorkoutSessionRecord[], exerciseId: string) {
  const previousExercise = sessions
    .map((session) => session.exercises.find((exercise) => exercise.exerciseId === exerciseId))
    .find((exercise) => exercise?.sets.some((set) => set.completed));
  const completedSets = previousExercise?.sets.filter((set) => set.completed) ?? [];

  if (completedSets.length === 0) return 'Ei vielä aiempaa kirjattua suoritusta';

  return `Edellinen: ${completedSets
    .map((set) =>
      set.weightKg === null ? `${set.reps} toistoa` : `${set.weightKg} kg × ${set.reps}`,
    )
    .join(' · ')}`;
}

export default function WorkoutSessionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ templateId?: string | string[] }>();
  const templateId = Array.isArray(params.templateId) ? params.templateId[0] : params.templateId;
  const { width: windowWidth } = useWindowDimensions();
  const [template, setTemplate] = useState<WorkoutTemplate | null>(null);
  const [exercises, setExercises] = useState<ExerciseDraft[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>([]);
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState<MuscleGroupId>('chest');
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isShowingExercisePicker, setIsShowingExercisePicker] = useState(false);
  const [isConfirmingExit, setIsConfirmingExit] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exerciseLoadError, setExerciseLoadError] = useState<string | null>(null);
  const [historyLoadError, setHistoryLoadError] = useState<string | null>(null);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const contentWidth = Math.max(
    0,
    Math.min(windowWidth, MAX_CONTENT_WIDTH) - CONTENT_HORIZONTAL_PADDING * 2,
  );
  const availableExercises = useMemo(
    () => [
      ...EXERCISE_OPTIONS,
      ...customExercises.filter((exercise) => exercise.archivedAt === undefined),
    ],
    [customExercises],
  );
  const currentExerciseOptions = availableExercises.filter(
    (exercise) => exercise.muscleGroup === selectedMuscleGroup,
  );
  const hasCompletedSets = exercises.some((exercise) =>
    exercise.sets.some((set) => set.completed),
  );
  const areSetsValid = exercises.every(
    (exercise) => exercise.sets.length > 0 && exercise.sets.every((set) => parseDraftSet(set)),
  );
  const canFinish =
    !isLoading && !isSaving && exercises.length > 0 && hasCompletedSets && areSetsValid;

  useEffect(() => {
    let isMounted = true;

    async function loadSessionData() {
      try {
        if (!templateId) throw new Error('Treenipohjaa ei löytynyt.');

        const savedTemplates = await loadWorkoutTemplates();
        const savedTemplate = savedTemplates.find((item) => item.id === templateId);
        if (!savedTemplate) throw new Error('Valittu treenipohja ei ole enää tallessa.');

        const templatePlans =
          savedTemplate.exercisePlans ??
          savedTemplate.exerciseIds.map((exerciseId) => ({
            exerciseId,
            sets: [
              { reps: 8, weightKg: null },
              { reps: 8, weightKg: null },
              { reps: 8, weightKg: null },
            ],
          }));

        if (isMounted) {
          setTemplate(savedTemplate);
          setExercises(
            savedTemplate.exerciseIds.map((exerciseId) => {
              const plan = templatePlans.find((item) => item.exerciseId === exerciseId);
              return {
                exerciseId,
                sets: plan ? toDraftSets(plan.sets) : createDefaultSets(),
              };
            }),
          );
          setStartedAt(new Date().toISOString());
          setSessionId(createWorkoutSessionId());
        }

        try {
          const savedExercises = await loadCustomExercises();
          if (isMounted) setCustomExercises(savedExercises);
        } catch (error) {
          if (isMounted) {
            setExerciseLoadError(
              error instanceof Error ? error.message : 'Omia liikkeitä ei voitu ladata.',
            );
          }
        }

        try {
          const savedSessions = await loadWorkoutSessions();
          if (isMounted) setSessions(savedSessions);
        } catch (error) {
          if (isMounted) {
            setHistoryLoadError(
              error instanceof Error ? error.message : 'Aiempia treenejä ei voitu ladata.',
            );
          }
        }
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Treenin lataaminen epäonnistui.',
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadSessionData();
    return () => {
      isMounted = false;
    };
  }, [templateId]);

  const updateSet = (
    exerciseId: string,
    setIndex: number,
    field: 'reps' | 'weightKg',
    value: string,
  ) => {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.exerciseId === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.map((set, index) =>
                index === setIndex ? { ...set, [field]: value } : set,
              ),
            }
          : exercise,
      ),
    );
    setErrorMessage(null);
  };

  const addSet = (exerciseId: string) => {
    setExercises((current) =>
      current.map((exercise) => {
        if (exercise.exerciseId !== exerciseId) return exercise;
        const lastSet = exercise.sets[exercise.sets.length - 1];
        return {
          ...exercise,
          sets: [...exercise.sets, { ...lastSet, completed: false }],
        };
      }),
    );
  };

  const removeSet = (exerciseId: string, setIndex: number) => {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.exerciseId === exerciseId && exercise.sets.length > 1
          ? { ...exercise, sets: exercise.sets.filter((_, index) => index !== setIndex) }
          : exercise,
      ),
    );
  };

  const toggleSetCompleted = (exerciseId: string, setIndex: number) => {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.exerciseId === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.map((set, index) =>
                index === setIndex ? { ...set, completed: !set.completed } : set,
              ),
            }
          : exercise,
      ),
    );
  };

  const addExercise = (exercise: ExerciseOption) => {
    setExercises((current) =>
      current.some((item) => item.exerciseId === exercise.id)
        ? current
        : [...current, { exerciseId: exercise.id, sets: createDefaultSets() }],
    );
  };

  const finishWorkout = async () => {
    if (!canFinish || !template || !startedAt || !sessionId) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const workoutExercises = exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        sets: exercise.sets.map((set) => {
          const plannedSet = parseDraftSet(set);
          if (!plannedSet) throw new Error('Tarkista sarjojen painot ja toistomäärät.');
          return { ...plannedSet, completed: set.completed };
        }),
      }));
      const savedTemplates = await loadWorkoutTemplates();
      const latestTemplate = savedTemplates.find((item) => item.id === template.id);
      if (!latestTemplate) throw new Error('Treenipohjaa ei löytynyt tallennuksesta.');

      const latestPlans =
        latestTemplate.exercisePlans ??
        latestTemplate.exerciseIds.map((exerciseId) => ({
          exerciseId,
          sets: [
            { reps: 8, weightKg: null },
            { reps: 8, weightKg: null },
            { reps: 8, weightKg: null },
          ],
        }));
      const updatedPlans = latestTemplate.exerciseIds.map((exerciseId) => {
        const currentExercise = workoutExercises.find((item) => item.exerciseId === exerciseId);
        const previousPlan = latestPlans.find((item) => item.exerciseId === exerciseId);
        return currentExercise
          ? {
              exerciseId,
              sets: currentExercise.sets.map(({ reps, weightKg }) => ({ reps, weightKg })),
            }
          : previousPlan ?? {
              exerciseId,
              sets: [
                { reps: 8, weightKg: null },
                { reps: 8, weightKg: null },
                { reps: 8, weightKg: null },
              ],
            };
      });

      const completedAt = new Date().toISOString();
      const record: WorkoutSessionRecord = {
        id: sessionId,
        templateId: template.id,
        templateName: template.name,
        startedAt,
        completedAt,
        exercises: workoutExercises,
      };

      await saveWorkoutSession(record);
      await saveWorkoutTemplates(
        savedTemplates.map((item) =>
          item.id === latestTemplate.id ? { ...item, exercisePlans: updatedPlans } : item,
        ),
      );
      router.back();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Treenin tallennus epäonnistui.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const exerciseName = (exerciseId: string) =>
    availableExercises.find((exercise) => exercise.id === exerciseId)?.name ?? exerciseId;

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.centeredContent}>
          <Text style={styles.mutedText}>Ladataan treeniä…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage && !template) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.centeredContent}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {errorMessage}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
            <Text style={styles.secondaryButtonText}>Takaisin</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Sortable.PortalProvider enabled>
        <View style={styles.screen}>
          <Animated.ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsConfirmingExit(true)}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                <Text style={styles.backButtonText}>←</Text>
              </Pressable>
              <View style={styles.headerText}>
                <Text style={styles.eyebrow}>TREENI KÄYNNISSÄ</Text>
                <Text style={styles.title}>{template?.name}</Text>
              </View>
            </View>

            {isConfirmingExit && (
              <View style={styles.confirmCard}>
                <Text style={styles.cardTitle}>Keskeytetäänkö treeni?</Text>
                <Text style={styles.mutedText}>Tätä treeniä ei tallenneta.</Text>
                <View style={styles.confirmActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setIsConfirmingExit(false)}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
                    <Text style={styles.secondaryButtonText}>Jatka treeniä</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.back()}
                    style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}>
                    <Text style={styles.cancelButtonText}>Keskeytä</Text>
                  </Pressable>
                </View>
              </View>
            )}

            <View style={styles.introCard}>
              <Text style={styles.cardTitle}>Kirjaa sarjat treenin aikana</Text>
              <Text style={styles.mutedText}>
                Muutokset liikkeisiin koskevat vain tätä treeniä. Sarja- ja paino-oletukset
                tallennetaan pohjaan, kun päätät treenin.
              </Text>
            </View>

            {historyLoadError && (
              <Text accessibilityRole="alert" style={styles.warningText}>
                {historyLoadError}
              </Text>
            )}

            {exercises.length > 0 && (
              <View style={styles.exerciseSection}>
                <View style={styles.sectionHeading}>
                  <Text style={styles.sectionTitle}>Liikkeet</Text>
                  <Text style={styles.mutedText}>{exercises.length} liikettä</Text>
                </View>
                <Text style={styles.dragHint}>Järjestä liikkeet vetämällä kahvasta.</Text>
                <Sortable.Flex
                  customHandle
                  flexDirection="column"
                  flexWrap="nowrap"
                  width={contentWidth || 'fill'}
                  gap={12}
                  scrollableRef={scrollRef}
                  dragActivationDelay={180}
                  activeItemScale={1.02}
                  inactiveItemOpacity={1}
                  onDragEnd={({ order }) => setExercises((current) => order(current))}>
                  {exercises.map((exercisePlan) => (
                    <View
                      key={exercisePlan.exerciseId}
                      style={[styles.exerciseCard, { width: contentWidth || '100%' }]}>
                      <View style={styles.exerciseHeader}>
                        <View style={styles.exerciseTitleGroup}>
                          <Text style={styles.exerciseTitle}>
                            {exerciseName(exercisePlan.exerciseId)}
                          </Text>
                          <Text style={styles.previousPerformance}>
                            {historyLoadError
                              ? 'Aiempi suoritus ei ole saatavilla'
                              : getPreviousPerformance(sessions, exercisePlan.exerciseId)}
                          </Text>
                        </View>
                        <Sortable.Handle style={styles.dragHandle}>
                          <View
                            accessible
                            accessibilityRole="button"
                            accessibilityLabel={`Raahaa ${exerciseName(exercisePlan.exerciseId)} järjestääksesi`}
                            accessibilityHint="Pidä painettuna ja vedä liike uuteen kohtaan"
                            pointerEvents="none"
                            style={styles.dragHandleContent}>
                            <View style={styles.dragDotsColumn}>
                              <View style={styles.dragDot} />
                              <View style={styles.dragDot} />
                              <View style={styles.dragDot} />
                            </View>
                            <View style={styles.dragDotsColumn}>
                              <View style={styles.dragDot} />
                              <View style={styles.dragDot} />
                              <View style={styles.dragDot} />
                            </View>
                          </View>
                        </Sortable.Handle>
                      </View>

                      <View style={styles.setColumnHeadings}>
                        <Text style={styles.setNumberHeading}>Sarja</Text>
                        <Text style={styles.setColumnHeading}>Kg</Text>
                        <Text style={styles.setColumnHeading}>Toistot</Text>
                        <View style={styles.setActionSpacer} />
                        <View style={styles.setActionSpacer} />
                      </View>

                      {exercisePlan.sets.map((set, setIndex) => (
                        <View
                          key={`${exercisePlan.exerciseId}-${setIndex}`}
                          style={styles.setRow}>
                          <Text style={styles.setNumber}>{setIndex + 1}</Text>
                          <TextInput
                            accessibilityLabel={`${exerciseName(exercisePlan.exerciseId)}, sarja ${setIndex + 1}, paino kilogrammoina`}
                            keyboardType="decimal-pad"
                            maxLength={7}
                            onChangeText={(value) =>
                              updateSet(exercisePlan.exerciseId, setIndex, 'weightKg', value)
                            }
                            placeholder="—"
                            placeholderTextColor={colors.muted}
                            style={styles.setInput}
                            value={set.weightKg}
                          />
                          <TextInput
                            accessibilityLabel={`${exerciseName(exercisePlan.exerciseId)}, sarja ${setIndex + 1}, toistot`}
                            keyboardType="number-pad"
                            maxLength={3}
                            onChangeText={(value) =>
                              updateSet(exercisePlan.exerciseId, setIndex, 'reps', value)
                            }
                            style={styles.setInput}
                            value={set.reps}
                          />
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={`Sarja ${setIndex + 1} ${set.completed ? 'tehty' : 'kesken'}`}
                            accessibilityState={{ checked: set.completed }}
                            onPress={() => toggleSetCompleted(exercisePlan.exerciseId, setIndex)}
                            style={({ pressed }) => [
                              styles.completeSetButton,
                              set.completed && styles.completeSetButtonDone,
                              pressed && styles.pressed,
                            ]}>
                            <Text
                              style={[
                                styles.completeSetText,
                                set.completed && styles.completeSetTextDone,
                              ]}>
                              {set.completed ? '✓' : '○'}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Poista sarja ${setIndex + 1}`}
                            disabled={exercisePlan.sets.length === 1}
                            onPress={() => removeSet(exercisePlan.exerciseId, setIndex)}
                            style={({ pressed }) => [
                              styles.removeSetButton,
                              exercisePlan.sets.length === 1 && styles.disabledButton,
                              pressed && styles.pressed,
                            ]}>
                            <Text style={styles.removeSetText}>−</Text>
                          </Pressable>
                        </View>
                      ))}

                      <View style={styles.exerciseFooter}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => addSet(exercisePlan.exerciseId)}
                          style={({ pressed }) => [styles.addSetButton, pressed && styles.pressed]}>
                          <Text style={styles.addSetText}>+ Lisää sarja</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Poista ${exerciseName(exercisePlan.exerciseId)} tästä treenistä`}
                          onPress={() =>
                            setExercises((current) =>
                              current.filter((item) => item.exerciseId !== exercisePlan.exerciseId),
                            )
                          }
                          style={({ pressed }) => [styles.removeExerciseButton, pressed && styles.pressed]}>
                          <Text style={styles.removeExerciseText}>Poista tästä treenistä</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </Sortable.Flex>
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isShowingExercisePicker }}
              onPress={() => setIsShowingExercisePicker((showing) => !showing)}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
              <Text style={styles.secondaryButtonText}>
                {isShowingExercisePicker ? 'Sulje liikevalitsin' : '+ Lisää liike tähän treeniin'}
              </Text>
            </Pressable>

            {isShowingExercisePicker && (
              <View style={styles.exercisePicker}>
                {exerciseLoadError && (
                  <Text accessibilityRole="alert" style={styles.warningText}>
                    {exerciseLoadError}
                  </Text>
                )}
                <ScrollView
                  horizontal
                  contentContainerStyle={styles.muscleGroupList}
                  showsHorizontalScrollIndicator={false}>
                  {MUSCLE_GROUPS.map((group) => {
                    const selected = selectedMuscleGroup === group.id;
                    return (
                      <Pressable
                        key={group.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setSelectedMuscleGroup(group.id)}
                        style={({ pressed }) => [
                          styles.muscleGroupChip,
                          selected && styles.muscleGroupChipSelected,
                          pressed && styles.pressed,
                        ]}>
                        <Text
                          style={[
                            styles.muscleGroupChipText,
                            selected && styles.muscleGroupChipTextSelected,
                          ]}>
                          {group.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.exerciseOptions}>
                  {currentExerciseOptions.length === 0 ? (
                    <Text style={styles.mutedText}>Tässä lihasryhmässä ei ole liikkeitä.</Text>
                  ) : (
                    currentExerciseOptions.map((exercise) => {
                      const alreadyAdded = exercises.some(
                        (item) => item.exerciseId === exercise.id,
                      );
                      return (
                        <Pressable
                          key={exercise.id}
                          accessibilityRole="button"
                          accessibilityState={{ disabled: alreadyAdded }}
                          disabled={alreadyAdded}
                          onPress={() => addExercise(exercise)}
                          style={({ pressed }) => [
                            styles.exerciseOption,
                            alreadyAdded && styles.exerciseOptionAdded,
                            pressed && styles.pressed,
                          ]}>
                          <Text style={styles.exerciseOptionName}>{exercise.name}</Text>
                          <Text
                            style={[
                              styles.exerciseOptionAction,
                              alreadyAdded && styles.exerciseOptionActionAdded,
                            ]}>
                            {alreadyAdded ? 'Lisätty' : 'Lisää'}
                          </Text>
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </View>
            )}

            {errorMessage && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errorMessage}
              </Text>
            )}
            {exercises.length > 0 && !areSetsValid && (
              <Text style={styles.warningText}>
                Tarkista, että jokaisessa sarjassa on positiivinen toistomäärä ja kelvollinen paino.
              </Text>
            )}
            {!hasCompletedSets && exercises.length > 0 && (
              <Text style={styles.helperText}>Merkitse vähintään yksi sarja tehdyksi.</Text>
            )}
            <View style={styles.bottomSpace} />
          </Animated.ScrollView>

          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canFinish }}
              disabled={!canFinish}
              onPress={() => void finishWorkout()}
              style={({ pressed }) => [
                styles.finishButton,
                !canFinish && styles.finishButtonDisabled,
                pressed && canFinish && styles.pressed,
              ]}>
              <Text style={styles.finishButtonText}>
                {isSaving ? 'Tallennetaan…' : 'Lopeta ja tallenna treeni'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Sortable.PortalProvider>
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
    maxWidth: MAX_CONTENT_WIDTH,
    backgroundColor: colors.background,
  },
  content: {
    gap: 18,
    paddingHorizontal: CONTENT_HORIZONTAL_PADDING,
    paddingTop: 16,
  },
  centeredContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  backButtonText: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 28,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  eyebrow: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
  },
  introCard: {
    gap: 7,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  confirmCard: {
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  mutedText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  warningText: {
    color: '#F6B96B',
    fontSize: 12,
    lineHeight: 18,
  },
  errorText: {
    color: '#FF8EA8',
    fontSize: 13,
    lineHeight: 19,
  },
  exerciseSection: {
    gap: 10,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  dragHint: {
    color: colors.muted,
    fontSize: 11,
  },
  exerciseCard: {
    gap: 12,
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  exerciseTitleGroup: {
    flex: 1,
    gap: 4,
  },
  exerciseTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  previousPerformance: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },
  dragHandle: {
    minWidth: 38,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.surfaceRaised,
  },
  dragHandleContent: {
    flexDirection: 'row',
    gap: 4,
    padding: 8,
  },
  dragDotsColumn: {
    gap: 3,
  },
  dragDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.muted,
  },
  setColumnHeadings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setNumberHeading: {
    width: 30,
    color: colors.muted,
    fontSize: 10,
    textAlign: 'center',
  },
  setColumnHeading: {
    flex: 1,
    color: colors.muted,
    fontSize: 10,
    textAlign: 'center',
  },
  setActionSpacer: {
    width: 34,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setNumber: {
    width: 30,
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  setInput: {
    flex: 1,
    minWidth: 0,
    height: 42,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  completeSetButton: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  completeSetButtonDone: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  completeSetText: {
    color: colors.muted,
    fontSize: 18,
    fontWeight: '700',
  },
  completeSetTextDone: {
    color: colors.pink,
  },
  removeSetButton: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.surfaceRaised,
  },
  removeSetText: {
    color: colors.muted,
    fontSize: 20,
    lineHeight: 22,
  },
  disabledButton: {
    opacity: 0.35,
  },
  exerciseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  addSetButton: {
    minHeight: 35,
    justifyContent: 'center',
    paddingHorizontal: 9,
  },
  addSetText: {
    color: colors.pink,
    fontSize: 12,
    fontWeight: '700',
  },
  removeExerciseButton: {
    minHeight: 35,
    justifyContent: 'center',
    paddingHorizontal: 9,
  },
  removeExerciseText: {
    color: '#FF8EA8',
    fontSize: 11,
    fontWeight: '600',
  },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#71304C',
    backgroundColor: '#171117',
  },
  secondaryButtonText: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  cancelButton: {
    minHeight: 48,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: colors.pinkTint,
  },
  cancelButtonText: {
    color: '#FF8EA8',
    fontSize: 13,
    fontWeight: '700',
  },
  exercisePicker: {
    gap: 13,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  muscleGroupList: {
    gap: 8,
  },
  muscleGroupChip: {
    minHeight: 35,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 18,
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
    fontWeight: '600',
  },
  muscleGroupChipTextSelected: {
    color: colors.pink,
  },
  exerciseOptions: {
    gap: 7,
  },
  exerciseOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceRaised,
  },
  exerciseOptionAdded: {
    opacity: 0.65,
  },
  exerciseOptionName: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
  },
  exerciseOptionAction: {
    color: colors.pink,
    fontSize: 11,
    fontWeight: '700',
  },
  exerciseOptionActionAdded: {
    color: colors.muted,
  },
  helperText: {
    color: colors.muted,
    fontSize: 11,
    textAlign: 'center',
  },
  bottomSpace: {
    height: 12,
  },
  footer: {
    paddingHorizontal: CONTENT_HORIZONTAL_PADDING,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  finishButton: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.pink,
  },
  finishButtonDisabled: {
    opacity: 0.45,
  },
  finishButtonText: {
    color: '#1A0B11',
    fontSize: 14,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.75,
  },
});
