export function isUnavailableOptionalLibzim(error: unknown): boolean {
  return error instanceof Error && ['ERR_DLOPEN_FAILED', 'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'].includes((error as NodeJS.ErrnoException).code ?? '')
}
