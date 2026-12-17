import { test } from '@japa/runner'
import { normalizeChatStream } from '../../app/utils/normalize_chat_stream.js'

async function* chunks(contents: Array<{ content?: string; thinking?: string; finish_reason?: string | null }>) {
  for (const chunk of contents) {
    yield { choices: [{ delta: { content: chunk.content, thinking: chunk.thinking }, finish_reason: chunk.finish_reason ?? null }] } as any
  }
}

test('native stream parser separates split thinking tags and preserves visible content', async ({ assert }) => {
  const result = []
  for await (const item of normalizeChatStream(chunks([
    { content: 'Answer <thi' },
    { content: 'nk>private reasoning</think> 4', finish_reason: 'stop' },
  ]))) result.push(item)

  assert.deepEqual(result, [
    { message: { content: 'Answer ', thinking: '' }, done: false },
    { message: { content: ' 4', thinking: 'private reasoning' }, done: true },
  ])
})

test('native stream parser flushes partial markers at terminal chunks', async ({ assert }) => {
  const result = []
  for await (const item of normalizeChatStream(chunks([{ content: 'The answer is <thi', finish_reason: 'stop' }]))) result.push(item)

  assert.deepEqual(result, [{ message: { content: 'The answer is <thi', thinking: '' }, done: true }])
})

test('native stream parser emits a final completion marker on an interrupted stream', async ({ assert }) => {
  const result = []
  for await (const item of normalizeChatStream(chunks([{ content: 'Partial answer' }]))) result.push(item)

  assert.equal(result.map((item) => item.message.content).join(''), 'Partial answer')
  assert.isTrue(result.at(-1)?.done)
})
