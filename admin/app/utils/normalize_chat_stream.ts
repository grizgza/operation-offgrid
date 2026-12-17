import type { ChatCompletionChunk } from 'openai/resources/chat/completions.js'

export type NormalizedChatChunk = { message: { content: string; thinking: string }; done: boolean }

/** Parse inline reasoning markers while preserving trailing text and closing incomplete streams. */
export async function* normalizeChatStream(stream: AsyncIterable<ChatCompletionChunk>): AsyncGenerator<NormalizedChatChunk> {
  const partialTagSuffix = (tag: string, text: string) => {
    for (let length = Math.min(tag.length - 1, text.length); length >= 1; length--) {
      if (text.endsWith(tag.slice(0, length))) return length
    }
    return 0
  }

  let buffer = ''
  let inThinking = false
  let sawTerminalChunk = false

  for await (const chunk of stream) {
    const choice = chunk.choices[0]
    if (!choice) continue
    const delta = choice.delta
    const nativeThinking = (delta as any)?.thinking ?? ''
    buffer += delta?.content ?? ''
    let content = ''
    let thinking = ''

    while (buffer.length > 0) {
      if (inThinking) {
        const closeIndex = buffer.indexOf('</think>')
        if (closeIndex >= 0) {
          thinking += buffer.slice(0, closeIndex)
          buffer = buffer.slice(closeIndex + 8)
          inThinking = false
        } else {
          const hold = partialTagSuffix('</think>', buffer)
          thinking += buffer.slice(0, buffer.length - hold)
          buffer = buffer.slice(buffer.length - hold)
          break
        }
      } else {
        const openIndex = buffer.indexOf('<think>')
        if (openIndex >= 0) {
          content += buffer.slice(0, openIndex)
          buffer = buffer.slice(openIndex + 7)
          inThinking = true
        } else {
          const hold = partialTagSuffix('<think>', buffer)
          content += buffer.slice(0, buffer.length - hold)
          buffer = buffer.slice(buffer.length - hold)
          break
        }
      }
    }

    const done = choice.finish_reason !== null && choice.finish_reason !== undefined
    if (done && buffer) {
      if (inThinking) thinking += buffer
      else content += buffer
      buffer = ''
    }
    sawTerminalChunk ||= done
    yield { message: { content, thinking: nativeThinking + thinking }, done }
  }

  if (!sawTerminalChunk) {
    yield { message: { content: inThinking ? '' : buffer, thinking: inThinking ? buffer : '' }, done: true }
  }
}
