import { useState, useRef, type FormEvent } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'
import SessionSettings from '~/components/SessionSettings'
import LanConnection from '~/components/LanConnection'

type Access = {
  authEnabled: boolean
  hasPassword: boolean
  lanEnabled: boolean
  activeLan: boolean
  revision: string
  listeningAddress: string
  localAccessAddress: string
  restartRequired: boolean
  restartAvailable: boolean
  restartLogPath: string
  instanceId: string
  sessionPolicy: { idleMinutes: number; maximumHours: number }
  sessions: { id: string; created: number; activity: number; current: boolean }[]
}

export default function AccessPage({ access }: { access: Access }) {
  const [authEnabled, setAuthEnabled] = useState(access.authEnabled)
  const [lanEnabled, setLanEnabled] = useState(access.lanEnabled)
  const [password, setPassword] = useState('')
  const [remove, setRemove] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [restartOnSave, setRestartOnSave] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [restartError, setRestartError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const warn = !authEnabled && (lanEnabled || (access.activeLan && access.authEnabled))
  const requiresConfirmation = warn && (access.authEnabled || !access.lanEnabled)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await axios.put('/api/settings/access', {
        authEnabled, lanEnabled, confirmed, revision: access.revision,
        password: remove ? null : password || undefined,
        restart: restartOnSave,
      })
      if (response.data?.restartRequested) {
        setRestarting(true)
        const deadline = Date.now() + 120_000
        while (Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 1500))
          try {
            const health = await fetch(`/api/health?restart_probe=${Date.now()}`, { cache: 'no-store' })
            const instance = health.headers.get('X-Nomad-Instance')
            if (health.ok && instance && instance !== access.instanceId) { window.location.assign('/home'); return }
          } catch {}
        }
        setRestarting(false)
        setRestartOnSave(false)
        setRestartError(`Operation OFFGRID did not reconnect within two minutes. Check ${access.restartLogPath}, then start it with: bash install/termux_core.sh start. On the phone, open ${access.localAccessAddress}.`)
        return
      }
      window.location.assign(authEnabled ? '/login' : '/settings/access')
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error || 'Could not save access settings.' : 'Could not save access settings.')
      setSaving(false)
      setRestartOnSave(false)
    }
  }

  return (
    <SettingsLayout>
      <main className="w-full max-w-2xl p-6 text-text-primary">
        <h1 className="mb-5 text-2xl font-semibold">Access</h1>
        <p className="mb-4 text-sm text-text-secondary">Active listener: {access.listeningAddress}</p>
        {access.restartRequired && <p role="status" className="mb-4 rounded border border-amber-500 bg-amber-50 p-3 text-amber-900">Restart Required — saved network settings differ from the active listener.</p>}
        {restartError && <p role="alert" className="mb-4 rounded border border-red-500 bg-red-50 p-3 text-red-900">{restartError}</p>}
        <form ref={formRef} className="space-y-5" onSubmit={save}>
          <label className="flex items-center gap-3">
            <input type="checkbox" checked={authEnabled} onChange={(event) => {
              setAuthEnabled(event.target.checked)
              if (event.target.checked) setRemove(false)
              setConfirmed(false)
            }} />
            Enable Authentication
          </label>
          <label className="block">
            <span className="block">{access.hasPassword ? 'New administrator password' : 'Administrator password'}</span>
            <input className="mt-2 w-full rounded border border-border-subtle bg-surface-secondary p-2"
              type="password" autoComplete="new-password" minLength={12} value={password} disabled={remove}
              required={authEnabled && !access.hasPassword}
              onChange={(event) => setPassword(event.target.value)} />
            <span className="text-sm text-text-secondary">
              {access.hasPassword ? 'Leave blank to keep the current password.' : 'Use at least 12 characters.'}
            </span>
          </label>
          {access.hasPassword && (
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={remove} disabled={authEnabled}
                onChange={(event) => { setRemove(event.target.checked); setPassword('') }} />
              Remove the saved password
            </label>
          )}
          <label className="flex items-center gap-3">
            <input type="checkbox" checked={lanEnabled} onChange={(event) => {
              setLanEnabled(event.target.checked)
              setConfirmed(false)
            }} />
            Enable LAN access
          </label>
          {lanEnabled && !access.activeLan &&
            <p className="text-sm text-text-secondary">Restart Operation OFFGRID after saving to open the network listener.</p>}
          {warn && (
            <div className="space-y-2 rounded border border-amber-500 p-3">
              <p>Anyone who can reach this server can use the Command Center and change its settings without a password. Use this only on a network you trust.</p>
              {requiresConfirmation && (
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={confirmed} required
                    onChange={(event) => setConfirmed(event.target.checked)} />
                  I confirm that I want to allow access without authentication.
                </label>
              )}
            </div>
          )}
          {error && <p role="alert" className="text-red-600">{error}</p>}
          <button type="submit" className="rounded bg-brand-primary px-4 py-2 text-on-primary"
            disabled={saving || (remove && authEnabled)}>
            {saving ? 'Saving…' : 'Save access settings'}
          </button>
          {!access.restartAvailable && <p className="text-sm text-text-secondary">Save &amp; Restart is available in the managed Termux installation.</p>}
          <button type="button" className="ml-3 rounded border border-desert-green px-4 py-2 text-desert-green disabled:opacity-50"
            disabled={saving || !access.restartAvailable || (remove && authEnabled)}
            onClick={() => {
              const remote = !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
              const warning = !lanEnabled && access.activeLan && remote
                ? `LAN access will be disabled and this browser will disconnect. Continue? Open ${access.localAccessAddress} on the phone after restart.`
                : 'Save these settings and restart Operation OFFGRID?'
              if (!window.confirm(warning)) return
              setRestartOnSave(true)
              setTimeout(() => formRef.current?.requestSubmit(), 0)
            }}>
            Save &amp; Restart
          </button>
        </form>
        <LanConnection />
        <SessionSettings policy={access.sessionPolicy} sessions={access.sessions} enabled={access.authEnabled} />
        {restarting && <div role="alert" aria-live="assertive" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 p-8 text-center text-white"><div><div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-white/30 border-t-white" /><h2 className="text-3xl font-bold">Operation OFFGRID is restarting</h2><p className="mt-3">This page will reconnect automatically. If LAN access was disabled, open {access.localAccessAddress} on the phone after restart.</p></div></div>}
      </main>
    </SettingsLayout>
  )
}
