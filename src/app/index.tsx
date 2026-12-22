import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutTemplateForm } from '@/components/workout-template-form';
import { BrandColors as colors } from '@/constants/theme';
import {
  loadCustomExercises,
  EXERCISE_OPTIONS,
  loadWorkoutTemplates,
  saveWorkoutTemplates,
  type ExerciseOption,
  type WorkoutTemplate,
} from '@/utils/workout-templates';

const navigationItems = ['Koti', 'Treenit', 'Tulokset', 'Profiili'];

function getNextDefaultTemplateName(templates: WorkoutTemplate[]) {
  const existingNames = new Set(templates.map((template) => template.name.trim().toLowerCase()));
  let number = 1;
  while (existingNames.has(`treeni ${number}`)) number += 1;
  return `Treeni ${number}`;
}

export default function HomeScreen() {
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseOption[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [isLoadingCustomExercises, setIsLoadingCustomExercises] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [customExerciseStorageError, setCustomExerciseStorageError] = useState<string | null>(
    null,
  );
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);

  useEffect(() => {
    let isMounted = true;
    loadWorkoutTemplates()
      .then((savedTemplates) => {
        if (isMounted) setTemplates(savedTemplates);
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setStorageError(
            error instanceof Error ? error.message : 'Treenipohjia ei voitu ladata.',
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingTemplates(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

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

  const refreshTemplates = useCallback(async () => {
    setIsLoadingTemplates(true);
    setStorageError(null);
    try {
      setTemplates(await loadWorkoutTemplates());
    } catch (error) {
      setStorageError(
        error instanceof Error ? error.message : 'Treenipohjia ei voitu ladata.',
      );
    } finally {
      setIsLoadingTemplates(false);
    }
  }, []);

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
    setEditingTemplate(null);
  };

  const cancelTemplateForm = () => {
    setIsCreatingTemplate(false);
    setEditingTemplate(null);
  };

  if (isCreatingTemplate || editingTemplate) {
    return (
      <WorkoutTemplateForm
        defaultName={getNextDefaultTemplateName(templates)}
        initialTemplate={editingTemplate ?? undefined}
        onCancel={cancelTemplateForm}
        onSave={handleSaveTemplate}
      />
    );
  }

  const allExercises = [...EXERCISE_OPTIONS, ...customExercises];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>F</Text>
              </View>
              <Text style={styles.brandName}>FORMA</Text>
            </View>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>
          </View>

          <View style={styles.greeting}>
            <Text style={styles.eyebrow}>TREENIPÄIVÄ</Text>
            <Text style={styles.greetingTitle}>Let&apos;s go luteet</Text>
            <Text style={styles.greetingSubtitle}>Paras treeni on tehty treeni</Text>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Treenipohjat</Text>
            <Text style={styles.sampleLabel}>
              {templates.length > 0 ? `${templates.length} KPL` : 'OMAT POHJAT'}
            </Text>
          </View>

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
            templates.map((template) => {
              const exerciseSummary = template.exerciseIds
                .map((id) => allExercises.find((exercise) => exercise.id === id)?.name ?? id)
                .slice(0, 2)
                .join(' · ');
              const startWorkout = () =>
                router.push({
                  pathname: '/workout-session',
                  params: { templateId: template.id },
                });

              return (
                <View key={template.id} style={styles.workoutCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Aloita treeni pohjasta ${template.name}`}
                    onPress={startWorkout}
                    style={({ pressed }) => [
                      styles.templateStartArea,
                      pressed && styles.buttonPressed,
                    ]}>
                    <View style={styles.workoutIcon}>
                      <Text style={styles.workoutIconText}>
                        {template.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.workoutDetails}>
                      <Text style={styles.workoutTitle}>{template.name}</Text>
                      <Text style={styles.workoutSubtitle}>
                        {template.exerciseIds.length} liikettä · {exerciseSummary}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Muokkaa treenipohjaa ${template.name}`}
                    onPress={() => setEditingTemplate(template)}
                    style={({ pressed }) => [
                      styles.editTemplateButton,
                      pressed && styles.buttonPressed,
                    ]}>
                    <Text style={styles.editTemplateIcon}>✎</Text>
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
            <Text style={styles.sampleLabel}>ESIMERKKI</Text>
          </View>

          <View style={styles.workoutCard}>
            <View style={styles.workoutIcon}>
              <Text style={styles.workoutIconText}>R</Text>
            </View>
            <View style={styles.workoutDetails}>
              <Text style={styles.workoutTitle}>Rinta &amp; ojentajat</Text>
              <Text style={styles.workoutSubtitle}>Eilen · 5 liikettä · 18 sarjaa</Text>
            </View>
            <Text style={styles.workoutArrow}>›</Text>
          </View>
        </ScrollView>

        <View style={styles.bottomNavigation}>
          {navigationItems.map((item, index) => (
            <View key={item} style={styles.navigationItem}>
              <View style={[styles.navigationIndicator, index === 0 && styles.navigationIndicatorActive]} />
              <Text style={[styles.navigationLabel, index === 0 && styles.navigationLabelActive]}>
                {item}
              </Text>
            </View>
          ))}
        </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pink,
  },
  brandMarkText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  brandName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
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
  templateStartArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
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
  startWorkoutAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  startWorkoutText: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '700',
  },
  startWorkoutArrow: {
    color: colors.pink,
    fontSize: 21,
    lineHeight: 22,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  editTemplateButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  editTemplateIcon: {
    color: colors.pink,
    fontSize: 20,
    lineHeight: 24,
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
  bottomNavigation: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  navigationItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 58,
  },
  navigationIndicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'transparent',
  },
  navigationIndicatorActive: {
    backgroundColor: colors.pink,
  },
  navigationLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '600',
  },
  navigationLabelActive: {
    color: colors.pink,
    fontWeight: '700',
  },
});
