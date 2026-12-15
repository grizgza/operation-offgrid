/** Addresses accepted by the Notes editor and its explicit link opener. */
export function safeNotesLink(value: string): boolean {
  if (/[\u0000-\u0020\u007f]/.test(value)) return false
  try {
    const url = new URL(value)
    return (['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname)) ||
      (url.protocol === 'mailto:' && Boolean(url.pathname)) ||
      (url.protocol === 'nomad-note:' && Boolean(url.hostname))
  } catch { return false }
}
