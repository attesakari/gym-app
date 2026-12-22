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
    const updatedTemplates = [template, ...templates];
    await saveWorkoutTemplates(updatedTemplates);
    setTemplates(updatedTemplates);
    setIsCreatingTemplate(false);
  };

  if (isCreatingTemplate) {
    return (
      <WorkoutTemplateForm
        defaultName={getNextDefaultTemplateName(templates)}
        onCancel={() => setIsCreatingTemplate(false)}
        onSave={handleSaveTemplate}
      />
    );
  }

  const allExercises = [...EXERCISE_OPTIONS, ...customExercises];
  const featuredTemplate = templates[0];
  const canOpenFeaturedWorkout = !isLoadingTemplates && storageError === null;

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
            <Text style={styles.greetingTitle}>Hyvää treenipäivää</Text>
            <Text style={styles.greetingSubtitle}>Valmiina tekemään tänään?</Text>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureGlow} />
            <View style={styles.featureTag}>
              <View style={styles.liveDot} />
              <Text style={styles.featureTagText}>
                {featuredTemplate ? 'VALMIS TREENIPOHJA' : 'ALOITA TÄSTÄ'}
              </Text>
            </View>
            <Text style={styles.featureTitle}>
              {featuredTemplate?.name ?? 'Luo ensimmäinen treenipohja'}
            </Text>
            <Text style={styles.featureDescription}>
              {featuredTemplate
                ? 'Avaa pohja ja kirjaa tämän päivän treeni'
                : 'Kokoa liikkeet ja aloita oma treenisi'}
            </Text>
            <View style={styles.featureMeta}>
              {featuredTemplate ? (
                <>
                  <Text style={styles.featureMetaText}>
                    {featuredTemplate.exerciseIds.length} liikettä
                  </Text>
                  <View style={styles.metaSeparator} />
                  <Text style={styles.featureMetaText}>Valmis aloitettavaksi</Text>
                </>
              ) : (
                <Text style={styles.featureMetaText}>Treenipohja tallentuu laitteelle</Text>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                featuredTemplate
                  ? `Aloita treeni pohjasta ${featuredTemplate.name}`
                  : 'Luo ensimmäinen treenipohja'
              }
              accessibilityState={{ disabled: !canOpenFeaturedWorkout }}
              disabled={!canOpenFeaturedWorkout}
              onPress={() => {
                if (featuredTemplate) {
                  router.push({
                    pathname: '/workout-session',
                    params: { templateId: featuredTemplate.id },
                  });
                } else {
                  setIsCreatingTemplate(true);
                }
              }}
              style={({ pressed }) => [
                styles.primaryButton,
                !canOpenFeaturedWorkout && styles.secondaryButtonDisabled,
                pressed && styles.buttonPressed,
              ]}>
              <Text style={styles.primaryButtonText}>
                {featuredTemplate ? 'Aloita treeni' : 'Luo treenipohja'}
              </Text>
              <View style={styles.primaryButtonArrow}>
                <View style={styles.primaryButtonArrowShaft} />
                <View style={styles.primaryButtonArrowHeadTop} />
                <View style={styles.primaryButtonArrowHeadBottom} />
              </View>
            </Pressable>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>03</Text>
              <Text style={styles.statLabel}>TREENIÄ TÄLLÄ VIIKOLLA</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>2 h 40 min</Text>
              <Text style={styles.statLabel}>AIKAA SALILLA</Text>
            </View>
          </View>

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

              return (
                <Pressable
                  key={template.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Aloita treeni pohjasta ${template.name}`}
                  onPress={() =>
                    router.push({
                      pathname: '/workout-session',
                      params: { templateId: template.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.workoutCard,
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
                  <View style={styles.startWorkoutAction}>
                    <Text style={styles.startWorkoutText}>Aloita</Text>
                    <Text style={styles.startWorkoutArrow}>›</Text>
                  </View>
                </Pressable>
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
  featureCard: {
    overflow: 'hidden',
    borderRadius: 26,
    padding: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  featureGlow: {
    position: 'absolute',
    top: -75,
    right: -55,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.pinkTint,
  },
  featureTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: colors.pinkTint,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.pink,
  },
  featureTagText: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  featureTitle: {
    marginTop: 7,
    color: colors.text,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  featureDescription: {
    color: colors.muted,
    fontSize: 14,
  },
  featureMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 3,
  },
  featureMetaText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  metaSeparator: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.muted,
  },
  primaryButton: {
    marginTop: 10,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.pink,
  },
  primaryButtonText: {
    color: '#1A0B11',
    fontSize: 15,
    fontWeight: '800',
  },
  primaryButtonArrow: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  primaryButtonArrowShaft: {
    position: 'absolute',
    left: 3,
    top: 11,
    width: 15,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#1A0B11',
  },
  primaryButtonArrowHeadTop: {
    position: 'absolute',
    top: 7,
    right: 3,
    width: 8,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#1A0B11',
    transform: [{ rotate: '45deg' }],
  },
  primaryButtonArrowHeadBottom: {
    position: 'absolute',
    right: 3,
    bottom: 7,
    width: 8,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#1A0B11',
    transform: [{ rotate: '-45deg' }],
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minHeight: 100,
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    color: colors.muted,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
