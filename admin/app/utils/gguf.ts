import { NativeInferenceError } from '#services/native_inference_service'

const SCALAR_WIDTHS: Record<number, number> = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 }

/** Validate the fixed GGUF header and at least the first metadata entry without reading model weights. */
export function validateGgufHeader(bytes: Uint8Array) {
  if (bytes.byteLength < 24 || Buffer.from(bytes.subarray(0, 4)).toString('ascii') !== 'GGUF') {
    throw new NativeInferenceError('This file does not contain a valid GGUF header.', 422)
  }
  const header = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const version = header.readUInt32LE(4)
  const tensorCount = Number(header.readBigUInt64LE(8))
  const metadataCount = Number(header.readBigUInt64LE(16))
  if (![1, 2, 3].includes(version) || !Number.isSafeInteger(tensorCount) || tensorCount < 1 || tensorCount > 10_000_000 ||
    !Number.isSafeInteger(metadataCount) || metadataCount < 1 || metadataCount > 1_000_000) {
    throw new NativeInferenceError('The GGUF header is incomplete or has unsupported structural values.', 422)
  }

  let offset = 24
  const requireBytes = (length: number) => {
    if (!Number.isSafeInteger(length) || length < 0 || offset + length > header.length) {
      throw new NativeInferenceError('The GGUF metadata header is truncated.', 422)
    }
  }
  const readU64 = () => { requireBytes(8); const value = Number(header.readBigUInt64LE(offset)); offset += 8; return value }
  const keyLength = readU64()
  if (keyLength < 1 || keyLength > 4096) throw new NativeInferenceError('The GGUF metadata key is invalid.', 422)
  requireBytes(keyLength); offset += keyLength
  requireBytes(4)
  const type = header.readUInt32LE(offset); offset += 4
  if (type === 8) {
    const valueLength = readU64()
    if (valueLength > 1024 * 1024) throw new NativeInferenceError('The GGUF metadata string is too large.', 422)
    requireBytes(valueLength); offset += valueLength
  } else if (type === 9) {
    requireBytes(4)
    const elementType = header.readUInt32LE(offset); offset += 4
    const count = readU64()
    if (count > 100_000) throw new NativeInferenceError('The GGUF metadata array is too large.', 422)
    if (elementType === 8) {
      for (let index = 0; index < count; index++) {
        const length = readU64()
        if (length > 1024 * 1024) throw new NativeInferenceError('The GGUF metadata string is too large.', 422)
        requireBytes(length); offset += length
      }
    } else {
      const width = SCALAR_WIDTHS[elementType]
      if (!width) throw new NativeInferenceError('The GGUF metadata array type is unsupported.', 422)
      requireBytes(count * width); offset += count * width
    }
  } else {
    const width = SCALAR_WIDTHS[type]
    if (!width) throw new NativeInferenceError('The GGUF metadata value type is unsupported.', 422)
    requireBytes(width); offset += width
  }
  if (offset >= header.length) throw new NativeInferenceError('The GGUF file has no tensor data after its metadata header.', 422)
  return { version, tensorCount, metadataCount }
}
