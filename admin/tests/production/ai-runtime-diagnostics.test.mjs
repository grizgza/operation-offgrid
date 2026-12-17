import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLlamaPerformance } from '../../build/app/utils/llama_performance.js'

test('llama.cpp performance parsing reports measured prompt and decode values only', () => {
  const logs = [
    'prompt eval time = 2.00 ms / 2 tokens (1.00 ms per token, 1000.00 tokens per second)',
    'eval time = 4.00 ms / 2 runs (2.00 ms per token, 500.00 tokens per second)',
  ].join('\n')
  assert.deepEqual(parseLlamaPerformance(logs), {
    promptTokens: 2,
    promptTokensPerSecond: 1000,
    generatedTokens: 2,
    generationTokensPerSecond: 500,
  })
})

test('llama.cpp 1.2 token-count timing format is parsed for runtime diagnostics', () => {
  const logs = [
    'prompt eval time = 5860.07 ms / 38 tokens (154.21 ms per token, 6.48 tokens per second)',
    'eval time = 1011.21 ms / 6 tokens (202.24 ms per token, 4.94 tokens per second)',
  ].join('\n')
  assert.deepEqual(parseLlamaPerformance(logs), {
    promptTokens: 38,
    promptTokensPerSecond: 6.48,
    generatedTokens: 6,
    generationTokensPerSecond: 4.94,
  })
})

test('llama.cpp performance parsing leaves unavailable or malformed measurements empty', () => {
  assert.deepEqual(parseLlamaPerformance('server started; no request timing available'), {
    promptTokens: null,
    promptTokensPerSecond: null,
    generatedTokens: null,
    generationTokensPerSecond: null,
  })
  assert.equal(parseLlamaPerformance('prompt eval time = unknown ms / 2 tokens').promptTokensPerSecond, null)
})
