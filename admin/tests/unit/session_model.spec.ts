import { test } from '@japa/runner'
import { resolveAvailableSessionModel } from '../../inertia/lib/sessionModel.js'

test('available conversation model is preserved', ({ assert }) => {
  assert.equal(resolveAvailableSessionModel('Qwen3.gguf', ['Qwen3.gguf'], '', 'Qwen2.gguf'), 'Qwen3.gguf')
})

test('removed conversation model falls back to a currently installed preference', ({ assert }) => {
  assert.equal(resolveAvailableSessionModel('removed.gguf', ['Qwen3.gguf'], '', 'Qwen3.gguf'), 'Qwen3.gguf')
})

test('stale session and preference fall back to the current available model', ({ assert }) => {
  assert.equal(resolveAvailableSessionModel('removed.gguf', ['Qwen3.gguf'], 'Qwen3.gguf', 'gone.gguf'), 'Qwen3.gguf')
})

test('empty inventory yields no invalid model identifier', ({ assert }) => {
  assert.equal(resolveAvailableSessionModel('removed.gguf', [], '', 'gone.gguf'), '')
})
