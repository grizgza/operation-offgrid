import { useState, type FormEvent } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'

type Access = {
  authEnabled: boolean
  hasPassword: boolean
  lanEnabled: boolean
  activeLan: boolean
  revision: string
}

export default function AccessPage({ access }: { access: Access }) {
  const [authEnabled, setAuthEnabled] = useState(access.authEnabled)
  const [lanEnabled, setLanEnabled] = useState(access.lanEnabled)
  const [password, setPassword] = useState('')
  const [remove, setRemove] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const warn = !authEnabled && (lanEnabled || (access.activeLan && access.authEnabled))
  const requiresConfirmation = warn && (access.authEnabled || !access.lanEnabled)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await axios.put('/api/settings/access', {
        authEnabled, lanEnabled, confirmed, revision: access.revision,
        password: remove ? null : password || undefined,
      })
      window.location.assign(authEnabled ? '/login' : '/settings/access')
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error || 'Could not save access settings.' : 'Could not save access settings.')
      setSaving(false)
    }
  }

  return (
    <SettingsLayout>
      <main className="w-full max-w-2xl p-6 text-text-primary">
        <h1 className="mb-5 text-2xl font-semibold">Access</h1>
        <form className="space-y-5" onSubmit={save}>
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
            <p className="text-sm text-text-secondary">Restart N.O.M.A.D. after saving to open the network listener.</p>}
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
          <button type="submit" className="rounded bg-desert-green px-4 py-2 text-white"
            disabled={saving || (remove && authEnabled)}>
            {saving ? 'Saving…' : 'Save access settings'}
          </button>
        </form>
      </main>
    </SettingsLayout>
  )
}
