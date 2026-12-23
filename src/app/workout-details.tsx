import {
  useFocusEffect,
  useLocalSearchParams,
  usePreventRemove,
  useRouter,
} from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandColors as colors } from '@/constants/theme';
import {
  EXERCISE_OPTIONS,
  loadCustomExercises,
  type ExerciseOption,
} from '@/utils/workout-templates';
import {
  loadWorkoutSessions,
  updateWorkoutSession,
  type WorkoutSessionRecord,
  type WorkoutSessionSet,
} from '@/utils/workout-sessions';

type SetEditDraft = {
  reps: string;
  weightKg: string;
  completed: boolean;
};

type ExerciseEditDraft = {
  exerciseId: string;
  exerciseName: string;
  notes: string;
  sets: SetEditDraft[];
};

type WorkoutEditDraft = {
  exercises: ExerciseEditDraft[];
};

function createEditDraft(session: WorkoutSessionRecord): WorkoutEditDraft {
  return {
    exercises: session.exercises.map((exercise) => ({
      exerciseId: exercise.exerciseId,
      exerciseName: exercise.exerciseName ?? '',
      notes: exercise.notes ?? '',
      sets: exercise.sets.map((set) => ({
        reps: String(set.reps),
        weightKg: set.weightKg === null ? '' : String(set.weightKg),
        completed: set.completed,
      })),
    })),
  };
}

function parseSet(set: SetEditDraft): WorkoutSessionSet | null {
  const reps = Number(set.reps);
  const weightKg = set.weightKg.trim() === '' ? null : Number(set.weightKg.replace(',', '.'));

  if (
    !Number.isInteger(reps) ||
    reps <= 0 ||
    (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 0))
  ) {
    return null;
  }

  return { reps, weightKg, completed: set.completed };
}

function formatWorkoutDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Päivämäärä ei saatavilla';
  return date.toLocaleString('fi-FI', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function WorkoutDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const [session, setSession] = useState<WorkoutSessionRecord | null>(null);
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>([]);
  const [editDraft, setEditDraft] = useState<WorkoutEditDraft | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [openNotesExerciseIndex, setOpenNotesExerciseIndex] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exerciseLoadError, setExerciseLoadError] = useState<string | null>(null);
  const [isExitConfirmationVisible, setIsExitConfirmationVisible] = useState(false);
  const pendingNavigationRepeat = useRef<(() => void) | null>(null);
  const disableRemovalPrevention = usePreventRemove(isEditing, ({ repeat }) => {
    pendingNavigationRepeat.current = repeat;
    Keyboard.dismiss();
    setIsExitConfirmationVisible(true);
  });

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;

      async function loadDetails() {
        setIsLoading(true);
        setErrorMessage(null);
        setExerciseLoadError(null);
        try {
          if (!sessionId) throw new Error('Treenin tunnistetta ei löytynyt.');
          const savedSessions = await loadWorkoutSessions();
          const savedSession = savedSessions.find((item) => item.id === sessionId);
          if (!savedSession) throw new Error('Valittua treeniä ei löytynyt historiasta.');
          if (isFocused) {
            setSession(savedSession);
            setEditDraft(null);
            setIsEditing(false);
            setOpenNotesExerciseIndex(null);
          }
        } catch (error) {
          if (isFocused) {
            setErrorMessage(
              error instanceof Error ? error.message : 'Treenin tietoja ei voitu ladata.',
            );
          }
        }

        try {
          const savedExercises = await loadCustomExercises();
          if (isFocused) setCustomExercises(savedExercises);
        } catch (error) {
          if (isFocused) {
            setExerciseLoadError(
              error instanceof Error ? error.message : 'Omia liikkeitä ei voitu ladata.',
            );
          }
        }

        if (isFocused) setIsLoading(false);
      }

      void loadDetails();
      return () => {
        isFocused = false;
      };
    }, [sessionId]),
  );

  const canSave =
    editDraft !== null &&
    editDraft.exercises.length > 0 &&
    editDraft.exercises.every(
      (exercise) =>
        exercise.sets.length > 0 && exercise.sets.every((set) => parseSet(set) !== null),
    );

  const getExerciseName = (exerciseId: string, savedName?: string) =>
    savedName ||
    [...EXERCISE_OPTIONS, ...customExercises].find((exercise) => exercise.id === exerciseId)
      ?.name ||
    exerciseId;

  const updateSet = (
    exerciseIndex: number,
    setIndex: number,
    field: 'reps' | 'weightKg',
    value: string,
  ) => {
    setEditDraft((current) =>
      current
        ? {
            exercises: current.exercises.map((exercise, currentExerciseIndex) =>
              currentExerciseIndex === exerciseIndex
                ? {
                    ...exercise,
                    sets: exercise.sets.map((set, currentSetIndex) =>
                      currentSetIndex === setIndex ? { ...set, [field]: value } : set,
                    ),
                  }
                : exercise,
            ),
          }
        : current,
    );
    setErrorMessage(null);
  };

  const updateExerciseNotes = (exerciseIndex: number, notes: string) => {
    setEditDraft((current) =>
      current
        ? {
            exercises: current.exercises.map((exercise, index) =>
              index === exerciseIndex ? { ...exercise, notes } : exercise,
            ),
          }
        : current,
    );
  };

  const requestDiscardChanges = () => {
    Keyboard.dismiss();
    pendingNavigationRepeat.current = null;
    setIsExitConfirmationVisible(true);
  };

  const cancelDiscardChanges = () => {
    pendingNavigationRepeat.current = null;
    setIsExitConfirmationVisible(false);
    Keyboard.dismiss();
  };

  const confirmDiscardChanges = () => {
    if (isSaving) return;
    const repeatNavigation = pendingNavigationRepeat.current;
    pendingNavigationRepeat.current = null;
    setIsExitConfirmationVisible(false);
    setEditDraft(null);
    setIsEditing(false);
    setErrorMessage(null);
    disableRemovalPrevention();

    if (repeatNavigation) repeatNavigation();
  };

  const handleSave = async () => {
    if (!session || !editDraft || !canSave || isSaving) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const updatedSession: WorkoutSessionRecord = {
        ...session,
        exercises: editDraft.exercises.map((exercise) => {
          const sets = exercise.sets.map(parseSet);
          if (sets.some((set) => set === null)) {
            throw new Error('Tarkista sarjojen painot ja toistomäärät.');
          }
          return {
            exerciseId: exercise.exerciseId,
            exerciseName: exercise.exerciseName || undefined,
            notes: exercise.notes.trim() ? exercise.notes : undefined,
            sets: sets.filter((set): set is WorkoutSessionSet => set !== null),
          };
        }),
      };

      await updateWorkoutSession(updatedSession);
      setSession(updatedSession);
      setEditDraft(null);
      setIsEditing(false);
      setOpenNotesExerciseIndex(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Treenin muutoksia ei voitu tallentaa.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.mutedText}>Ladataan treenin tietoja…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session || errorMessage) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {errorMessage ?? 'Treeniä ei löytynyt.'}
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

  const displayedExercises: ExerciseEditDraft[] =
    isEditing && editDraft
      ? editDraft.exercises
      : session.exercises.map((exercise) => ({
          exerciseId: exercise.exerciseId,
          exerciseName: exercise.exerciseName ?? '',
          notes: exercise.notes ?? '',
          sets: exercise.sets.map((set) => ({
            reps: String(set.reps),
            weightKg: set.weightKg === null ? '' : String(set.weightKg),
            completed: set.completed,
          })),
        }));

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Takaisin treenihistoriaan"
            onPress={() => {
              Keyboard.dismiss();
              router.back();
            }}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Text style={styles.backArrow}>‹</Text>
            <Text style={styles.backLabel}>Takaisin</Text>
          </Pressable>

          <View style={styles.heading}>
            <Text style={styles.eyebrow}>TREENIN TULOKSET</Text>
            <Text style={styles.title}>{session.templateName}</Text>
            <Text style={styles.subtitle}>{formatWorkoutDate(session.completedAt)}</Text>
          </View>

          {!isEditing && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditDraft(createEditDraft(session));
                setOpenNotesExerciseIndex(null);
                setIsEditing(true);
              }}
              style={({ pressed }) => [styles.editResultsButton, pressed && styles.pressed]}>
              <Text style={styles.editResultsButtonText}>Muokkaa tuloksia</Text>
            </Pressable>
          )}

          {isEditing && (
            <Text style={styles.editHint}>
              Muokkaustila on päällä. Muutokset tallentuvat vasta painamalla Tallenna muutokset.
            </Text>
          )}
          {errorMessage && (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {errorMessage}
            </Text>
          )}
          {exerciseLoadError && (
            <Text accessibilityRole="alert" style={styles.warningText}>
              {exerciseLoadError} Osa liikkeistä näytetään tunnisteellaan.
            </Text>
          )}

          {displayedExercises.map((exercise, exerciseIndex) => {
            const exerciseName = getExerciseName(exercise.exerciseId, exercise.exerciseName);
            const displayedSets = exercise.sets
              .map((set, setIndex) => ({ set, setIndex }))
              .filter(({ set }) => isEditing || set.completed);
            return (
                <View key={`${exercise.exerciseId}-${exerciseIndex}`} style={styles.exerciseCard}>
                  <View style={styles.exerciseHeader}>
                    <Text style={styles.exerciseTitle}>{exerciseName}</Text>
                    {(isEditing || exercise.notes) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${exerciseName}: ${openNotesExerciseIndex === exerciseIndex ? 'Piilota muistiinpano' : 'Näytä muistiinpano'}`}
                        accessibilityState={{
                          expanded: openNotesExerciseIndex === exerciseIndex,
                        }}
                        onPress={() =>
                          setOpenNotesExerciseIndex((current) =>
                            current === exerciseIndex ? null : exerciseIndex,
                          )
                        }
                        style={({ pressed }) => [
                          styles.noteToggleButton,
                          pressed && styles.pressed,
                        ]}>
                        <View style={styles.infoIcon}>
                          <Text style={styles.infoIconText}>i</Text>
                        </View>
                      </Pressable>
                    ) : null}
                  </View>
                  {isEditing && openNotesExerciseIndex === exerciseIndex ? (
                    <>
                      <Text style={styles.fieldLabel}>Liikekohtainen muistiinpano</Text>
                      <TextInput
                        accessibilityLabel={`${exerciseName} muistiinpano`}
                        autoCapitalize="sentences"
                        blurOnSubmit={false}
                        multiline
                        onChangeText={(value) => updateExerciseNotes(exerciseIndex, value)}
                        placeholder="Esim. laitteen säätö tai missä tapissa..."
                        placeholderTextColor={colors.muted}
                        style={styles.noteInput}
                        textAlignVertical="top"
                        value={exercise.notes ?? ''}
                      />
                    </>
                  ) : !isEditing &&
                    exercise.notes &&
                    openNotesExerciseIndex === exerciseIndex ? (
                    <View style={styles.savedNote}>
                      <Text style={styles.fieldLabel}>Muistiinpano</Text>
                      <Text style={styles.noteText}>{exercise.notes}</Text>
                    </View>
                  ) : null}

                  {isEditing ? (
                    <View style={styles.setColumnHeadings}>
                      <Text style={styles.setNumberHeading}>Sarja</Text>
                      <Text style={styles.setColumnHeading}>Kg</Text>
                      <Text style={styles.setColumnHeading}>Toistot</Text>
                      <View style={styles.setActionSpacer} />
                    </View>
                  ) : null}

                  {displayedSets.map(({ set, setIndex }) => (
                    <View key={`${exercise.exerciseId}-${setIndex}`} style={styles.setRow}>
                      <Text style={styles.setNumber}>Sarja {setIndex + 1}</Text>
                      {isEditing ? (
                        <>
                          <TextInput
                            accessibilityLabel={`${exerciseName}, sarja ${setIndex + 1}, paino kilogrammoina`}
                            keyboardType="decimal-pad"
                            maxLength={7}
                            onChangeText={(value) =>
                              updateSet(exerciseIndex, setIndex, 'weightKg', value)
                            }
                            placeholder="—"
                            placeholderTextColor={colors.muted}
                            style={styles.setInput}
                            value={set.weightKg}
                          />
                          <TextInput
                            accessibilityLabel={`${exerciseName}, sarja ${setIndex + 1}, toistot`}
                            keyboardType="number-pad"
                            maxLength={3}
                            onChangeText={(value) =>
                              updateSet(exerciseIndex, setIndex, 'reps', value)
                            }
                            style={styles.setInput}
                            value={set.reps}
                          />
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={`Sarja ${setIndex + 1} ${set.completed ? 'tehty' : 'kesken'}`}
                            accessibilityState={{ checked: set.completed }}
                            onPress={() => {
                              setEditDraft((current) =>
                                current
                                  ? {
                                      exercises: current.exercises.map((currentExercise, index) =>
                                        index === exerciseIndex
                                          ? {
                                              ...currentExercise,
                                              sets: currentExercise.sets.map(
                                                (currentSet, indexOfSet) =>
                                                  indexOfSet === setIndex
                                                    ? {
                                                        ...currentSet,
                                                        completed: !currentSet.completed,
                                                      }
                                                    : currentSet,
                                              ),
                                            }
                                          : currentExercise,
                                      ),
                                    }
                                  : current,
                              );
                            }}
                            style={[
                              styles.completedButton,
                              set.completed && styles.completedButtonSelected,
                            ]}>
                            <Text
                              style={[
                                styles.completedText,
                                set.completed && styles.completedTextSelected,
                              ]}>
                              {set.completed ? '✓' : '·'}
                            </Text>
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <Text style={styles.readOnlySet}>
                            {set.weightKg.trim() === '' ? '—' : `${set.weightKg} kg`} × {set.reps}
                          </Text>
                          <Text style={styles.setStatus}>
                            {set.completed ? 'Tehty' : 'Kesken'}
                          </Text>
                        </>
                      )}
                    </View>
                  ))}
                </View>
              );
          })}

          {isEditing && editDraft && !canSave && (
            <Text style={styles.warningText}>
              Tarkista sarjat: toistomäärän on oltava positiivinen kokonaisluku ja painon
              nollaa suurempi tai tyhjä.
            </Text>
          )}

          {isEditing && (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={requestDiscardChanges}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  isSaving && styles.disabledButton,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.secondaryButtonText}>Peruuta</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSave || isSaving }}
                disabled={!canSave || isSaving}
                onPress={() => void handleSave()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (!canSave || isSaving) && styles.disabledButton,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.primaryButtonText}>
                  {isSaving ? 'Tallennetaan…' : 'Tallenna muutokset'}
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        <Modal
          animationType="fade"
          onRequestClose={cancelDiscardChanges}
          statusBarTranslucent
          transparent
          visible={isExitConfirmationVisible}>
          <View style={styles.confirmationOverlay}>
            <Pressable
              accessibilityLabel="Sulje vahvistus"
              accessibilityRole="button"
              onPress={cancelDiscardChanges}
              style={StyleSheet.absoluteFill}
            />
            <View accessibilityViewIsModal style={styles.confirmationCard}>
              <Text style={styles.confirmationTitle}>Poistutaanko tallentamatta?</Text>
              <Text style={styles.confirmationDescription}>
                Tallentamattomat muutokset katoavat. Haluatko varmasti poistua?
              </Text>
              <View style={styles.confirmationActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={cancelDiscardChanges}
                  style={({ pressed }) => [
                    styles.confirmationSecondaryButton,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.confirmationSecondaryText}>Jatka muokkausta</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={isSaving}
                  onPress={confirmDiscardChanges}
                  style={({ pressed }) => [
                    styles.confirmationExitButton,
                    isSaving && styles.disabledButton,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.confirmationExitText}>Poistu tallentamatta</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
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
    paddingTop: 16,
    paddingBottom: 30,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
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
  },
  backLabel: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    gap: 5,
  },
  eyebrow: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    textTransform: 'capitalize',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    minHeight: 48,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: colors.pink,
  },
  primaryButtonText: {
    color: '#1A0B11',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  editResultsButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: 13,
    backgroundColor: colors.pink,
  },
  editResultsButtonText: {
    color: '#1A0B11',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 48,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  editHint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  errorText: {
    color: '#FF8EA8',
    fontSize: 13,
    lineHeight: 19,
  },
  warningText: {
    color: '#F6B96B',
    fontSize: 12,
    lineHeight: 18,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  exerciseCard: {
    gap: 12,
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  exerciseTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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
  fieldLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  savedNote: {
    gap: 5,
    padding: 11,
    borderRadius: 12,
    backgroundColor: colors.surfaceRaised,
  },
  noteText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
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
  setColumnHeadings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setNumberHeading: {
    width: 52,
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
    width: 52,
    color: colors.muted,
    fontSize: 11,
    textAlign: 'center',
  },
  setInput: {
    flex: 1,
    minWidth: 0,
    height: 40,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 13,
    textAlign: 'center',
  },
  readOnlySet: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  setStatus: {
    width: 52,
    color: colors.muted,
    fontSize: 10,
    textAlign: 'right',
  },
  completedButton: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surfaceRaised,
  },
  completedButtonSelected: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
  },
  completedText: {
    color: colors.muted,
    fontSize: 18,
    fontWeight: '800',
  },
  completedTextSelected: {
    color: colors.pink,
  },
  disabledButton: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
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
    color: '#FFDCE6',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});
