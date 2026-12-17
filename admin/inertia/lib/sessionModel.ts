/** Select only a model which the current model inventory says is installed. */
export function resolveAvailableSessionModel(
  sessionModel: string | null | undefined,
  installedModels: string[],
  currentModel: string,
  preferredModel?: string
): string {
  if (sessionModel && installedModels.includes(sessionModel)) return sessionModel
  if (currentModel && installedModels.includes(currentModel)) return currentModel
  if (preferredModel && installedModels.includes(preferredModel)) return preferredModel
  return installedModels[0] ?? ''
}
