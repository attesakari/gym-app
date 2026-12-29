import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutTemplateForm } from '@/components/workout-template-form';
import { BrandColors as colors } from '@/constants/theme';
import {
  loadCustomExercises,
  EXERCISE_OPTIONS,
  loadFavoriteTemplateIds,
  loadWorkoutTemplates,
  saveFavoriteTemplateIds,
  saveWorkoutTemplates,
  type ExerciseOption,
  type WorkoutTemplate,
} from '@/utils/workout-templates';
import {
  loadWorkoutSessionDrafts,
  loadWorkoutSessions,
  type WorkoutSessionDraft,
  type WorkoutSessionRecord,
} from '@/utils/workout-sessions';
import { setPendingWorkoutTemplate } from '@/utils/workout-template-navigation';

function getNextDefaultTemplateName(templates: WorkoutTemplate[]) {
  const existingNames = new Set(templates.map((template) => template.name.trim().toLowerCase()));
  let number = 1;
  while (existingNames.has(`treeni ${number}`)) number += 1;
  return `Treeni ${number}`;
}

function formatWorkoutDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Päivämäärä ei saatavilla';
  return date.toLocaleDateString('fi-FI', { day: 'numeric', month: 'long' });
}

function getCompletedSetCount(session: WorkoutSessionRecord) {
  return session.exercises.reduce(
    (count, exercise) => count + exercise.sets.filter((set) => set.completed).length,
    0,
  );
}

export default function HomeScreen() {
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [favoriteTemplateIds, setFavoriteTemplateIds] = useState<string[]>([]);
  const [latestSession, setLatestSession] = useState<WorkoutSessionRecord | null>(null);
  const [activeWorkoutDrafts, setActiveWorkoutDrafts] = useState<WorkoutSessionDraft[]>([]);
  const [draftLoadError, setDraftLoadError] = useState<string | null>(null);
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [isLoadingCustomExercises, setIsLoadingCustomExercises] = useState(true);
  const [isLoadingLatestSession, setIsLoadingLatestSession] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [favoriteTemplateLoadError, setFavoriteTemplateLoadError] = useState<string | null>(null);
  const [favoriteTemplateSaveError, setFavoriteTemplateSaveError] = useState<string | null>(null);
  const [favoriteTemplateNotice, setFavoriteTemplateNotice] = useState<string | null>(null);
  const [sessionLoadError, setSessionLoadError] = useState<string | null>(null);
  const [customExerciseStorageError, setCustomExerciseStorageError] = useState<string | null>(
    null,
  );
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [isSavingFavoriteTemplate, setIsSavingFavoriteTemplate] = useState(false);
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);

  const refreshLatestSession = useCallback(async () => {
    setIsLoadingLatestSession(true);
    setSessionLoadError(null);
    try {
      const savedSessions = await loadWorkoutSessions();
      setLatestSession(savedSessions[0] ?? null);
    } catch (error) {
      setSessionLoadError(
        error instanceof Error ? error.message : 'Viimeisintä treeniä ei voitu ladata.',
      );
    } finally {
      setIsLoadingLatestSession(false);
    }
  }, []);

  const refreshActiveWorkoutDrafts = useCallback(async () => {
    setDraftLoadError(null);
    try {
      setActiveWorkoutDrafts(await loadWorkoutSessionDrafts());
    } catch (error) {
      setDraftLoadError(
        error instanceof Error ? error.message : 'Kesken olevia treenejä ei voitu ladata.',
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshLatestSession();
    }, [refreshLatestSession]),
  );

  useFocusEffect(
    useCallback(() => {
      void refreshActiveWorkoutDrafts();
    }, [refreshActiveWorkoutDrafts]),
  );

  useEffect(() => {
    let isMounted = true;
    loadCustomExercises()
      .then((savedExercises) => {
        if (isMounted) setCustomExercises(savedExercises);
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setCustomExerciseStorageError(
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
  }, []);

  const reloadTemplateData = useCallback(
    async (isFocused: () => boolean = () => true) => {
      setStorageError(null);
      setFavoriteTemplateLoadError(null);
      const [templatesResult, favoritesResult] = await Promise.allSettled([
        loadWorkoutTemplates(),
        loadFavoriteTemplateIds(),
      ]);

      if (isFocused()) {
        if (templatesResult.status === 'fulfilled') {
          setTemplates(templatesResult.value);
        } else {
          setStorageError(
            templatesResult.reason instanceof Error
              ? templatesResult.reason.message
              : 'Treenipohjia ei voitu ladata.',
          );
        }

        if (favoritesResult.status === 'fulfilled') {
          setFavoriteTemplateIds(favoritesResult.value);
        } else {
          setFavoriteTemplateLoadError(
            favoritesResult.reason instanceof Error
              ? favoritesResult.reason.message
              : 'Suosikkitreenipohjia ei voitu ladata.',
          );
        }
        setIsLoadingTemplates(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;
      void reloadTemplateData(() => isFocused);
      return () => {
        isFocused = false;
      };
    }, [reloadTemplateData]),
  );

  const refreshTemplates = () => {
    setIsLoadingTemplates(true);
    void reloadTemplateData();
  };

  const toggleFavoriteTemplate = async (templateId: string) => {
    if (isSavingFavoriteTemplate || favoriteTemplateLoadError) return;

    const previousFavorites = favoriteTemplateIds;
    const isFavorite = favoriteTemplateIds.includes(templateId);
    const updatedFavorites = isFavorite
      ? favoriteTemplateIds.filter((id) => id !== templateId)
      : [...favoriteTemplateIds, templateId];
    setIsSavingFavoriteTemplate(true);
    setFavoriteTemplateSaveError(null);
    setFavoriteTemplateNotice(null);
    setFavoriteTemplateIds(updatedFavorites);

    try {
      await saveFavoriteTemplateIds(updatedFavorites);
      setFavoriteTemplateNotice(
        isFavorite
          ? 'Poistettu suosikeista.'
          : 'Lisätty suosikiksi ja siirretty listan kärkeen.',
      );
    } catch (error) {
      setFavoriteTemplateIds(previousFavorites);
      setFavoriteTemplateSaveError(
        error instanceof Error ? error.message : 'Treenipohjan suosikkia ei voitu tallentaa.',
      );
    } finally {
      setIsSavingFavoriteTemplate(false);
    }
  };

  const refreshCustomExercises = useCallback(async () => {
    setIsLoadingCustomExercises(true);
    setCustomExerciseStorageError(null);
    try {
      setCustomExercises(await loadCustomExercises());
    } catch (error) {
      setCustomExerciseStorageError(
        error instanceof Error ? error.message : 'Omia liikkeitä ei voitu ladata.',
      );
    } finally {
      setIsLoadingCustomExercises(false);
    }
  }, []);

  const handleSaveTemplate = async (template: WorkoutTemplate) => {
    const alreadyExists = templates.some((existingTemplate) => existingTemplate.id === template.id);
    const updatedTemplates = alreadyExists
      ? templates.map((existingTemplate) =>
          existingTemplate.id === template.id ? template : existingTemplate,
        )
      : [template, ...templates];
    await saveWorkoutTemplates(updatedTemplates);
    setTemplates(updatedTemplates);
    setIsCreatingTemplate(false);
  };

  const cancelTemplateForm = () => {
    setIsCreatingTemplate(false);
  };

  if (isCreatingTemplate) {
    return (
      <WorkoutTemplateForm
        defaultName={getNextDefaultTemplateName(templates)}
        onCancel={cancelTemplateForm}
        onSave={handleSaveTemplate}
      />
    );
  }

  const allExercises = [...EXERCISE_OPTIONS, ...customExercises];
  const favoriteTemplateSet = new Set(favoriteTemplateIds);
  const orderedTemplates = [
    ...templates.filter((template) => favoriteTemplateSet.has(template.id)),
    ...templates.filter((template) => !favoriteTemplateSet.has(template.id)),
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.greeting}>
            <Text style={styles.eyebrow}>TREENIPÄIVÄ</Text>
            <Text style={styles.greetingTitle}>Let&apos;s go luteet</Text>
            <Text style={styles.greetingSubtitle}>Paras treeni on tehty treeni</Text>
          </View>

          {draftLoadError ? (
            <View style={styles.emptyTemplatesCard}>
              <Text accessibilityRole="alert" style={styles.emptyTemplateDescription}>
                {draftLoadError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void refreshActiveWorkoutDrafts()}
                style={({ pressed }) => pressed && styles.buttonPressed}>
                <Text style={styles.retryText}>Yritä uudelleen</Text>
              </Pressable>
            </View>
          ) : activeWorkoutDrafts.length > 0 ? (
            <View style={styles.activeDraftSection}>
              <Text style={styles.activeDraftHeading}>KESKEN OLEVAT TREENIT</Text>
              {activeWorkoutDrafts.map((draft) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Jatka treeniä ${draft.templateName}`}
                  key={draft.sessionId}
                  onPress={() =>
                    router.push({
                      pathname: '/workout-session',
                      params: { templateId: draft.templateId },
                    })
                  }
                  style={({ pressed }) => [styles.activeDraftCard, pressed && styles.buttonPressed]}>
                  <View style={styles.activeDraftDetails}>
                    <Text numberOfLines={1} style={styles.activeDraftTitle}>
                      {draft.templateName}
                    </Text>
                    <Text style={styles.activeDraftSubtitle}>
                      {draft.exercises.length} liikettä · aloitettu {formatWorkoutDate(draft.startedAt)}
                    </Text>
                  </View>
                  <Text style={styles.activeDraftAction}>Jatka ›</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Treenipohjat</Text>
            <Text style={styles.sampleLabel}>
              {templates.length > 0 ? `${templates.length} KPL` : 'OMAT POHJAT'}
            </Text>
          </View>
          {favoriteTemplateLoadError ? (
            <Text accessibilityRole="alert" style={styles.favoriteError}>
              {favoriteTemplateLoadError} Suosikkeja ei voi muuttaa ennen kuin ne on ladattu.
            </Text>
          ) : favoriteTemplateSaveError ? (
            <Text accessibilityRole="alert" style={styles.favoriteError}>
              {favoriteTemplateSaveError}
            </Text>
          ) : favoriteTemplateNotice ? (
            <Text accessibilityLiveRegion="polite" style={styles.favoriteNotice}>
              {favoriteTemplateNotice}
            </Text>
          ) : null}

          {customExerciseStorageError && (
            <View style={styles.emptyTemplatesCard}>
              <Text style={styles.emptyTemplateDescription}>{customExerciseStorageError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void refreshCustomExercises()}
                style={({ pressed }) => pressed && styles.buttonPressed}>
                <Text style={styles.retryText}>Yritä ladata omat liikkeet uudelleen</Text>
              </Pressable>
            </View>
          )}

          {isLoadingTemplates || isLoadingCustomExercises ? (
            <Text style={styles.loadingText}>Ladataan tallennettuja pohjia…</Text>
          ) : storageError ? (
            <View style={styles.emptyTemplatesCard}>
              <Text style={styles.emptyTemplateDescription}>{storageError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void refreshTemplates()}
                style={({ pressed }) => pressed && styles.buttonPressed}>
                <Text style={styles.retryText}>Yritä uudelleen</Text>
              </Pressable>
            </View>
          ) : templates.length === 0 ? (
            <View style={styles.emptyTemplatesCard}>
              <Text style={styles.emptyTemplateTitle}>Ei vielä omia treenipohjia</Text>
              <Text style={styles.emptyTemplateDescription}>
                Luo pohja ja kokoa siihen sinulle sopivat liikkeet.
              </Text>
            </View>
          ) : (
            orderedTemplates.map((template) => {
              const isExpanded = expandedTemplateId === template.id;
              const visibleExerciseIds = isExpanded
                ? template.exerciseIds
                : template.exerciseIds.slice(0, 3);
              const startWorkout = () =>
                router.push({
                  pathname: '/workout-session',
                  params: { templateId: template.id },
                });
              const editTemplate = () => {
                setPendingWorkoutTemplate(template);
                router.push({
                  pathname: '/workout-template-editor',
                  params: { templateId: template.id },
                });
              };

              return (
                <View key={template.id} style={styles.templateCard}>
                  <View style={styles.templateCardHeader}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        favoriteTemplateSet.has(template.id)
                          ? `Poista ${template.name} suosikeista`
                          : `Lisää ${template.name} suosikiksi`
                      }
                      accessibilityState={{
                        selected: favoriteTemplateSet.has(template.id),
                        disabled: isSavingFavoriteTemplate || favoriteTemplateLoadError !== null,
                      }}
                      disabled={isSavingFavoriteTemplate || favoriteTemplateLoadError !== null}
                      onPress={() => void toggleFavoriteTemplate(template.id)}
                      style={({ pressed }) => [
                        styles.workoutFavoriteButton,
                        (isSavingFavoriteTemplate || favoriteTemplateLoadError !== null) &&
                          styles.workoutFavoriteButtonDisabled,
                        pressed && styles.buttonPressed,
                      ]}>
                      <Text
                        style={[
                          styles.workoutFavoriteIcon,
                          favoriteTemplateSet.has(template.id) &&
                            styles.workoutFavoriteIconSelected,
                        ]}>
                        {favoriteTemplateSet.has(template.id) ? '★' : '☆'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Muokkaa treenipohjaa ${template.name}`}
                      onPress={editTemplate}
                      style={({ pressed }) => [
                        styles.templateTitleButton,
                        pressed && styles.buttonPressed,
                      ]}>
                      <Text numberOfLines={1} style={styles.workoutTitle}>
                        {template.name}
                      </Text>
                      <Text style={styles.workoutSubtitle}>
                        {template.exerciseIds.length} liikettä
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Aloita treeni pohjasta ${template.name}`}
                      onPress={startWorkout}
                      style={({ pressed }) => [
                        styles.startWorkoutAction,
                        pressed && styles.buttonPressed,
                      ]}>
                      <Text style={styles.startWorkoutText}>Aloita</Text>
                      <Text style={styles.startWorkoutArrow}>›</Text>
                    </Pressable>
                  </View>

                  <View style={styles.templateExerciseSection}>
                    <Text style={styles.templateExerciseLabel}>LIIKKEET</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Muokkaa treenipohjan ${template.name} liikkeitä`}
                      onPress={editTemplate}
                      style={({ pressed }) => [
                        styles.templateExerciseList,
                        pressed && styles.buttonPressed,
                      ]}>
                      {visibleExerciseIds.map((exerciseId) => (
                        <View key={exerciseId} style={styles.templateExerciseRow}>
                          <View style={styles.templateExerciseDot} />
                          <Text numberOfLines={1} style={styles.templateExerciseName}>
                            {allExercises.find((exercise) => exercise.id === exerciseId)?.name ??
                              exerciseId}
                          </Text>
                        </View>
                      ))}
                    </Pressable>
                    {template.exerciseIds.length > 3 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          isExpanded
                            ? `Piilota ${template.name} ylimääräiset liikkeet`
                            : `Näytä kaikki ${template.exerciseIds.length} ${template.name} liikettä`
                        }
                        accessibilityState={{ expanded: isExpanded }}
                        onPress={() =>
                          setExpandedTemplateId((current) =>
                            current === template.id ? null : template.id,
                          )
                        }
                        style={({ pressed }) => [
                          styles.templateExpandButton,
                          pressed && styles.buttonPressed,
                        ]}>
                        <View
                          style={[
                            styles.templateExpandArrow,
                            isExpanded && styles.templateExpandArrowUp,
                          ]}>
                          <View style={styles.templateExpandArrowLeft} />
                          <View style={styles.templateExpandArrowRight} />
                        </View>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled: isLoadingTemplates || storageError !== null,
            }}
            disabled={isLoadingTemplates || storageError !== null}
            onPress={() => setIsCreatingTemplate(true)}
            style={({ pressed }) => [
              styles.secondaryButton,
              (isLoadingTemplates || storageError !== null) && styles.secondaryButtonDisabled,
              pressed && styles.buttonPressed,
            ]}>
            <View style={styles.plusIcon}>
              <Text style={styles.plusIconText}>+</Text>
            </View>
            <Text style={styles.secondaryButtonText}>Luo uusi treenipohja</Text>
          </Pressable>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Viimeisin treeni</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate('/workouts')}
              style={({ pressed }) => pressed && styles.buttonPressed}>
              <Text style={styles.retryText}>Kaikki treenit</Text>
            </Pressable>
          </View>

          {isLoadingLatestSession ? (
            <Text style={styles.loadingText}>Ladataan viimeisintä treeniä…</Text>
          ) : sessionLoadError ? (
            <View style={styles.emptyTemplatesCard}>
              <Text style={styles.emptyTemplateDescription}>{sessionLoadError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void refreshLatestSession()}
                style={({ pressed }) => pressed && styles.buttonPressed}>
                <Text style={styles.retryText}>Yritä uudelleen</Text>
              </Pressable>
            </View>
          ) : latestSession ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Avaa viimeisin treeni ${latestSession.templateName}`}
              onPress={() =>
                router.push({
                  pathname: '/workout-details',
                  params: { sessionId: latestSession.id },
                })
              }
              style={({ pressed }) => [styles.workoutCard, pressed && styles.buttonPressed]}>
              <View style={styles.workoutIcon}>
                <Text style={styles.workoutIconText}>
                  {latestSession.templateName.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.workoutDetails}>
                <Text style={styles.workoutTitle}>{latestSession.templateName}</Text>
                <Text style={styles.workoutSubtitle}>
                  {formatWorkoutDate(latestSession.completedAt)} · {latestSession.exercises.length}{' '}
                  liikettä · {getCompletedSetCount(latestSession)} tehtyä sarjaa
                </Text>
              </View>
              <Text style={styles.workoutArrow}>›</Text>
            </Pressable>
          ) : (
            <View style={styles.emptyTemplatesCard}>
              <Text style={styles.emptyTemplateTitle}>Ei vielä tehtyjä treenejä</Text>
              <Text style={styles.emptyTemplateDescription}>
                Kun tallennat treenin, näet sen tiedot täällä.
              </Text>
            </View>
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
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 22,
  },
  greeting: {
    gap: 5,
    marginTop: 4,
  },
  eyebrow: {
    color: colors.pink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  greetingTitle: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  greetingSubtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
  },
  activeDraftSection: {
    gap: 8,
  },
  activeDraftHeading: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  activeDraftCard: {
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.pink,
    backgroundColor: colors.pinkTint,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  activeDraftDetails: {
    flex: 1,
    gap: 4,
  },
  activeDraftTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  activeDraftSubtitle: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  activeDraftAction: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: '800',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: -10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  sampleLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  loadingText: {
    paddingVertical: 8,
    color: colors.muted,
    fontSize: 13,
  },
  emptyTemplatesCard: {
    gap: 7,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTemplateTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyTemplateDescription: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  retryText: {
    marginTop: 4,
    color: colors.pink,
    fontSize: 13,
    fontWeight: '700',
  },
  favoriteNotice: {
    marginTop: -12,
    color: colors.pink,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  favoriteError: {
    marginTop: -12,
    color: '#F6B96B',
    fontSize: 11,
    lineHeight: 16,
  },
  workoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  templateCard: {
    gap: 12,
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  templateCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  templateTitleButton: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  workoutFavoriteButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.pinkTint,
  },
  workoutFavoriteButtonDisabled: {
    opacity: 0.45,
  },
  workoutFavoriteIcon: {
    color: colors.muted,
    fontSize: 23,
  },
  workoutFavoriteIconSelected: {
    color: colors.pink,
  },
  startWorkoutAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: colors.pink,
  },
  startWorkoutText: {
    color: '#1A0B11',
    fontSize: 12,
    fontWeight: '800',
  },
  startWorkoutArrow: {
    color: '#1A0B11',
    fontSize: 19,
    lineHeight: 20,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  templateExerciseSection: {
    gap: 3,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 11,
  },
  templateExerciseLabel: {
    marginBottom: 2,
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  templateExerciseList: {
    gap: 1,
  },
  templateExerciseRow: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  templateExerciseDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.pink,
  },
  templateExerciseName: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
  },
  templateExpandButton: {
    width: 48,
    height: 34,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateExpandArrow: {
    width: 18,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateExpandArrowUp: {
    transform: [{ rotate: '180deg' }],
  },
  templateExpandArrowLeft: {
    position: 'absolute',
    left: 2,
    width: 10,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.pink,
    transform: [{ rotate: '45deg' }],
  },
  templateExpandArrowRight: {
    position: 'absolute',
    right: 2,
    width: 10,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.pink,
    transform: [{ rotate: '-45deg' }],
  },
  workoutIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkTint,
  },
  workoutIconText: {
    color: colors.pink,
    fontSize: 17,
    fontWeight: '800',
  },
  workoutDetails: {
    flex: 1,
    gap: 4,
  },
  workoutTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  workoutSubtitle: {
    color: colors.muted,
    fontSize: 11,
  },
  workoutArrow: {
    color: colors.muted,
    fontSize: 26,
    lineHeight: 26,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  secondaryButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#71304C',
    backgroundColor: '#171117',
  },
  plusIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkTint,
  },
  plusIconText: {
    color: colors.pink,
    fontSize: 17,
    lineHeight: 20,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: colors.pink,
    fontSize: 14,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.75,
  },
  secondaryButtonDisabled: {
    opacity: 0.55,
  },
});
