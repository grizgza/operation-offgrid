import { test } from '@japa/runner'
import { nativeChatTemplateKwargs } from '../../app/utils/native_chat_template.js'

test('native Qwen3 chat defaults to non-thinking through its embedded template', ({ assert }) => {
  assert.deepEqual(nativeChatTemplateKwargs('Qwen3-1.7B-Q4_K_M.gguf'), { enable_thinking: false })
  assert.deepEqual(nativeChatTemplateKwargs('qwen3_1.7b.gguf'), { enable_thinking: false })
})

test('native chat template options do not alter other model families', ({ assert }) => {
  assert.isUndefined(nativeChatTemplateKwargs('qwen2.5-1.5b-instruct-q4_k_m.gguf'))
  assert.isUndefined(nativeChatTemplateKwargs('nomic-embed-text-v1.5.Q4_K_M.gguf'))
})
