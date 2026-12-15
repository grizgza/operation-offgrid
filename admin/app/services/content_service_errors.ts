export type ContentErrorCode = 'internet_unavailable' | 'catalog_unavailable' | 'insufficient_storage' | 'download_unavailable' | 'invalid_selection' | 'storage_unavailable'

export class ContentServiceError extends Error {
  constructor(public code: ContentErrorCode, message: string, public status = 503) {
    super(message)
    this.name = 'ContentServiceError'
  }
}

export function catalogError(error?: unknown): ContentServiceError {
  const code = (error as { code?: string } | undefined)?.code
  if (code && ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ECONNREFUSED'].includes(code)) {
    return new ContentServiceError('internet_unavailable', 'Cannot reach the content catalog. Check the device internet connection and try again.')
  }
  return new ContentServiceError('catalog_unavailable', 'The remote content catalog is unavailable or returned an unexpected response. Try again later.')
}

export function sendContentError(error: unknown, response: { status: (code: number) => { send: (body: unknown) => unknown } }) {
  if (!(error instanceof ContentServiceError)) throw error
  return response.status(error.status).send({ code: error.code, message: error.message })
}
