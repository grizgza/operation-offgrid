import axios from 'axios'
import { useState, type FormEvent } from 'react'

type Policy = { idleMinutes: number; maximumHours: number }
type Session = { id: string; created: number; activity: number; current: boolean }

export default function SessionSettings({ policy, sessions, enabled }: {
  policy: Policy; sessions: Session[]; enabled: boolean
}) {
  const [idle, setIdle] = useState(policy.idleMinutes)
  const [maximum, setMaximum] = useState(policy.maximumHours)
  const [rows, setRows] = useState(sessions)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setNotice('')
    try {
      await axios.put('/api/session/policy', { idleMinutes: idle, maximumHours: maximum })
      setNotice('Session policy saved.')
    } catch { setNotice('Could not save. Idle time must be within the maximum session duration.') }
    finally { setBusy(false) }
  }
  async function revoke(id: string) {
    if (!window.confirm(id === 'all' ? 'Sign out all OFFGRID sessions, including this one?' : 'Revoke this session?')) return
    setBusy(true); setNotice('')
    try {
      const { data } = await axios.post('/api/session/revoke', { id })
      if (!data.currentValid) { window.location.assign('/login'); return }
      setRows(rows.filter(row => row.id !== id))
      setNotice('Session revoked.')
    } catch { setNotice('Could not revoke the session. Refresh and try again.') }
    finally { setBusy(false) }
  }
  return <section className="mt-8 space-y-4 rounded-xl border border-border-default bg-surface-primary p-4">
    <h2 className="text-lg font-semibold">Sessions</h2>
    <p className="text-sm text-text-secondary">Inactive sessions expire even while background requests continue. The maximum duration applies from sign-in.</p>
    <form onSubmit={save} className="space-y-3">
      <label className="block">Inactivity timeout (minutes)
        <input type="number" min={1} max={1440} required value={idle} onChange={e => setIdle(Number(e.target.value))}
          className="mt-1 block w-full rounded border border-border-default bg-surface-secondary p-2" />
      </label>
      <label className="block">Maximum session duration (hours)
        <input type="number" min={1} max={24} required value={maximum} onChange={e => setMaximum(Number(e.target.value))}
          className="mt-1 block w-full rounded border border-border-default bg-surface-secondary p-2" />
      </label>
      <button disabled={busy} className="rounded bg-brand-primary px-4 py-2 text-on-primary">Save session policy</button>
    </form>
    {enabled && <div className="space-y-3">
      <h3 className="font-semibold">Active sessions</h3>
      {rows.length ? rows.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{row.current ? 'This session' : 'Other session'} · Signed in {new Date(row.created).toLocaleString()}</span>
        <button disabled={busy} onClick={() => void revoke(row.id)} className="rounded border border-border-default px-3 py-1">Revoke</button>
      </div>) : <p className="text-sm text-text-secondary">No active sessions listed.</p>}
      <button disabled={busy} onClick={() => void revoke('all')} className="rounded border border-border-default px-3 py-2 text-sm">Sign out all sessions</button>
    </div>}
    {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
  </section>
}
