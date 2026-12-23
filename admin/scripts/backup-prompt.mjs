import { stdin, stdout } from 'node:process'

/** Read one hidden interactive secret without closing stdin after the first line. */
export async function readSecret(label, input = stdin, output = stdout) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') throw new Error('Secret entry requires an interactive terminal; passphrases are never accepted as command-line arguments')
  output.write(`${label}: `)
  const wasRaw = input.isRaw
  input.setRawMode(true)
  try {
    return await new Promise((resolve, reject) => {
      let value = ''
      const cleanup = () => {
        input.off('data', onData)
        input.off('end', onEnd)
        input.off('error', onError)
        input.pause()
      }
      const onData = (chunk) => {
        for (const byte of chunk) {
          if (byte === 3) { cleanup(); reject(new Error('Cancelled')); return }
          if (byte === 13 || byte === 10) { cleanup(); output.write('\n'); resolve(value); return }
          if (byte === 8 || byte === 127) value = value.slice(0, -1)
          else if (byte >= 32 && byte <= 126) value += String.fromCharCode(byte)
        }
      }
      const onEnd = () => { cleanup(); reject(new Error('No passphrase was entered')) }
      const onError = (error) => { cleanup(); reject(error) }
      input.on('data', onData)
      input.once('end', onEnd)
      input.once('error', onError)
      input.resume()
    })
  } finally {
    input.setRawMode(wasRaw ?? false)
  }
}
