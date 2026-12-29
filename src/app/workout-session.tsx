import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Modal,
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
  addCustomExercise,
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
  clearWorkoutSessionDraft,
  loadWorkoutSessionDraft,
  loadWorkoutSessions,
  saveWorkoutSession,
  saveWorkoutSessionDraft,
  type WorkoutSessionDraft,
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
  notes: string;
};

type SessionDialog =
  | { type: 'exit' }
  | { type: 'remove-exercise'; exerciseId: string; exerciseName: string }
  | { type: 'custom-exercise' };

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
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [draftSaveError, setDraftSaveError] = useState<string | null>(null);
  const [isShowingExercisePicker, setIsShowingExercisePicker] = useState(false);
  const [shouldPreventRemove, setShouldPreventRemove] = useState(true);
  const [dialog, setDialog] = useState<SessionDialog | null>(null);
  const [openNotesExerciseId, setOpenNotesExerciseId] = useState<string | null>(null);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [customExerciseError, setCustomExerciseError] = useState<string | null>(null);
  const [isSavingCustomExercise, setIsSavingCustomExercise] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exerciseLoadError, setExerciseLoadError] = useState<string | null>(null);
  const [historyLoadError, setHistoryLoadError] = useState<string | null>(null);
  const pendingNavigationRepeat = useRef<(() => void) | null>(null);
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
  const activeDraft = useMemo<WorkoutSessionDraft | null>(() => {
    if (!template || !sessionId || !startedAt) return null;

    return {
      sessionId,
      templateId: template.id,
      templateName: template.name,
      startedAt,
      exercises: exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        notes: exercise.notes || undefined,
        sets: exercise.sets.map((set) => ({ ...set })),
      })),
    };
  }, [exercises, sessionId, startedAt, template]);
  const activeDraftRef = useRef<WorkoutSessionDraft | null>(null);
  const draftSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disableRemovalPrevention = usePreventRemove(
    shouldPreventRemove,
    ({ repeat }) => {
      pendingNavigationRepeat.current = repeat;
      Keyboard.dismiss();
      setDialog({ type: 'exit' });
    },
  );

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidHide', () => Keyboard.dismiss());
    return () => subscription.remove();
  }, []);

  const closeDialog = () => {
    if (dialog?.type === 'exit') pendingNavigationRepeat.current = null;
    setDialog(null);
    Keyboard.dismiss();
  };

  const persistActiveDraft = async () => {
    const draft = activeDraftRef.current;
    if (!draft) return;
    if (draftSaveTimer.current !== null) {
      clearTimeout(draftSaveTimer.current);
      draftSaveTimer.current = null;
    }
    try {
      await saveWorkoutSessionDraft(draft);
      setDraftSaveError(null);
    } catch (error) {
      setDraftSaveError(
        error instanceof Error ? error.message : 'Kesken olevaa treeniä ei voitu tallentaa.',
      );
      throw error;
    }
  };

  const confirmExit = async () => {
    if (isSavingDraft) return;
    setIsSavingDraft(true);
    try {
      await persistActiveDraft();
    } catch {
      return;
    } finally {
      setIsSavingDraft(false);
    }

    const repeatNavigation = pendingNavigationRepeat.current;
    pendingNavigationRepeat.current = null;
    setShouldPreventRemove(false);
    setDialog(null);

    if (repeatNavigation) {
      repeatNavigation();
    } else {
      disableRemovalPrevention();
      router.back();
    }
  };

  useEffect(() => {
    if (isLoading || !activeDraft) return;

    const timer = setTimeout(() => {
      draftSaveTimer.current = null;
      void saveWorkoutSessionDraft(activeDraft).then(
        () => setDraftSaveError(null),
        (error: unknown) =>
          setDraftSaveError(
            error instanceof Error ? error.message : 'Kesken olevaa treeniä ei voitu tallentaa.',
          ),
      );
    }, 250);
    draftSaveTimer.current = timer;

    return () => {
      clearTimeout(timer);
      if (draftSaveTimer.current === timer) draftSaveTimer.current = null;
    };
  }, [activeDraft, isLoading]);

  useEffect(() => {
    activeDraftRef.current = activeDraft;
  }, [activeDraft]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') return;
      const draft = activeDraftRef.current;
      if (draft) {
        void saveWorkoutSessionDraft(draft).catch((error: unknown) =>
          setDraftSaveError(
            error instanceof Error ? error.message : 'Kesken olevaa treeniä ei voitu tallentaa.',
          ),
        );
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadSessionData() {
      try {
        if (!templateId) throw new Error('Treenipohjaa ei löytynyt.');

        const [savedTemplates, savedDraft] = await Promise.all([
          loadWorkoutTemplates(),
          loadWorkoutSessionDraft(templateId),
        ]);
        const savedTemplate = savedTemplates.find((item) => item.id === templateId);
        if (!savedTemplate) throw new Error('Valittu treenipohja ei ole enää tallessa.');

        const templatePlans =
          savedTemplate.exercisePlans ??
          savedTemplate.exerciseIds.map((exerciseId) => ({
            exerciseId,
            notes: undefined,
            sets: [
              { reps: 8, weightKg: null },
              { reps: 8, weightKg: null },
              { reps: 8, weightKg: null },
            ],
          }));

        if (isMounted) {
          setTemplate(savedTemplate);
          setExercises(
            savedDraft
              ? savedDraft.exercises.map((exercise) => ({
                  exerciseId: exercise.exerciseId,
                  notes: exercise.notes ?? '',
                  sets: exercise.sets.map((set) => ({ ...set })),
                }))
              : savedTemplate.exerciseIds.map((exerciseId) => {
                  const plan = templatePlans.find((item) => item.exerciseId === exerciseId);
                  return {
                    exerciseId,
                    sets: plan ? toDraftSets(plan.sets) : createDefaultSets(),
                    notes: plan?.notes ?? '',
                  };
                }),
          );
          setStartedAt(savedDraft?.startedAt ?? new Date().toISOString());
          setSessionId(savedDraft?.sessionId ?? createWorkoutSessionId());
          setIsLoading(false);
        }

        const [customExercisesResult, sessionsResult] = await Promise.allSettled([
          loadCustomExercises(),
          loadWorkoutSessions(),
        ]);
        if (customExercisesResult.status === 'fulfilled') {
          if (isMounted) setCustomExercises(customExercisesResult.value);
        } else {
          if (isMounted) {
            setExerciseLoadError(
              customExercisesResult.reason instanceof Error
                ? customExercisesResult.reason.message
                : 'Omia liikkeitä ei voitu ladata.',
            );
          }
        }
        if (sessionsResult.status === 'fulfilled') {
          if (isMounted) setSessions(sessionsResult.value);
        } else {
          if (isMounted) {
            setHistoryLoadError(
              sessionsResult.reason instanceof Error
                ? sessionsResult.reason.message
                : 'Aiempia treenejä ei voitu ladata.',
            );
          }
        }
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Treenin lataaminen epäonnistui.',
          );
          setShouldPreventRemove(false);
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

  const updateExerciseNotes = (exerciseId: string, notes: string) => {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.exerciseId === exerciseId ? { ...exercise, notes } : exercise,
      ),
    );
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
        : [...current, { exerciseId: exercise.id, sets: createDefaultSets(), notes: '' }],
    );
  };

  const handleAddCustomExercise = async () => {
    if (!customExerciseName.trim() || isSavingCustomExercise || exerciseLoadError) return;

    setIsSavingCustomExercise(true);
    setCustomExerciseError(null);
    try {
      const result = await addCustomExercise(
        customExerciseName,
        selectedMuscleGroup,
        customExercises,
      );
      setCustomExercises(result.customExercises);
      addExercise(result.exercise);
      setCustomExerciseName('');
      setDialog(null);
      Keyboard.dismiss();
    } catch (error) {
      setCustomExerciseError(
        error instanceof Error ? error.message : 'Omaa liikettä ei voitu lisätä.',
      );
    } finally {
      setIsSavingCustomExercise(false);
    }
  };

  const finishWorkout = async () => {
    if (!canFinish || !template || !startedAt || !sessionId) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const workoutExercises = exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        exerciseName: exerciseName(exercise.exerciseId),
        notes: exercise.notes.trim() ? exercise.notes : undefined,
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
          notes: undefined,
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
              notes: previousPlan?.notes,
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
      if (draftSaveTimer.current !== null) {
        clearTimeout(draftSaveTimer.current);
        draftSaveTimer.current = null;
      }
      await clearWorkoutSessionDraft(template.id);
      setShouldPreventRemove(false);
      disableRemovalPrevention();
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
                onPress={() => {
                  Keyboard.dismiss();
                  pendingNavigationRepeat.current = null;
                  setDialog({ type: 'exit' });
                }}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                <View style={styles.backArrowIcon}>
                  <View style={styles.backArrowShaft} />
                  <View style={styles.backArrowHeadTop} />
                  <View style={styles.backArrowHeadBottom} />
                </View>
              </Pressable>
              <View style={styles.headerText}>
                <Text style={styles.eyebrow}>TREENI KÄYNNISSÄ</Text>
                <Text style={styles.title}>{template?.name}</Text>
              </View>
            </View>

            {historyLoadError && (
              <Text accessibilityRole="alert" style={styles.warningText}>
                {historyLoadError}
              </Text>
            )}
            {draftSaveError && (
              <Text accessibilityRole="alert" style={styles.warningText}>
                Kesken olevan treenin tallennus epäonnistui: {draftSaveError}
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
                        <View style={styles.exerciseHeaderActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${exerciseName(exercisePlan.exerciseId)}: ${openNotesExerciseId === exercisePlan.exerciseId ? 'Piilota muistiinpano' : 'Näytä muistiinpano'}`}
                            accessibilityState={{
                              expanded: openNotesExerciseId === exercisePlan.exerciseId,
                            }}
                            onPress={() => {
                              Keyboard.dismiss();
                              setOpenNotesExerciseId((current) =>
                                current === exercisePlan.exerciseId
                                  ? null
                                  : exercisePlan.exerciseId,
                              );
                            }}
                            style={({ pressed }) => [
                              styles.noteToggleButton,
                              pressed && styles.pressed,
                            ]}>
                            <View style={styles.infoIcon}>
                              <Text style={styles.infoIconText}>i</Text>
                            </View>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Poista ${exerciseName(exercisePlan.exerciseId)} tästä treenistä`}
                            onPress={() => {
                              Keyboard.dismiss();
                              setDialog({
                                type: 'remove-exercise',
                                exerciseId: exercisePlan.exerciseId,
                                exerciseName: exerciseName(exercisePlan.exerciseId),
                              });
                            }}
                            style={({ pressed }) => [
                              styles.removeExerciseIconButton,
                              pressed && styles.pressed,
                            ]}>
                            <View style={styles.trashIcon}>
                              <View style={styles.trashIconHandle} />
                              <View style={styles.trashIconLid} />
                              <View style={styles.trashIconBody}>
                                <View style={styles.trashIconLine} />
                                <View style={styles.trashIconLine} />
                              </View>
                            </View>
                          </Pressable>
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
                      </View>
                      {openNotesExerciseId === exercisePlan.exerciseId && (
                        <View style={styles.noteEditor}>
                          <Text style={styles.noteEditorLabel}>Muistiinpano</Text>
                          <TextInput
                            accessibilityLabel={`${exerciseName(exercisePlan.exerciseId)} muistiinpano`}
                            autoCapitalize="sentences"
                            blurOnSubmit={false}
                            multiline
                            onChangeText={(value) =>
                              updateExerciseNotes(exercisePlan.exerciseId, value)
                            }
                            placeholder="Esim. laitteen säätö tai missä tapissa..."
                            placeholderTextColor={colors.muted}
                            style={styles.noteInput}
                            textAlignVertical="top"
                            value={exercisePlan.notes}
                          />
                        </View>
                      )}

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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: exerciseLoadError !== null }}
                    disabled={exerciseLoadError !== null}
                    onPress={() => {
                      setCustomExerciseName('');
                      setCustomExerciseError(null);
                      setDialog({ type: 'custom-exercise' });
                    }}
                    style={({ pressed }) => [
                      styles.createCustomExerciseButton,
                      exerciseLoadError !== null && styles.disabledButton,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.addSetText}>+ Lisää oma liike tähän ryhmään</Text>
                  </Pressable>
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

          <Modal
            animationType="fade"
            onRequestClose={() => {
              if (!isSavingCustomExercise) closeDialog();
            }}
            statusBarTranslucent
            transparent
            visible={dialog !== null}>
            <View style={styles.modalOverlay}>
              <Pressable
                accessibilityLabel="Sulje ikkuna"
                accessibilityRole="button"
                onPress={() => {
                  if (!isSavingCustomExercise) closeDialog();
                }}
                style={StyleSheet.absoluteFill}
              />
              <View
                accessibilityViewIsModal
                style={styles.dialogCard}>
                {dialog?.type === 'custom-exercise' ? (
                  <>
                    <Text style={styles.dialogTitle}>Lisää oma liike</Text>
                    <Text style={styles.dialogDescription}>
                      Liike lisätään tähän treeniin ja tallennetaan laitteen liikevalikoimaan.
                    </Text>
                    <TextInput
                      accessibilityLabel="Oman liikkeen nimi"
                      autoCapitalize="sentences"
                      autoFocus
                      maxLength={60}
                      onChangeText={(value) => {
                        setCustomExerciseName(value);
                        setCustomExerciseError(null);
                      }}
                      onSubmitEditing={() => void handleAddCustomExercise()}
                      placeholder="Liikkeen nimi"
                      placeholderTextColor={colors.muted}
                      returnKeyType="done"
                      style={styles.dialogInput}
                      value={customExerciseName}
                    />
                    {customExerciseError && (
                      <Text accessibilityRole="alert" style={styles.errorText}>
                        {customExerciseError}
                      </Text>
                    )}
                    <View style={styles.dialogActions}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isSavingCustomExercise}
                        onPress={closeDialog}
                        style={({ pressed }) => [
                          styles.dialogSecondaryButton,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.dialogSecondaryButtonText}>Peruuta</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          disabled: !customExerciseName.trim() || isSavingCustomExercise,
                        }}
                        disabled={!customExerciseName.trim() || isSavingCustomExercise}
                        onPress={() => void handleAddCustomExercise()}
                        style={({ pressed }) => [
                          styles.dialogPrimaryButton,
                          (!customExerciseName.trim() || isSavingCustomExercise) &&
                            styles.dialogButtonDisabled,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.dialogPrimaryButtonText}>
                          {isSavingCustomExercise ? 'Tallennetaan…' : 'Lisää liike'}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.dialogTitle}>
                      {dialog?.type === 'exit'
                        ? 'Keskeytetäänkö treeni?'
                        : 'Poistetaanko liike tästä treenistä?'}
                    </Text>
                    <Text style={styles.dialogDescription}>
                      {dialog?.type === 'exit'
                        ? 'Treeni tallennetaan kesken olevaksi, ja voit jatkaa sitä myöhemmin etusivulta.'
                        : `${dialog?.type === 'remove-exercise' ? dialog.exerciseName : 'Liike'} poistetaan vain tästä treenistä. Treenipohja säilyy ennallaan.`}
                    </Text>
                    <View style={styles.dialogActions}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isSavingDraft}
                        onPress={closeDialog}
                        style={({ pressed }) => [
                          styles.dialogSecondaryButton,
                          isSavingDraft && styles.disabledButton,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.dialogSecondaryButtonText}>
                          {dialog?.type === 'exit' ? 'Jatka treeniä' : 'Peruuta'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: isSavingDraft }}
                        disabled={isSavingDraft}
                        onPress={() => {
                          if (dialog?.type === 'exit') {
                            void confirmExit();
                          } else if (dialog?.type === 'remove-exercise') {
                            setExercises((current) =>
                              current.filter((item) => item.exerciseId !== dialog.exerciseId),
                            );
                            setOpenNotesExerciseId((current) =>
                              current === dialog.exerciseId ? null : current,
                            );
                            setDialog(null);
                          }
                        }}
                        style={({ pressed }) => [
                          styles.dialogDestructiveButton,
                          isSavingDraft && styles.disabledButton,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.dialogDestructiveButtonText}>
                          {dialog?.type === 'exit'
                            ? isSavingDraft
                              ? 'Tallennetaan…'
                              : 'Keskeytä treeni'
                            : 'Poista liike'}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </View>
            </View>
          </Modal>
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
  backArrowIcon: {
    width: 24,
    height: 24,
    position: 'relative',
  },
  backArrowShaft: {
    position: 'absolute',
    left: 4,
    top: 11,
    width: 15,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.text,
  },
  backArrowHeadTop: {
    position: 'absolute',
    left: 3,
    top: 7,
    width: 9,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.text,
    transform: [{ rotate: '-45deg' }],
  },
  backArrowHeadBottom: {
    position: 'absolute',
    left: 3,
    bottom: 7,
    width: 9,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.text,
    transform: [{ rotate: '45deg' }],
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  infoIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.pink,
  },
  infoIconText: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '800',
  },
  noteToggleButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  noteEditor: {
    gap: 7,
  },
  noteEditorLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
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
  exerciseHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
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
  removeExerciseIconButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#55303C',
    backgroundColor: '#28161E',
  },
  trashIcon: {
    width: 18,
    height: 20,
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  trashIconHandle: {
    position: 'absolute',
    top: 0,
    width: 7,
    height: 3,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: '#FF8EA8',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  trashIconLid: {
    width: 16,
    height: 2,
    marginBottom: 2,
    borderRadius: 2,
    backgroundColor: '#FF8EA8',
  },
  trashIconBody: {
    width: 12,
    height: 13,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingTop: 2,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: '#FF8EA8',
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  trashIconLine: {
    width: 1,
    height: 6,
    backgroundColor: '#FF8EA8',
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
    justifyContent: 'center',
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
  createCustomExerciseButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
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
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
    gap: 13,
    padding: 22,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dialogTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  dialogDescription: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  dialogInput: {
    minHeight: 48,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 76,
    maxHeight: 180,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dialogSecondaryButton: {
    minHeight: 46,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  dialogSecondaryButtonText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  dialogPrimaryButton: {
    minHeight: 46,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: colors.pink,
  },
  dialogPrimaryButtonText: {
    color: '#1A0B11',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  dialogDestructiveButton: {
    minHeight: 46,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: '#5B1D32',
  },
  dialogDestructiveButtonText: {
    color: '#FFD4E0',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  dialogButtonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
});
