import type { WorkoutTemplate } from '@/utils/workout-templates';

const pendingTemplates = new Map<string, WorkoutTemplate>();

export function setPendingWorkoutTemplate(template: WorkoutTemplate): void {
  pendingTemplates.set(template.id, template);
}

export function getPendingWorkoutTemplate(templateId: string | undefined) {
  return templateId ? pendingTemplates.get(templateId) ?? null : null;
}

export function clearPendingWorkoutTemplate(templateId: string | undefined): void {
  if (templateId) pendingTemplates.delete(templateId);
}
