import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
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
import Animated, { FadeIn, useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Sortable from 'react-native-sortables';

import { BrandColors as colors } from '@/constants/theme';
import {
  archiveCustomExercise,
  addCustomExercise,
  EXERCISE_OPTIONS,
  getCachedCustomExercises,
  getCachedExerciseOptionsByMuscleGroup,
  loadCustomExercises,
  MUSCLE_GROUPS,
  renameCustomExercise,
  type ExerciseOption,
  type PlannedExercise,
  type PlannedSet,
  type MuscleGroupId,
  type WorkoutTemplate,
} from '@/utils/workout-templates';

const FORM_CONTENT_HORIZONTAL_PADDING = 22;
const FORM_MAX_WIDTH = 560;

type SetDraft = {
  reps: string;
  weightKg: string;
};

type PlannedExerciseDraft = {
  exerciseId: string;
  sets: SetDraft[];
  notes: string;
};

type FormConfirmation = 'save' | 'exit' | null;

function createWorkoutTemplateId() {
  return `template-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getInitialPlannedExercises(template?: WorkoutTemplate): PlannedExerciseDraft[] {
  if (!template) return [];

  const plansByExerciseId = new Map(
    (template.exercisePlans ?? []).map((plan) => [plan.exerciseId, plan]),
  );

  return template.exerciseIds.map((exerciseId) => {
    const plan = plansByExerciseId.get(exerciseId);
    const sets = plan?.sets ?? [
      { reps: 8, weightKg: null },
      { reps: 8, weightKg: null },
      { reps: 8, weightKg: null },
    ];

    return {
      exerciseId,
      notes: plan?.notes ?? '',
      sets: sets.map((set) => ({
        reps: String(set.reps),
        weightKg: set.weightKg === null ? '' : String(set.weightKg),
      })),
    };
  });
}

function getDominantMuscleGroup(
  template?: WorkoutTemplate,
  customExercises: ExerciseOption[] = [],
): MuscleGroupId {
  const exercisesById = new Map(
    [...EXERCISE_OPTIONS, ...customExercises].map((exercise) => [exercise.id, exercise]),
  );
  const exerciseCounts = new Map<MuscleGroupId, number>();

  for (const exerciseId of template?.exerciseIds ?? []) {
    const exercise = exercisesById.get(exerciseId);
    if (exercise) {
      exerciseCounts.set(exercise.muscleGroup, (exerciseCounts.get(exercise.muscleGroup) ?? 0) + 1);
    }
  }

  let dominantGroup: MuscleGroupId = MUSCLE_GROUPS[0].id;
  for (const group of MUSCLE_GROUPS) {
    if ((exerciseCounts.get(group.id) ?? 0) > (exerciseCounts.get(dominantGroup) ?? 0)) {
      dominantGroup = group.id;
    }
  }
  return dominantGroup;
}

type WorkoutTemplateFormProps = {
  defaultName: string;
  initialTemplate?: WorkoutTemplate;
  onCancel: () => void;
  onSave: (template: WorkoutTemplate) => Promise<void>;
};

export function WorkoutTemplateForm({
  defaultName,
  initialTemplate,
  onCancel,
  onSave,
}: WorkoutTemplateFormProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [name, setName] = useState(initialTemplate?.name ?? '');
  const [openNotesExerciseId, setOpenNotesExerciseId] = useState<string | null>(null);
  const [plannedExercises, setPlannedExercises] = useState<PlannedExerciseDraft[]>(() =>
    getInitialPlannedExercises(initialTemplate),
  );
  const [renderedExerciseCount, setRenderedExerciseCount] = useState(() =>
    Math.min(2, initialTemplate?.exerciseIds.length ?? 0),
  );
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>(
    () => getCachedCustomExercises() ?? [],
  );
  const [initialMuscleGroup] = useState(() => getDominantMuscleGroup(initialTemplate));
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState(initialMuscleGroup);
  const hasUserSelectedMuscleGroup = useRef(false);
  const exerciseOptionsByGroup = getCachedExerciseOptionsByMuscleGroup();
  const exercisesById = useMemo(
    () => new Map([...EXERCISE_OPTIONS, ...customExercises].map((exercise) => [exercise.id, exercise])),
    [customExercises],
  );
  const [isLoadingCustomExercises, setIsLoadingCustomExercises] = useState(
    () => getCachedCustomExercises() === null,
  );
  const [isAddingCustomExercise, setIsAddingCustomExercise] = useState(false);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [isSavingCustomExercise, setIsSavingCustomExercise] = useState(false);
  const [customExerciseError, setCustomExerciseError] = useState<string | null>(null);
  const [editingCustomExerciseId, setEditingCustomExerciseId] = useState<string | null>(null);
  const [editingCustomExerciseName, setEditingCustomExerciseName] = useState('');
  const [isSavingCustomEdit, setIsSavingCustomEdit] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<FormConfirmation>(null);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const plannedExercisesWidth = Math.max(
    0,
    Math.min(windowWidth, FORM_MAX_WIDTH) - FORM_CONTENT_HORIZONTAL_PADDING * 2,
  );
  const isExerciseListReady = renderedExerciseCount >= plannedExercises.length;
  const currentExercises = exerciseOptionsByGroup.get(selectedMuscleGroup) ?? [];
  const selectedExerciseIds = plannedExercises.map((exercise) => exercise.exerciseId);
  const arePlannedSetsValid =
    plannedExercises.length > 0 &&
    plannedExercises.every(
      (exercise) =>
        exercise.sets.length > 0 &&
        exercise.sets.every((set) => {
          const reps = Number(set.reps);
          const weight = set.weightKg.trim() === '' ? null : Number(set.weightKg.replace(',', '.'));
          return (
            Number.isInteger(reps) &&
            reps > 0 &&
            (weight === null || (Number.isFinite(weight) && weight >= 0))
          );
        }),
    );
  const canSave = arePlannedSetsValid && !isSaving;
  const requestExit = useCallback(() => {
    if (isSaving) return;
    Keyboard.dismiss();
    setConfirmation('exit');
  }, [isSaving, setConfirmation]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestExit();
      return true;
    });

    return () => subscription.remove();
  }, [requestExit]);

  useEffect(() => {
    let isMounted = true;
    if (getCachedCustomExercises() !== null) {
      return () => {
        isMounted = false;
      };
    }

    loadCustomExercises()
      .then((savedExercises) => {
        if (isMounted) {
          setCustomExercises(savedExercises);
          const dominantGroup = getDominantMuscleGroup(initialTemplate, savedExercises);
          if (!hasUserSelectedMuscleGroup.current) setSelectedMuscleGroup(dominantGroup);
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setCustomExerciseError(
            error instanceof Error ? error.message : 'Omia liikkeitä ei voitu ladata.',
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingCustomExercises(false);
      });

    return () => {
      isMounted = false;
    };
  }, [initialMuscleGroup, initialTemplate]);

  useEffect(() => {
    if (renderedExerciseCount >= plannedExercises.length) return;

    let idleCallback: number | undefined;
    const frame = requestAnimationFrame(() => {
      idleCallback = requestIdleCallback(
        () => {
          setRenderedExerciseCount((current) =>
            Math.min(current + 8, plannedExercises.length),
          );
        },
        { timeout: 500 },
      );
    });

    return () => {
      cancelAnimationFrame(frame);
      if (idleCallback !== undefined) cancelIdleCallback(idleCallback);
    };
  }, [plannedExercises.length, renderedExerciseCount]);

  const toggleExercise = (exerciseId: string) => {
    setPlannedExercises((selected) =>
      selected.some((exercise) => exercise.exerciseId === exerciseId)
        ? selected.filter((exercise) => exercise.exerciseId !== exerciseId)
        : [
            ...selected,
            {
              exerciseId,
              notes: '',
              sets: [
                { reps: '8', weightKg: '' },
                { reps: '8', weightKg: '' },
                { reps: '8', weightKg: '' },
              ],
            },
          ],
    );
    setErrorMessage(null);
  };

  const updateExerciseNotes = (exerciseId: string, notes: string) => {
    setPlannedExercises((planned) =>
      planned.map((exercise) =>
        exercise.exerciseId === exerciseId ? { ...exercise, notes } : exercise,
      ),
    );
  };

  const updateSet = (
    exerciseId: string,
    setIndex: number,
    field: keyof SetDraft,
    value: string,
  ) => {
    setPlannedExercises((planned) =>
      planned.map((exercise) =>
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
    setPlannedExercises((planned) =>
      planned.map((exercise) => {
        if (exercise.exerciseId !== exerciseId) return exercise;
        const lastSet = exercise.sets[exercise.sets.length - 1];
        return { ...exercise, sets: [...exercise.sets, { ...lastSet }] };
      }),
    );
  };

  const removeSet = (exerciseId: string, setIndex: number) => {
    setPlannedExercises((planned) =>
      planned.map((exercise) =>
        exercise.exerciseId === exerciseId && exercise.sets.length > 1
          ? { ...exercise, sets: exercise.sets.filter((_, index) => index !== setIndex) }
          : exercise,
      ),
    );
  };

  const handleAddCustomExercise = useCallback(async () => {
    if (!customExerciseName.trim() || isSavingCustomExercise || isLoadingCustomExercises) return;

    setIsSavingCustomExercise(true);
    setCustomExerciseError(null);
    try {
      const result = await addCustomExercise(
        customExerciseName,
        selectedMuscleGroup,
        customExercises,
      );
      Keyboard.dismiss();
      setCustomExercises(result.customExercises);
      setPlannedExercises((selected) =>
        selected.some((exercise) => exercise.exerciseId === result.exercise.id)
          ? selected
          : [
              ...selected,
              {
                exerciseId: result.exercise.id,
                notes: '',
                sets: [
                  { reps: '8', weightKg: '' },
                  { reps: '8', weightKg: '' },
                  { reps: '8', weightKg: '' },
                ],
              },
            ],
      );
      setCustomExerciseName('');
      setIsAddingCustomExercise(false);
    } catch (error) {
      setCustomExerciseError(
        error instanceof Error ? error.message : 'Omaa liikettä ei voitu tallentaa.',
      );
    } finally {
      setIsSavingCustomExercise(false);
    }
  }, [
    customExerciseName,
    customExercises,
    isLoadingCustomExercises,
    isSavingCustomExercise,
    setCustomExerciseError,
    setCustomExerciseName,
    setCustomExercises,
    setIsAddingCustomExercise,
    setIsSavingCustomExercise,
    setPlannedExercises,
    selectedMuscleGroup,
  ]);

  useEffect(() => {
    if (!isAddingCustomExercise || !customExerciseName.trim() || isSavingCustomExercise) return;

    const subscription = Keyboard.addListener('keyboardDidHide', () => {
      void handleAddCustomExercise();
    });

    return () => subscription.remove();
  }, [
    customExerciseName,
    handleAddCustomExercise,
    isAddingCustomExercise,
    isSavingCustomExercise,
  ]);

  const retryLoadingCustomExercises = async () => {
    setIsLoadingCustomExercises(true);
    setCustomExerciseError(null);
    try {
      setCustomExercises(await loadCustomExercises());
    } catch (error) {
      setCustomExerciseError(
        error instanceof Error ? error.message : 'Omia liikkeitä ei voitu ladata.',
      );
    } finally {
      setIsLoadingCustomExercises(false);
    }
  };

  const handleRenameCustomExercise = async () => {
    if (!editingCustomExerciseId || !editingCustomExerciseName.trim() || isSavingCustomEdit) return;

    setIsSavingCustomEdit(true);
    setCustomExerciseError(null);
    try {
      setCustomExercises(
        await renameCustomExercise(
          editingCustomExerciseId,
          editingCustomExerciseName,
          customExercises,
        ),
      );
      setEditingCustomExerciseId(null);
      setEditingCustomExerciseName('');
    } catch (error) {
      setCustomExerciseError(
        error instanceof Error ? error.message : 'Liikkeen nimen tallennus epäonnistui.',
      );
    } finally {
      setIsSavingCustomEdit(false);
    }
  };

  const handleArchiveCustomExercise = async () => {
    if (!editingCustomExerciseId || isSavingCustomEdit) return;

    setIsSavingCustomEdit(true);
    setCustomExerciseError(null);
    try {
      const archivedExerciseId = editingCustomExerciseId;
      setCustomExercises(await archiveCustomExercise(archivedExerciseId, customExercises));
      setPlannedExercises((planned) =>
        planned.filter((exercise) => exercise.exerciseId !== archivedExerciseId),
      );
      setEditingCustomExerciseId(null);
      setEditingCustomExerciseName('');
    } catch (error) {
      setCustomExerciseError(
        error instanceof Error ? error.message : 'Liikettä ei voitu poistaa valinnoista.',
      );
    } finally {
      setIsSavingCustomEdit(false);
    }
  };

  const handleSave = async () => {
    if (!canSave) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      await onSave({
        id: initialTemplate?.id ?? createWorkoutTemplateId(),
        name: name.trim() || initialTemplate?.name || defaultName,
        exerciseIds: selectedExerciseIds,
        exercisePlans: plannedExercises.map(
          (exercise): PlannedExercise => ({
            exerciseId: exercise.exerciseId,
            notes: exercise.notes.trim() ? exercise.notes : undefined,
            sets: exercise.sets.map(
              (set): PlannedSet => ({
                reps: Number(set.reps),
                weightKg:
                  set.weightKg.trim() === '' ? null : Number(set.weightKg.replace(',', '.')),
              }),
            ),
          }),
        ),
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Treenipohjan tallennus epäonnistui.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const confirmAction = () => {
    if (confirmation === 'exit') {
      setConfirmation(null);
      onCancel();
      return;
    }

    if (confirmation === 'save') {
      setConfirmation(null);
      void handleSave();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Sortable.PortalProvider enabled>
        <Animated.View entering={FadeIn.duration(160)} style={styles.screen}>
          <Animated.ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="never"
            showsVerticalScrollIndicator={false}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Takaisin etusivulle"
            onPress={requestExit}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Text style={styles.backArrow}>‹</Text>
            <Text style={styles.backLabel}>Takaisin</Text>
          </Pressable>

          <View style={styles.heading}>
            <Text style={styles.eyebrow}>
              {initialTemplate ? 'MUOKKAA POHJAA' : 'UUSI POHJA'}
            </Text>
            <Text style={styles.title}>
              {initialTemplate ? 'Muokkaa treenipohjaa' : 'Luo treenipohja'}
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Pohjan nimi</Text>
            <TextInput
              accessibilityLabel="Treenipohjan nimi"
              autoCapitalize="sentences"
              maxLength={40}
              onChangeText={(value) => {
                setName(value);
                setErrorMessage(null);
              }}
              placeholder={defaultName}
              placeholderTextColor={colors.muted}
              returnKeyType="done"
              style={styles.textInput}
              value={name}
            />
          </View>

          <View style={styles.exerciseSection}>
            <View style={styles.exerciseHeading}>
              <Text style={styles.fieldLabel}>Valitse liikkeet</Text>
              <Text style={styles.selectionCount}>{selectedExerciseIds.length} valittu</Text>
            </View>
            <ScrollView
              contentContainerStyle={styles.muscleGroupList}
              horizontal
              showsHorizontalScrollIndicator={false}>
              {MUSCLE_GROUPS.map((group) => {
                const isSelected = selectedMuscleGroup === group.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    key={group.id}
                    onPress={() => {
                      hasUserSelectedMuscleGroup.current = true;
                      setSelectedMuscleGroup(group.id);
                      setIsAddingCustomExercise(false);
                      setCustomExerciseName('');
                      setEditingCustomExerciseId(null);
                      setEditingCustomExerciseName('');
                      setCustomExerciseError(null);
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
            <Text style={styles.activeMuscleGroup}>
              {MUSCLE_GROUPS.find((group) => group.id === selectedMuscleGroup)?.name}
            </Text>
            {isLoadingCustomExercises && (
              <Text style={styles.loadingExercises}>Ladataan omia liikkeitä…</Text>
            )}
            {customExerciseError && (
              <View style={styles.exerciseErrorCard}>
                <Text style={styles.exerciseErrorText}>{customExerciseError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void retryLoadingCustomExercises()}
                  style={({ pressed }) => pressed && styles.pressed}>
                  <Text style={styles.retryText}>Yritä uudelleen</Text>
                </Pressable>
              </View>
            )}
            <View style={styles.exerciseList}>
              {currentExercises.map((exercise) => {
                const isSelected = selectedExerciseIds.includes(exercise.id);
                const isCustomExercise = exercise.id.startsWith('custom-');
                const isEditing = editingCustomExerciseId === exercise.id;
                return (
                  <View key={exercise.id} style={styles.exerciseOptionWrapper}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                      delayLongPress={450}
                      onLongPress={
                        isCustomExercise
                          ? () => {
                              setEditingCustomExerciseId(exercise.id);
                              setEditingCustomExerciseName(exercise.name);
                              setIsAddingCustomExercise(false);
                              setCustomExerciseName('');
                              setCustomExerciseError(null);
                            }
                          : undefined
                      }
                      onPress={() => toggleExercise(exercise.id)}
                      style={({ pressed }) => [
                        styles.exerciseOption,
                        isSelected && styles.exerciseOptionSelected,
                        pressed && styles.pressed,
                      ]}>
                      <Text
                        style={[styles.exerciseName, isSelected && styles.exerciseNameSelected]}>
                        {exercise.name}
                      </Text>
                      <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                        {isSelected && <Text style={styles.checkmark}>✓</Text>}
                      </View>
                    </Pressable>
                    {isEditing && (
                      <View style={styles.editExerciseCard}>
                        <TextInput
                          accessibilityLabel="Muokkaa liikkeen nimeä"
                          autoCapitalize="sentences"
                          maxLength={60}
                          onChangeText={(value) => {
                            setEditingCustomExerciseName(value);
                            setCustomExerciseError(null);
                          }}
                          placeholder="Liikkeen nimi"
                          placeholderTextColor={colors.muted}
                          returnKeyType="done"
                          style={styles.textInput}
                          value={editingCustomExerciseName}
                        />
                        <View style={styles.customExerciseActions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={
                              !editingCustomExerciseName.trim() ||
                              isSavingCustomEdit ||
                              customExerciseError !== null
                            }
                            onPress={() => void handleRenameCustomExercise()}
                            style={({ pressed }) => [
                              styles.editExerciseButton,
                              (!editingCustomExerciseName.trim() ||
                                isSavingCustomEdit ||
                                customExerciseError !== null) &&
                                styles.addExerciseButtonDisabled,
                              pressed && styles.pressed,
                            ]}>
                            <Text style={styles.addExerciseButtonText}>Tallenna nimi</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={isSavingCustomEdit}
                            onPress={() => void handleArchiveCustomExercise()}
                            style={({ pressed }) => [
                              styles.archiveExerciseButton,
                              pressed && styles.pressed,
                            ]}>
                            <Text style={styles.archiveExerciseText}>Poista listalta</Text>
                          </Pressable>
                        </View>
                        <Text style={styles.archiveHint}>
                          Poistaminen piilottaa liikkeen uusista valinnoista mutta säilyttää sen
                          vanhoissa treenipohjissa.
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
            <Text style={styles.longPressHint}>
              Paina omaa liikettä pitkään muokataksesi sitä tai poistaaksesi sen listalta.
            </Text>
            {isAddingCustomExercise ? (
              <View style={styles.addExerciseForm}>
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
                  placeholder="Kirjoita liikkeen nimi"
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  style={styles.textInput}
                  value={customExerciseName}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={
                    !customExerciseName.trim() ||
                    isSavingCustomExercise ||
                    isLoadingCustomExercises ||
                    customExerciseError !== null
                  }
                  onPress={() => void handleAddCustomExercise()}
                  style={({ pressed }) => [
                    styles.addExerciseButton,
                    (!customExerciseName.trim() ||
                      isSavingCustomExercise ||
                      isLoadingCustomExercises ||
                      customExerciseError !== null) &&
                      styles.addExerciseButtonDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.addExerciseButtonText}>
                    {isSavingCustomExercise ? 'Tallennetaan…' : 'Lisää ja valitse liike'}
                  </Text>
                </Pressable>
                <Text style={styles.customExerciseHint}>
                  Kun suljet näppäimistön, liike tallentuu ja tulee valituksi.
                </Text>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={isLoadingCustomExercises || customExerciseError !== null}
                onPress={() => setIsAddingCustomExercise(true)}
                style={({ pressed }) => [
                  styles.otherExerciseButton,
                  (isLoadingCustomExercises || customExerciseError !== null) &&
                    styles.addExerciseButtonDisabled,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.otherExercisePlus}>+</Text>
                <Text style={styles.otherExerciseText}>Muu liike tähän ryhmään</Text>
              </Pressable>
            )}
          </View>

          {plannedExercises.length > 0 && (
            <View style={styles.plannedExercisesSection}>
              <View style={styles.exerciseHeading}>
                <Text style={styles.fieldLabel}>Sarjat ja painot</Text>
                <Text style={styles.selectionCount}>{plannedExercises.length} liikettä</Text>
              </View>
              <Text style={styles.dragHint}>
                {isExerciseListReady
                  ? 'Pidä kiinni kahvasta ja vedä liike uuteen kohtaan.'
                  : 'Valmistellaan liikejärjestystä…'}
              </Text>
              <Sortable.Flex
                customHandle
                flexDirection="column"
                flexWrap="nowrap"
                width={plannedExercisesWidth || 'fill'}
                gap={12}
                sortEnabled={isExerciseListReady}
                scrollableRef={scrollRef}
                dragActivationDelay={180}
                activeItemScale={1.02}
                inactiveItemOpacity={1}
                onDragEnd={({ order }) =>
                  setPlannedExercises((current) => order(current))
                }>
                {plannedExercises.slice(0, renderedExerciseCount).map((exercisePlan) => {
                  const exercise = exercisesById.get(exercisePlan.exerciseId);
                  return (
                    <View
                      key={exercisePlan.exerciseId}
                      style={[
                        styles.plannedExerciseCard,
                        { width: plannedExercisesWidth || '100%' },
                      ]}>
                        <View style={styles.plannedExerciseHeading}>
                          <Text style={styles.plannedExerciseName}>
                            {exercise?.name ?? exercisePlan.exerciseId}
                          </Text>
                          <View style={styles.plannedExerciseActions}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${exercise?.name ?? 'Liike'}: ${openNotesExerciseId === exercisePlan.exerciseId ? 'Piilota muistiinpano' : 'Näytä muistiinpano'}`}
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
                            <Sortable.Handle style={styles.dragHandle}>
                              <View
                                accessible
                                accessibilityRole="button"
                                accessibilityLabel={`Raahaa ${exercise?.name ?? 'liike'} järjestääksesi`}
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
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Poista ${exercise?.name ?? 'liike'} pohjasta`}
                              onPress={() => toggleExercise(exercisePlan.exerciseId)}
                              style={({ pressed }) => pressed && styles.pressed}>
                              <Text style={styles.removeExerciseText}>Poista pohjasta</Text>
                            </Pressable>
                          </View>
                        </View>
                        <Text style={styles.previousPerformance}>
                          Aiempi suoritus: ei vielä kirjattuja treenejä
                        </Text>
                        {openNotesExerciseId === exercisePlan.exerciseId && (
                          <View style={styles.noteEditor}>
                            <Text style={styles.noteEditorLabel}>Muistiinpano</Text>
                            <TextInput
                              accessibilityLabel={`${exercise?.name ?? 'Liikkeen'} muistiinpano`}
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
                          <View style={styles.removeSetSpacer} />
                        </View>
                        {exercisePlan.sets.map((set, setIndex) => (
                          <View
                            key={`${exercisePlan.exerciseId}-${setIndex}`}
                            style={styles.setRow}>
                            <Text style={styles.setNumber}>{setIndex + 1}</Text>
                            <TextInput
                              accessibilityLabel={`${exercise?.name ?? 'Liike'}, sarja ${setIndex + 1}, paino kilogrammoina`}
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
                              accessibilityLabel={`${exercise?.name ?? 'Liike'}, sarja ${setIndex + 1}, toistot`}
                              keyboardType="number-pad"
                              maxLength={3}
                              onChangeText={(value) =>
                                updateSet(exercisePlan.exerciseId, setIndex, 'reps', value)
                              }
                              style={styles.setInput}
                              value={set.reps}
                            />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Poista sarja ${setIndex + 1}`}
                              disabled={exercisePlan.sets.length === 1}
                              onPress={() => removeSet(exercisePlan.exerciseId, setIndex)}
                              style={({ pressed }) => [
                                styles.removeSetButton,
                                exercisePlan.sets.length === 1 &&
                                  styles.removeSetButtonDisabled,
                                pressed && styles.pressed,
                              ]}>
                              <Text style={styles.removeSetText}>−</Text>
                            </Pressable>
                          </View>
                        ))}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => addSet(exercisePlan.exerciseId)}
                          style={({ pressed }) => [
                            styles.addSetButton,
                            pressed && styles.pressed,
                          ]}>
                          <Text style={styles.addSetText}>+ Lisää sarja</Text>
                        </Pressable>
                      </View>
                  );
                })}
              </Sortable.Flex>
            </View>
          )}

          {errorMessage && (
            <Text accessibilityRole="alert" style={styles.errorMessage}>
              {errorMessage}
            </Text>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={!canSave}
            onPress={() => {
              Keyboard.dismiss();
              setConfirmation('save');
            }}
            style={({ pressed }) => [
              styles.saveButton,
              !canSave && styles.saveButtonDisabled,
              pressed && canSave && styles.pressed,
            ]}>
            <Text style={styles.saveButtonText}>
              {isSaving
                ? 'Tallennetaan…'
                : initialTemplate
                  ? 'Tallenna muutokset'
                  : 'Tallenna treenipohja'}
            </Text>
          </Pressable>
          {!arePlannedSetsValid && plannedExercises.length > 0 && (
            <Text style={styles.errorMessage}>
              Tarkista, että jokaisessa sarjassa on positiivinen toistomäärä ja kelvollinen paino.
            </Text>
          )}
          <Text style={styles.helperText}>
            {initialTemplate
              ? 'Muutokset vaikuttavat pohjan seuraaviin treeneihin.'
              : 'Pohja tallennetaan tälle laitteelle.'}
          </Text>
          </Animated.ScrollView>
        </Animated.View>
        <Modal
          animationType="fade"
          onRequestClose={() => setConfirmation(null)}
          statusBarTranslucent
          transparent
          visible={confirmation !== null}>
          <View style={styles.confirmationOverlay}>
            <Pressable
              accessibilityLabel="Sulje vahvistus"
              accessibilityRole="button"
              onPress={() => setConfirmation(null)}
              style={StyleSheet.absoluteFill}
            />
            <View accessibilityViewIsModal style={styles.confirmationCard}>
              <Text style={styles.confirmationTitle}>
                {confirmation === 'save'
                  ? initialTemplate
                    ? 'Tallennetaanko muutokset?'
                    : 'Tallennetaanko treenipohja?'
                  : initialTemplate
                    ? 'Poistutaanko treenipohjan muokkauksesta?'
                    : 'Poistutaanko treenipohjan luonnista?'}
              </Text>
              <Text style={styles.confirmationDescription}>
                {confirmation === 'save'
                  ? initialTemplate
                    ? 'Muutokset tallentuvat tähän pohjaan seuraavia treenejä varten.'
                    : 'Treenipohja tallennetaan tälle laitteelle.'
                  : `Tallentamattomat muutokset katoavat. Haluatko varmasti poistua ${initialTemplate ? 'muokkauksesta' : 'luonnista'}?`}
              </Text>
              <View style={styles.confirmationActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConfirmation(null)}
                  style={({ pressed }) => [
                    styles.confirmationSecondaryButton,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.confirmationSecondaryText}>
                    {confirmation === 'save' ? 'Palaa muokkaukseen' : 'Jatka muokkausta'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={confirmAction}
                  style={({ pressed }) => [
                    confirmation === 'save'
                      ? styles.confirmationPrimaryButton
                      : styles.confirmationExitButton,
                    pressed && styles.pressed,
                  ]}>
                  <Text
                    style={
                      confirmation === 'save'
                        ? styles.confirmationPrimaryText
                        : styles.confirmationExitText
                    }>
                    {confirmation === 'save' ? 'Tallenna' : 'Poistu etusivulle'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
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
    maxWidth: FORM_MAX_WIDTH,
  },
  content: {
    paddingHorizontal: FORM_CONTENT_HORIZONTAL_PADDING,
    paddingTop: 12,
    paddingBottom: 30,
    gap: 22,
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingRight: 10,
  },
  backArrow: {
    color: colors.pink,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '500',
  },
  backLabel: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    gap: 6,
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
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  fieldGroup: {
    gap: 10,
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  textInput: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 15,
  },
  exerciseSection: {
    gap: 12,
  },
  muscleGroupList: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 22,
  },
  muscleGroupChip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  muscleGroupChipSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  muscleGroupChipText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  muscleGroupChipTextSelected: {
    color: colors.pink,
  },
  activeMuscleGroup: {
    marginTop: 1,
    marginBottom: -4,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  loadingExercises: {
    color: colors.muted,
    fontSize: 12,
  },
  exerciseErrorCard: {
    gap: 5,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  exerciseErrorText: {
    color: '#FF8FAF',
    fontSize: 12,
    lineHeight: 18,
  },
  retryText: {
    color: colors.pink,
    fontSize: 12,
    fontWeight: '700',
  },
  exerciseHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectionCount: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  exerciseList: {
    gap: 8,
  },
  exerciseOptionWrapper: {
    gap: 7,
  },
  exerciseOption: {
    minHeight: 54,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  exerciseOptionSelected: {
    borderColor: '#71304C',
    backgroundColor: '#1D141B',
  },
  exerciseName: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
  exerciseNameSelected: {
    color: colors.text,
  },
  editExerciseCard: {
    gap: 9,
    padding: 12,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  customExerciseActions: {
    flexDirection: 'row',
    gap: 8,
  },
  editExerciseButton: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.pinkTint,
    borderWidth: 1,
    borderColor: '#71304C',
  },
  archiveExerciseButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  archiveExerciseText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  archiveHint: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  longPressHint: {
    marginTop: -4,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  otherExerciseButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#71304C',
    backgroundColor: '#171117',
  },
  otherExercisePlus: {
    color: colors.pink,
    fontSize: 20,
    lineHeight: 23,
    fontWeight: '600',
  },
  otherExerciseText: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  addExerciseForm: {
    gap: 9,
  },
  addExerciseButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.pinkTint,
    borderWidth: 1,
    borderColor: '#71304C',
  },
  addExerciseButtonDisabled: {
    opacity: 0.45,
  },
  addExerciseButtonText: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  customExerciseHint: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  plannedExercisesSection: {
    gap: 12,
    width: '100%',
  },
  dragHint: {
    marginTop: -6,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  plannedExerciseCard: {
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  plannedExerciseHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  plannedExerciseName: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  plannedExerciseActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  dragHandle: {
    width: 40,
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 11,
    backgroundColor: colors.surfaceRaised,
  },
  dragHandleContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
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
  removeExerciseText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  previousPerformance: {
    color: colors.muted,
    fontSize: 11,
  },
  setColumnHeadings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  setNumberHeading: {
    width: 42,
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  setColumnHeading: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    width: 66,
  },
  removeSetSpacer: {
    width: 30,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setNumber: {
    width: 42,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  setInput: {
    width: 66,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 14,
    textAlign: 'center',
  },
  removeSetButton: {
    width: 30,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeSetButtonDisabled: {
    opacity: 0.3,
  },
  removeSetText: {
    color: colors.muted,
    fontSize: 22,
    lineHeight: 26,
  },
  addSetButton: {
    alignSelf: 'flex-start',
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  addSetText: {
    color: colors.pink,
    fontSize: 12,
    fontWeight: '700',
  },
  checkbox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  checkboxSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pink,
  },
  checkmark: {
    color: '#1A0B11',
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '900',
  },
  errorMessage: {
    color: '#FF8FAF',
    fontSize: 13,
    lineHeight: 19,
  },
  saveButton: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: colors.pink,
  },
  saveButtonDisabled: {
    opacity: 0.45,
  },
  saveButtonText: {
    color: '#1A0B11',
    fontSize: 15,
    fontWeight: '800',
  },
  helperText: {
    marginTop: -14,
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
  },
  confirmationOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
  },
  confirmationCard: {
    width: '100%',
    maxWidth: 420,
    gap: 13,
    padding: 22,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  noteInput: {
    minHeight: 76,
    maxHeight: 180,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  confirmationTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  confirmationDescription: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  confirmationActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  confirmationSecondaryButton: {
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
  confirmationSecondaryText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  confirmationPrimaryButton: {
    minHeight: 46,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: colors.pink,
  },
  confirmationPrimaryText: {
    color: '#1A0B11',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  confirmationExitButton: {
    minHeight: 46,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: '#5B1D32',
  },
  confirmationExitText: {
    color: '#FFD4E0',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
