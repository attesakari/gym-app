import AsyncStorage from '@react-native-async-storage/async-storage';

export type WorkoutSessionSet = {
  reps: number;
  weightKg: number | null;
  completed: boolean;
};

export type WorkoutSessionExercise = {
  exerciseId: string;
  exerciseName?: string;
  sets: WorkoutSessionSet[];
  notes?: string;
};

export type WorkoutSessionRecord = {
  id: string;
  templateId: string;
  templateName: string;
  startedAt: string;
  completedAt: string;
  exercises: WorkoutSessionExercise[];
};

const STORAGE_KEY = '@forma/workout-sessions-v1';

function isWorkoutSessionRecord(value: unknown): value is WorkoutSessionRecord {
  if (typeof value !== 'object' || value === null) return false;

  const session = value as Record<string, unknown>;
  return (
    typeof session.id === 'string' &&
    typeof session.templateId === 'string' &&
    typeof session.templateName === 'string' &&
    typeof session.startedAt === 'string' &&
    typeof session.completedAt === 'string' &&
    Array.isArray(session.exercises) &&
    session.exercises.every((exercise) => {
      if (typeof exercise !== 'object' || exercise === null) return false;

      const sessionExercise = exercise as Record<string, unknown>;
      return (
        typeof sessionExercise.exerciseId === 'string' &&
        (sessionExercise.exerciseName === undefined ||
          typeof sessionExercise.exerciseName === 'string') &&
        (sessionExercise.notes === undefined || typeof sessionExercise.notes === 'string') &&
        Array.isArray(sessionExercise.sets) &&
        sessionExercise.sets.every((set) => {
          if (typeof set !== 'object' || set === null) return false;

          const sessionSet = set as Record<string, unknown>;
          return (
            typeof sessionSet.reps === 'number' &&
            Number.isInteger(sessionSet.reps) &&
            sessionSet.reps > 0 &&
            (sessionSet.weightKg === null ||
              (typeof sessionSet.weightKg === 'number' &&
                Number.isFinite(sessionSet.weightKg) &&
                sessionSet.weightKg >= 0)) &&
            typeof sessionSet.completed === 'boolean'
          );
        })
      );
    })
  );
}

export async function loadWorkoutSessions(): Promise<WorkoutSessionRecord[]> {
  const storedValue = await AsyncStorage.getItem(STORAGE_KEY);
  if (storedValue === null) return [];

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new Error('Tallennettujen treenien tiedot ovat virheelliset.');
  }

  if (!Array.isArray(parsedValue) || !parsedValue.every(isWorkoutSessionRecord)) {
    throw new Error('Tallennettujen treenien tiedot ovat virheelliset.');
  }

  return parsedValue.sort((first, second) =>
    second.completedAt.localeCompare(first.completedAt),
  );
}

export async function saveWorkoutSession(session: WorkoutSessionRecord): Promise<void> {
  const existingSessions = await loadWorkoutSessions();
  const updatedSessions = [
    session,
    ...existingSessions.filter((existingSession) => existingSession.id !== session.id),
  ].sort((first, second) => second.completedAt.localeCompare(first.completedAt));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSessions));
}

export async function updateWorkoutSession(session: WorkoutSessionRecord): Promise<void> {
  const existingSessions = await loadWorkoutSessions();
  if (!existingSessions.some((existingSession) => existingSession.id === session.id)) {
    throw new Error('Muokattavaa treeniä ei löytynyt tallennuksesta.');
  }

  const updatedSessions = existingSessions
    .map((existingSession) => (existingSession.id === session.id ? session : existingSession))
    .sort((first, second) => second.completedAt.localeCompare(first.completedAt));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSessions));
}
