import { test } from '@japa/runner'
import { listTranslationLanguages, planTranslationRoute } from '../../inertia/lib/translation_route_planner.js'

const directions = [
  { id: 'enes', from: 'en', to: 'es' }, { id: 'esen', from: 'es', to: 'en' },
  { id: 'enfr', from: 'en', to: 'fr' }, { id: 'fren', from: 'fr', to: 'en' },
  { id: 'ende', from: 'en', to: 'de' }, { id: 'deen', from: 'de', to: 'en' },
]

test('uses an installed direct direction when available', ({ assert }) => {
  const route = planTranslationRoute('en', 'es', directions, new Set(['enes']))
  assert.equal(route.kind, 'direct')
  assert.deepEqual(route.steps.map((step) => step.id), ['enes'])
  assert.deepEqual(route.missingIds, [])
})

test('reports a missing direct model without substituting an unrequested route', ({ assert }) => {
  const route = planTranslationRoute('es', 'en', directions, new Set())
  assert.equal(route.kind, 'direct')
  assert.deepEqual(route.missingIds, ['esen'])
})

test('uses English as an explicit pivot when both required models are installed', ({ assert }) => {
  const route = planTranslationRoute('fr', 'de', directions, new Set(['fren', 'ende']))
  assert.equal(route.kind, 'via-english')
  assert.deepEqual(route.steps.map((step) => [step.from, step.to]), [['fr', 'en'], ['en', 'de']])
  assert.deepEqual(route.missingIds, [])
})

test('identifies the missing half of an English-pivot route', ({ assert }) => {
  const route = planTranslationRoute('es', 'fr', directions, new Set(['esen']))
  assert.equal(route.kind, 'via-english')
  assert.deepEqual(route.missingIds, ['enfr'])
})

test('does not run a same-language request', ({ assert }) => {
  assert.equal(planTranslationRoute('de', 'de', directions, new Set()).kind, 'same-language')
})

test('adds languages automatically from registered directions', ({ assert }) => {
  const languages = listTranslationLanguages([...directions, { id: 'jaen', from: 'ja', to: 'en' }])
  assert.deepEqual(languages.find((language) => language.code === 'ja'), { code: 'ja', label: 'JA' })
})
