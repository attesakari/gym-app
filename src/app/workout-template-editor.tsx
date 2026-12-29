import { useEffect, useState } from 'react';
import {
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutTemplateForm } from '@/components/workout-template-form';
import { BrandColors as colors } from '@/constants/theme';
import {
  loadWorkoutTemplates,
  saveWorkoutTemplates,
  type WorkoutTemplate,
} from '@/utils/workout-templates';
import {
  clearPendingWorkoutTemplate,
  getPendingWorkoutTemplate,
} from '@/utils/workout-template-navigation';

export default function WorkoutTemplateEditorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ templateId?: string | string[] }>();
  const templateId = Array.isArray(params.templateId) ? params.templateId[0] : params.templateId;
  const [pendingTemplate] = useState(() => getPendingWorkoutTemplate(templateId));
  const [template, setTemplate] = useState<WorkoutTemplate | null>(pendingTemplate);
  const [isLoading, setIsLoading] = useState(pendingTemplate === null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (pendingTemplate) {
      clearPendingWorkoutTemplate(templateId);
      return;
    }

    let isMounted = true;
    const load = templateId
      ? loadWorkoutTemplates().then((templates) => {
          const savedTemplate = templates.find((item) => item.id === templateId);
          if (!savedTemplate) throw new Error('Valittua treenipohjaa ei löytynyt.');
          return savedTemplate;
        })
      : Promise.reject(new Error('Muokattavan treenipohjan tunnistetta ei löytynyt.'));

    load
      .then((savedTemplate) => {
        if (isMounted) setTemplate(savedTemplate);
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Treenipohjaa ei voitu ladata.',
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [pendingTemplate, retryCount, templateId]);

  const handleSave = async (updatedTemplate: WorkoutTemplate) => {
    const savedTemplates = await loadWorkoutTemplates();
    if (!savedTemplates.some((item) => item.id === updatedTemplate.id)) {
      throw new Error('Muokattavaa treenipohjaa ei löytynyt tallennuksesta.');
    }

    await saveWorkoutTemplates(
      savedTemplates.map((item) => (item.id === updatedTemplate.id ? updatedTemplate : item)),
    );
    router.back();
  };

  if (template) {
    return (
      <WorkoutTemplateForm
        defaultName={template.name}
        initialTemplate={template}
        onCancel={() => router.back()}
        onSave={handleSave}
      />
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.content}>
        {isLoading ? (
          <Text style={styles.message}>Avataan treenipohjaa…</Text>
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              {errorMessage ?? 'Treenipohjaa ei voitu ladata.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setIsLoading(true);
                setErrorMessage(null);
                setRetryCount((count) => count + 1);
              }}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <Text style={styles.buttonText}>Yritä uudelleen</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
              <Text style={styles.backButtonText}>Takaisin</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  message: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 8,
  },
  error: {
    color: '#FF8FAF',
    fontSize: 14,
    textAlign: 'center',
  },
  button: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.pink,
  },
  buttonText: {
    color: '#1A0B11',
    fontSize: 13,
    fontWeight: '800',
  },
  backButton: {
    padding: 10,
  },
  backButtonText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
});
