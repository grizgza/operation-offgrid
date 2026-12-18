import { test } from '@japa/runner'
import { chatErrorMessage } from '../../inertia/lib/chatErrorMessage.js'

test('chat errors preserve actionable safe runtime failures without exposing unknown details', ({ assert }) => {
  assert.include(chatErrorMessage(new Error('Not enough free memory to load this model safely.')), 'not enough available memory')
  assert.include(chatErrorMessage(new Error('This conversation needs approximately 900 context tokens, but the configured window is 512. Reduce the conversation or increase the configured context. No message was truncated.')), 'No message was truncated.')
  assert.include(chatErrorMessage(new Error('Model "missing.gguf" is not installed in /private/path.')), 'selected model is unavailable')
  assert.include(chatErrorMessage(new Error('llama-server did not become healthy within 90 seconds.')), 'inference runtime could not start')
  assert.include(chatErrorMessage(new Error('Request timed out')), 'timed out')
  assert.equal(chatErrorMessage(new Error('Failed to fetch')), 'The chat request could not reach Operation OFFGRID. Check the Command Center connection and retry.')
  assert.equal(chatErrorMessage(new Error('Error: secret token /data/private stack trace')), 'Operation OFFGRID could not complete this AI request. Check the selected model and local runtime status, then retry.')
})
