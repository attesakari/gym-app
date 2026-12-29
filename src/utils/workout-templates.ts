import AsyncStorage from '@react-native-async-storage/async-storage';

export const MUSCLE_GROUPS = [
  { id: 'chest', name: 'Rinta' },
  { id: 'back', name: 'Selkä' },
  { id: 'shoulders', name: 'Olkapäät' },
  { id: 'arms', name: 'Kädet' },
  { id: 'legs', name: 'Jalat' },
  { id: 'core', name: 'Keskivartalo' },
] as const;

export type MuscleGroupId = (typeof MUSCLE_GROUPS)[number]['id'];

export type ExerciseOption = {
  id: string;
  name: string;
  muscleGroup: MuscleGroupId;
  archivedAt?: string;
};

export type PlannedSet = {
  reps: number;
  weightKg: number | null;
};

export type PlannedExercise = {
  exerciseId: string;
  sets: PlannedSet[];
  notes?: string;
};

export const EXERCISE_OPTIONS: ExerciseOption[] = [
  { id: 'bench-press', name: 'Penkkipunnerrus', muscleGroup: 'chest' },
  { id: 'incline-press', name: 'Vinopenkkipunnerrus', muscleGroup: 'chest' },
  { id: 'chest-press', name: 'Rintaprässi', muscleGroup: 'chest' },
  { id: 'cable-fly', name: 'Taljaflyes', muscleGroup: 'chest' },
  { id: 'push-up', name: 'Punnerrus', muscleGroup: 'chest' },
  { id: 'lat-pulldown', name: 'Ylätalja', muscleGroup: 'back' },
  { id: 'seated-row', name: 'Alatalja', muscleGroup: 'back' },
  { id: 'one-arm-row', name: 'Yhden käden käsipainosoutu', muscleGroup: 'back' },
  { id: 'overhead-press', name: 'Pystypunnerrus', muscleGroup: 'shoulders' },
  { id: 'lateral-raise', name: 'Vipunostot sivuille', muscleGroup: 'shoulders' },
  { id: 'rear-delt-fly', name: 'Takaolkapäävipunostot', muscleGroup: 'shoulders' },
  { id: 'bicep-curl', name: 'Hauiskääntö', muscleGroup: 'arms' },
  { id: 'triceps-pushdown', name: 'Ojentajapunnerrus taljassa', muscleGroup: 'arms' },
  { id: 'squat', name: 'Kyykky', muscleGroup: 'legs' },
  { id: 'leg-press', name: 'Jalkaprässi', muscleGroup: 'legs' },
  { id: 'romanian-deadlift', name: 'Romanialainen maastaveto', muscleGroup: 'legs' },
  { id: 'leg-curl', name: 'Reisikoukistus', muscleGroup: 'legs' },
  { id: 'calf-raise', name: 'Pohjenousu', muscleGroup: 'legs' },
  { id: 'plank', name: 'Lankku', muscleGroup: 'core' },
  { id: 'cable-crunch', name: 'Vatsarutistus taljassa', muscleGroup: 'core' },
];

function createExerciseOptionsByMuscleGroup(
  customExercises: ExerciseOption[],
): Map<MuscleGroupId, ExerciseOption[]> {
  const optionsByGroup = new Map<MuscleGroupId, ExerciseOption[]>(
    MUSCLE_GROUPS.map((group) => [
      group.id,
      EXERCISE_OPTIONS.filter((exercise) => exercise.muscleGroup === group.id),
    ]),
  );

  for (const exercise of customExercises) {
    if (exercise.archivedAt === undefined) {
      optionsByGroup.get(exercise.muscleGroup)?.push(exercise);
    }
  }

  return optionsByGroup;
}

let cachedCustomExercises: ExerciseOption[] | null = null;
let customExercisesLoadPromise: Promise<ExerciseOption[]> | null = null;
let cachedExerciseOptionsByGroup = createExerciseOptionsByMuscleGroup([]);

export type WorkoutTemplate = {
  id: string;
  name: string;
  exerciseIds: string[];
  exercisePlans?: PlannedExercise[];
};

const STORAGE_KEY = '@forma/workout-templates-v1';
const CUSTOM_EXERCISES_STORAGE_KEY = '@forma/custom-exercises-v1';
const FAVORITE_EXERCISES_STORAGE_KEY = '@forma/favorite-exercises-v1';
const FAVORITE_TEMPLATES_STORAGE_KEY = '@forma/favorite-templates-v1';

function isMuscleGroupId(value: unknown): value is MuscleGroupId {
  return MUSCLE_GROUPS.some((group) => group.id === value);
}

function isWorkoutTemplate(value: unknown): value is WorkoutTemplate {
  if (typeof value !== 'object' || value === null) return false;

  const template = value as Record<string, unknown>;
  const hasValidPlans =
    template.exercisePlans === undefined ||
    (Array.isArray(template.exercisePlans) && template.exercisePlans.every(isPlannedExercise));

  return (
    typeof template.id === 'string' &&
    typeof template.name === 'string' &&
    template.name.trim().length > 0 &&
    Array.isArray(template.exerciseIds) &&
    template.exerciseIds.length > 0 &&
    template.exerciseIds.every((id) => typeof id === 'string' && id.length > 0) &&
    hasValidPlans
  );
}

function isPlannedExercise(value: unknown): value is PlannedExercise {
  if (typeof value !== 'object' || value === null) return false;

  const plan = value as Record<string, unknown>;
  return (
    typeof plan.exerciseId === 'string' &&
    plan.exerciseId.length > 0 &&
    (plan.notes === undefined || typeof plan.notes === 'string') &&
    Array.isArray(plan.sets) &&
    plan.sets.length > 0 &&
    plan.sets.every((set) => {
      if (typeof set !== 'object' || set === null) return false;
      const plannedSet = set as Record<string, unknown>;
      return (
        typeof plannedSet.reps === 'number' &&
        Number.isInteger(plannedSet.reps) &&
        plannedSet.reps > 0 &&
        (plannedSet.weightKg === null ||
          (typeof plannedSet.weightKg === 'number' &&
            Number.isFinite(plannedSet.weightKg) &&
            plannedSet.weightKg >= 0))
      );
    })
  );
}

export async function loadWorkoutTemplates(): Promise<WorkoutTemplate[]> {
  const storedValue = await AsyncStorage.getItem(STORAGE_KEY);
  if (storedValue === null) return [];

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new Error('Tallennettujen treenipohjien tiedot ovat virheelliset.');
  }

  if (!Array.isArray(parsedValue) || !parsedValue.every(isWorkoutTemplate)) {
    throw new Error('Tallennettujen treenipohjien tiedot ovat virheelliset.');
  }

  return parsedValue.map((template) => ({
    ...template,
    exercisePlans:
      template.exercisePlans ??
      template.exerciseIds.map((exerciseId) => ({
        exerciseId,
        sets: [
          { reps: 8, weightKg: null },
          { reps: 8, weightKg: null },
          { reps: 8, weightKg: null },
        ],
      })),
  }));
}

export async function saveWorkoutTemplates(templates: WorkoutTemplate[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

function isExerciseOption(value: unknown): value is ExerciseOption {
  if (typeof value !== 'object' || value === null) return false;

  const exercise = value as Record<string, unknown>;
  return (
    typeof exercise.id === 'string' &&
    exercise.id.startsWith('custom-') &&
    typeof exercise.name === 'string' &&
    exercise.name.trim().length > 0 &&
    isMuscleGroupId(exercise.muscleGroup) &&
    (exercise.archivedAt === undefined || typeof exercise.archivedAt === 'string')
  );
}

async function loadCustomExercisesFromStorage(): Promise<ExerciseOption[]> {
  const storedValue = await AsyncStorage.getItem(CUSTOM_EXERCISES_STORAGE_KEY);
  if (storedValue === null) return [];

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new Error('Omien liikkeiden tallennetut tiedot ovat virheelliset.');
  }

  if (!Array.isArray(parsedValue) || !parsedValue.every(isExerciseOption)) {
    throw new Error('Omien liikkeiden tallennetut tiedot ovat virheelliset.');
  }

  return parsedValue;
}

export function loadCustomExercises(): Promise<ExerciseOption[]> {
  if (cachedCustomExercises !== null) {
    return Promise.resolve([...cachedCustomExercises]);
  }

  if (customExercisesLoadPromise === null) {
    customExercisesLoadPromise = loadCustomExercisesFromStorage()
      .then((exercises) => {
        cachedCustomExercises = exercises;
        cachedExerciseOptionsByGroup = createExerciseOptionsByMuscleGroup(exercises);
        return exercises;
      })
      .catch((error: unknown) => {
        customExercisesLoadPromise = null;
        throw error;
      });
  }

  return customExercisesLoadPromise.then((exercises) => [...exercises]);
}

export function getCachedCustomExercises(): ExerciseOption[] | null {
  return cachedCustomExercises === null ? null : [...cachedCustomExercises];
}

export async function preloadExerciseCatalog(): Promise<void> {
  await loadCustomExercises();
}

export function getCachedExerciseOptionsByMuscleGroup(): ReadonlyMap<
  MuscleGroupId,
  readonly ExerciseOption[]
> {
  return cachedExerciseOptionsByGroup;
}

function isFavoriteId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

async function loadFavoriteIds(storageKey: string, label: string): Promise<string[]> {
  const storedValue = await AsyncStorage.getItem(storageKey);
  if (storedValue === null) return [];

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new Error(`${label} tallennetut tiedot ovat virheelliset.`);
  }

  if (!Array.isArray(parsedValue) || !parsedValue.every(isFavoriteId)) {
    throw new Error(`${label} tallennetut tiedot ovat virheelliset.`);
  }

  return [...new Set(parsedValue)];
}

async function saveFavoriteIds(
  storageKey: string,
  ids: string[],
  label: string,
): Promise<void> {
  if (!ids.every(isFavoriteId)) {
    throw new Error(`${label} tunnisteet ovat virheelliset.`);
  }

  await AsyncStorage.setItem(
    storageKey,
    JSON.stringify([...new Set(ids)]),
  );
}

export function loadFavoriteExerciseIds(): Promise<string[]> {
  return loadFavoriteIds(FAVORITE_EXERCISES_STORAGE_KEY, 'Suosikkiliikkeiden');
}

export function saveFavoriteExerciseIds(exerciseIds: string[]): Promise<void> {
  return saveFavoriteIds(FAVORITE_EXERCISES_STORAGE_KEY, exerciseIds, 'Suosikkiliikkeiden');
}

export function loadFavoriteTemplateIds(): Promise<string[]> {
  return loadFavoriteIds(FAVORITE_TEMPLATES_STORAGE_KEY, 'Suosikkitreenipohjien');
}

export function saveFavoriteTemplateIds(templateIds: string[]): Promise<void> {
  return saveFavoriteIds(FAVORITE_TEMPLATES_STORAGE_KEY, templateIds, 'Suosikkitreenipohjien');
}

async function saveCustomExercises(exercises: ExerciseOption[]): Promise<void> {
  const updatedExercises = [...exercises];
  await AsyncStorage.setItem(CUSTOM_EXERCISES_STORAGE_KEY, JSON.stringify(updatedExercises));
  cachedCustomExercises = updatedExercises;
  customExercisesLoadPromise = Promise.resolve(updatedExercises);
  cachedExerciseOptionsByGroup = createExerciseOptionsByMuscleGroup(updatedExercises);
}

export async function addCustomExercise(
  name: string,
  muscleGroup: MuscleGroupId,
  customExercises: ExerciseOption[],
): Promise<{ exercise: ExerciseOption; customExercises: ExerciseOption[] }> {
  const normalizedName = name.trim().replace(/\s+/g, ' ');
  if (!normalizedName) {
    throw new Error('Kirjoita liikkeelle nimi.');
  }

  const existingExercise = [...EXERCISE_OPTIONS, ...customExercises].find(
    (exercise) =>
      exercise.muscleGroup === muscleGroup &&
      exercise.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase(),
  );
  if (existingExercise) {
    if (existingExercise.archivedAt) {
      const updatedCustomExercises = customExercises.map((exercise) =>
        exercise.id === existingExercise.id ? { ...exercise, archivedAt: undefined } : exercise,
      );
      await saveCustomExercises(updatedCustomExercises);
      return {
        exercise: { ...existingExercise, archivedAt: undefined },
        customExercises: updatedCustomExercises,
      };
    }
    return { exercise: existingExercise, customExercises };
  }

  const exercise: ExerciseOption = {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: normalizedName,
    muscleGroup,
  };
  const updatedCustomExercises = [...customExercises, exercise];
  await saveCustomExercises(updatedCustomExercises);

  return { exercise, customExercises: updatedCustomExercises };
}

export async function renameCustomExercise(
  exerciseId: string,
  name: string,
  customExercises: ExerciseOption[],
): Promise<ExerciseOption[]> {
  const normalizedName = name.trim().replace(/\s+/g, ' ');
  if (!normalizedName) throw new Error('Kirjoita liikkeelle nimi.');

  const exerciseToRename = customExercises.find((exercise) => exercise.id === exerciseId);
  if (!exerciseToRename) throw new Error('Liikettä ei enää löydy tallennetusta kirjastosta.');

  const duplicate = [...EXERCISE_OPTIONS, ...customExercises].find(
    (exercise) =>
      exercise.id !== exerciseId &&
      exercise.muscleGroup === exerciseToRename.muscleGroup &&
      exercise.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase() &&
      !exercise.archivedAt,
  );
  if (duplicate) {
    throw new Error('Tämän niminen liike löytyy jo samasta lihasryhmästä.');
  }

  const updatedCustomExercises = customExercises.map((exercise) =>
    exercise.id === exerciseId ? { ...exercise, name: normalizedName } : exercise,
  );
  await saveCustomExercises(updatedCustomExercises);
  return updatedCustomExercises;
}

export async function archiveCustomExercise(
  exerciseId: string,
  customExercises: ExerciseOption[],
): Promise<ExerciseOption[]> {
  const foundExercise = customExercises.some((exercise) => exercise.id === exerciseId);
  if (!foundExercise) throw new Error('Liikettä ei enää löydy tallennetusta kirjastosta.');

  const updatedCustomExercises = customExercises.map((exercise) =>
    exercise.id === exerciseId
      ? { ...exercise, archivedAt: new Date().toISOString() }
      : exercise,
  );
  await saveCustomExercises(updatedCustomExercises);
  return updatedCustomExercises;
}
