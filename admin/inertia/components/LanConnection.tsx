import { useEffect, useMemo, useState } from 'react'
import qrcode from '../vendor/qrcode.mjs'

function ConnectionQr({ address }: { address: string }) {
  const qr = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(address, 'Byte')
    code.make()
    const count = code.getModuleCount()
    let path = ''
    for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
      if (code.isDark(row, col)) path += `M${col + 4},${row + 4}h1v1h-1z`
    }
    return { size: count + 8, path }
  }, [address])
  return <svg role="img" aria-label="QR code for the displayed OFFGRID address"
    viewBox={`0 0 ${qr.size} ${qr.size}`} className="h-48 w-48 max-w-full bg-white" shapeRendering="crispEdges">
    <path fill="#fff" d={`M0 0h${qr.size}v${qr.size}H0z`} />
    <path fill="#000" d={qr.path} />
  </svg>
}

async function copyAddress(address: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(address); return true } catch {}
  }
  const input = document.createElement('textarea')
  input.value = address
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.appendChild(input)
  input.select()
  const copied = document.execCommand('copy')
  input.remove()
  return copied
}

export default function LanConnection() {
  const [urls, setUrls] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  const [status, setStatus] = useState('Checking LAN access…')
  const [message, setMessage] = useState('')
  useEffect(() => {
    let alive = true
    let pending = false
    async function refresh() {
      if (document.visibilityState !== 'visible' || pending) return
      pending = true
      try {
        const response = await fetch('/api/settings/access/connection', { cache: 'no-store', redirect: 'error' })
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error()
        const info = await response.json()
        const addresses = info.enabled === true && info.active === true && Array.isArray(info.urls)
          ? info.urls.filter((url: unknown) => typeof url === 'string' && /^http:\/\/(?:10|172|192)\.[0-9.]+:[0-9]{4,5}\/$/.test(url)) : []
        if (alive) {
          setUrls(addresses)
          setSelected((old) => addresses.includes(old) ? old : addresses[0] || '')
          setStatus(!info.enabled || !info.active ? 'LAN access is not active. Save and restart after enabling it.'
            : addresses.length ? '' : 'No suitable local network address was detected.')
        }
      } catch {
        if (alive) { setUrls([]); setSelected(''); setStatus('Could not check the LAN listener. Return to this page to retry.') }
      } finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 15000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { alive = false; clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return <section className="my-6 space-y-3 rounded border border-border-subtle p-4" aria-label="LAN connection sharing">
    <h2 className="text-lg font-semibold">Connect another device</h2>
    <p className="text-sm text-text-secondary">Connect both devices to the same trusted Wi-Fi network, then scan the code or enter the address. Sign in if prompted.</p>
    {status && <p role="status" className="text-sm text-text-secondary">{status}</p>}
    {urls.length > 1 && <label className="block">Network address
      <select className="ml-2 rounded border border-border-subtle bg-surface-secondary p-2" value={selected}
        onChange={(event) => { setSelected(event.target.value); setMessage('') }}>
        {urls.map((url) => <option key={url} value={url}>{url}</option>)}
      </select>
    </label>}
    {selected && <>
      <ConnectionQr address={selected} />
      <p className="break-all font-mono text-sm">{selected}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rounded border border-border-subtle px-3 py-2" onClick={async () =>
          setMessage(await copyAddress(selected) ? 'Address copied.' : 'Copy unavailable. Select the address above.')}>Copy Address</button>
        {typeof navigator.share === 'function' && <button type="button" className="rounded border border-border-subtle px-3 py-2"
          onClick={async () => { try { await navigator.share({ title: 'OFFGRID address', url: selected }) } catch {} }}>Share Address</button>}
      </div>
      <p className="text-sm text-text-secondary">Other-device reachability has not been verified.</p>
    </>}
    <p role="status" className="text-sm text-text-secondary">{message}</p>
  </section>
}
