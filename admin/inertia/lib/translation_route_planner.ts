export type TranslationDirection = { id: string; from: string; to: string }
export type TranslationStep = { id: string; from: string; to: string }
export type TranslationRoute = { kind: 'direct' | 'via-english' | 'same-language'; steps: TranslationStep[]; missingIds: string[] }
export type TranslationLanguage = { code: string; label: string }

const LANGUAGE_LABELS: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German' }

/** Build selector options from registered pack directions so new catalog languages appear automatically. */
export function listTranslationLanguages(directions: TranslationDirection[]): TranslationLanguage[] {
  const codes = new Set(directions.flatMap(({ from, to }) => [from, to]))
  return Array.from(codes, (code) => ({ code, label: LANGUAGE_LABELS[code] ?? code.toUpperCase() }))
}

/** Prefer a direct installed pack; use two installed English pivot packs only when needed. */
export function planTranslationRoute(source: string, destination: string, directions: TranslationDirection[], installedIds: Set<string>): TranslationRoute {
  if (source === destination) return { kind: 'same-language', steps: [], missingIds: [] }

  const supported = new Map(directions.map((direction) => [direction.id, direction]))
  const directId = `${source}${destination}`
  if (supported.has(directId)) {
    return {
      kind: 'direct',
      steps: [{ id: directId, from: source, to: destination }],
      missingIds: installedIds.has(directId) ? [] : [directId],
    }
  }

  if (source === 'en' || destination === 'en') return { kind: 'direct', steps: [], missingIds: [directId] }
  const steps = [`${source}en`, `en${destination}`].map((id) => supported.get(id)).filter((value): value is TranslationDirection => Boolean(value))
  if (steps.length !== 2) return { kind: 'via-english', steps: [], missingIds: [] }
  return {
    kind: 'via-english',
    steps: steps.map(({ id, from, to }) => ({ id, from, to })),
    missingIds: steps.map((step) => step.id).filter((id) => !installedIds.has(id)),
  }
}
