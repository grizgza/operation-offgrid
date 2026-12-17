export function isUnavailableOptionalLibzim(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const code = (error as NodeJS.ErrnoException).code
  return ['ERR_DLOPEN_FAILED', 'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'].includes(code ?? '') ||
    /could not locate the bindings file/i.test(error.message)
}
