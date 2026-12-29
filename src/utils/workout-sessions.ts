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

export type WorkoutSessionDraft = {
  sessionId: string;
  templateId: string;
  templateName: string;
  startedAt: string;
  exercises: {
    exerciseId: string;
    notes?: string;
    sets: {
      reps: string;
      weightKg: string;
      completed: boolean;
    }[];
  }[];
};

const STORAGE_KEY = '@forma/workout-sessions-v1';
const DRAFT_STORAGE_PREFIX = '@forma/workout-session-draft-v1:';
let draftWriteQueue: Promise<void> = Promise.resolve();

function enqueueDraftWrite(operation: () => Promise<void>): Promise<void> {
  const nextWrite = draftWriteQueue.then(operation);
  draftWriteQueue = nextWrite.catch(() => undefined);
  return nextWrite;
}

function isWorkoutSessionDraft(value: unknown): value is WorkoutSessionDraft {
  if (typeof value !== 'object' || value === null) return false;

  const draft = value as Record<string, unknown>;
  return (
    typeof draft.sessionId === 'string' &&
    draft.sessionId.length > 0 &&
    typeof draft.templateId === 'string' &&
    draft.templateId.length > 0 &&
    typeof draft.templateName === 'string' &&
    draft.templateName.length > 0 &&
    typeof draft.startedAt === 'string' &&
    !Number.isNaN(Date.parse(draft.startedAt)) &&
    Array.isArray(draft.exercises) &&
    draft.exercises.every((exercise) => {
      if (typeof exercise !== 'object' || exercise === null) return false;
      const sessionExercise = exercise as Record<string, unknown>;
      return (
        typeof sessionExercise.exerciseId === 'string' &&
        sessionExercise.exerciseId.length > 0 &&
        (sessionExercise.notes === undefined || typeof sessionExercise.notes === 'string') &&
        Array.isArray(sessionExercise.sets) &&
        sessionExercise.sets.length > 0 &&
        sessionExercise.sets.every(
          (set) =>
            typeof set === 'object' &&
            set !== null &&
            typeof (set as Record<string, unknown>).reps === 'string' &&
            typeof (set as Record<string, unknown>).weightKg === 'string' &&
            typeof (set as Record<string, unknown>).completed === 'boolean',
        )
      );
    })
  );
}

function getDraftStorageKey(templateId: string) {
  return `${DRAFT_STORAGE_PREFIX}${templateId}`;
}

function parseWorkoutSessionDraft(storedValue: string): WorkoutSessionDraft {
  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new Error('Kesken olevan treenin tallennetut tiedot ovat virheelliset.');
  }

  if (!isWorkoutSessionDraft(parsedValue)) {
    throw new Error('Kesken olevan treenin tallennetut tiedot ovat virheelliset.');
  }

  return parsedValue;
}

export async function loadWorkoutSessionDraft(templateId: string): Promise<WorkoutSessionDraft | null> {
  const storedValue = await AsyncStorage.getItem(getDraftStorageKey(templateId));
  if (storedValue === null) return null;

  const draft = parseWorkoutSessionDraft(storedValue);
  if (draft.templateId !== templateId) {
    throw new Error('Kesken olevan treenin pohjatiedot eivät täsmää.');
  }
  return draft;
}

export async function loadWorkoutSessionDrafts(): Promise<WorkoutSessionDraft[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith(DRAFT_STORAGE_PREFIX),
  );
  if (keys.length === 0) return [];

  const values = await AsyncStorage.multiGet(keys);
  return values
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .map(([key, value]) => {
      const draft = parseWorkoutSessionDraft(value);
      if (key !== getDraftStorageKey(draft.templateId)) {
        throw new Error('Kesken olevan treenin pohjatiedot eivät täsmää.');
      }
      return draft;
    })
    .sort((first, second) => second.startedAt.localeCompare(first.startedAt));
}

export function saveWorkoutSessionDraft(draft: WorkoutSessionDraft): Promise<void> {
  if (!isWorkoutSessionDraft(draft)) {
    return Promise.reject(new Error('Kesken olevan treenin tietoja ei voitu tallentaa.'));
  }

  return enqueueDraftWrite(() =>
    AsyncStorage.setItem(getDraftStorageKey(draft.templateId), JSON.stringify(draft)),
  );
}

export function clearWorkoutSessionDraft(templateId: string): Promise<void> {
  return enqueueDraftWrite(() => AsyncStorage.removeItem(getDraftStorageKey(templateId)));
}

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
