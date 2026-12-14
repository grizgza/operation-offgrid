/** Return a concise, non-sensitive explanation for errors surfaced by AI chat. */
export function chatErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const value = message.trim()

  if (/context.{0,40}(limit|window|token)|conversation needs approximately/i.test(value)) {
    if (/^This conversation needs approximately \d+ context tokens[\s\S]{0,260}No message was truncated\.$/i.test(value)) return value
    return 'This conversation is longer than the model’s context window. Start a new chat or shorten the conversation; no message was silently truncated.'
  }
  if (/not enough (available )?memory|insufficient memory|memory.{0,30}(load|model)/i.test(value)) {
    return 'There is not enough available memory to load this model safely. Close other apps or choose a smaller model or context size.'
  }
  if (/model.{0,50}(not installed|unavailable|could not be found)|not installed.{0,40}model/i.test(value)) {
    return 'The selected model is unavailable. Choose an installed chat model in AI Models and Settings.'
  }
  if (/llama-server|inference runtime|runtime.{0,30}(healthy|start|unavailable|shutting down)/i.test(value)) {
    return 'The local inference runtime could not start or became unavailable. Check AI Models and Settings, then retry.'
  }
  if (/timed? ?out|timeout/i.test(value)) {
    return 'The AI request timed out. Check that the selected model is installed and that the local inference runtime is available, then retry.'
  }
  if (/failed to fetch|networkerror|network request failed|load failed|http error: [45]\d\d/i.test(value)) {
    return 'The chat request could not reach Operation OFFGRID. Check the Command Center connection and retry.'
  }
  if (/cancelled|canceled|aborterror/i.test(value)) return 'The chat request was cancelled.'
  return 'Operation OFFGRID could not complete this AI request. Check the selected model and local runtime status, then retry.'
}
