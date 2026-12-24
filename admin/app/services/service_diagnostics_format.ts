// Omit entire lines containing credentials. Structured logs are reduced to their
// message and timestamp; request headers and arbitrary object fields never leave the server.
export function sanitizeDiagnosticLine(input: string): string | null {
  let line = input.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trim()
  if (!line) return null
  if (line.startsWith('{')) {
    try {
      const obj = JSON.parse(line)
      if (typeof obj.msg !== 'string' && typeof obj.message !== 'string') return null
      const timestamp = typeof obj.time === 'number' && Number.isFinite(obj.time)
        ? new Date(obj.time).toString() : ''
      line = (timestamp ? timestamp + ' ' : '') + (obj.msg ?? obj.message)
    } catch { return null }
  }
  if (/authorization|\bauth\b|cookie|password|passwd|\bpwd\b|passphrase|secret|credential|session|csrf|xsrf|token|\bjwt\b|api[ _-]?key|\bbearer\b|app[ _-]?key|private[ _-]?key|\bkey\s*[:=]|\bprompt\s*[:=]|https?:\/\//i.test(line)) return null
  line = line.replace(/\?[^\s]*/g, '?[redacted]')
    .replace(/[A-Za-z0-9+/_=-]{24,}/g, '[redacted]')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[redacted]')
  return line.slice(0, 500) || null
}

export function parseProcessStat(text: string) {
  const end = text.lastIndexOf(') ')
  if (end < 0) return null
  const fields = text.slice(end + 2).trim().split(/\s+/)
  const values = [fields[11], fields[12], fields[19], fields[21]]
  if (values.some((value) => !/^\d+$/.test(value ?? ''))) return null
  return { state: fields[0], ticks: Number(fields[11]) + Number(fields[12]), start: Number(fields[19]), rss: Number(fields[21]) }
}
