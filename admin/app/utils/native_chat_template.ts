/** Per-request Jinja parameters for supported native model chat templates. */
export function nativeChatTemplateKwargs(modelName: string): Record<string, boolean> | undefined {
  // Qwen3 enables reasoning by default. Its embedded GGUF template supports this
  // switch, and the managed llama.cpp server accepts chat_template_kwargs.
  if (/^qwen3(?:[-_.]|$)/i.test(modelName)) {
    return { enable_thinking: false }
  }
  return undefined
}
