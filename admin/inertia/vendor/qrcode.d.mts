// Types for the vendored MIT-licensed QR Code Generator 1.4.4.
interface QRCode {
  addData(data: string, mode?: 'Byte'): void
  make(): void
  getModuleCount(): number
  isDark(row: number, col: number): boolean
}
declare function qrcode(type: 0, correction: 'M'): QRCode
export default qrcode
