import { useState, type FormEvent } from 'react'
import type { Member } from '../data'
import { useDatabase } from '../database'
import { DEVELOPER_ROLES, suggestedUsername, validUsername } from '../lib/member-profile'
import { teamRpc } from '../lib/team'
import { useStore } from '../store'
import { Button, Field, Input, Select } from '../ui'

export default function MemberProfileForm({ member, onboarding = false }: { member: Member; onboarding?: boolean }) {
  const database = useDatabase()
  const store = useStore()
  const [username, setUsername] = useState(() => suggestedUsername(validUsername(member.name) ? member.name : member.handle))
  const [specialty, setSpecialty] = useState<string>(member.specialty ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const invalid = !validUsername(username)
  const save = async (event: FormEvent) => {
    event.preventDefault(); setSubmitted(true)
    if (invalid || !specialty || busy) return
    setBusy(true); setError('')
    try {
      await database.writer?.flush()
      await teamRpc('update_devug_profile', { p_username: username.trim(), p_specialty: specialty })
      if (onboarding && store.route !== 'open' && store.route !== 'project') store.go('home')
      database.reload()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your profile.'); setBusy(false) }
  }
  return <form onSubmit={save} noValidate className="space-y-5">
    <Field label="Preferred username" hint={submitted && invalid ? <span className="text-danger">Use 3–24 letters, numbers, underscores or hyphens. Start with a letter or number.</span> : 'This is the name your teammates will see throughout Devug.'}>
      <Input aria-label="Preferred username" aria-invalid={submitted && invalid} autoFocus={onboarding} value={username} onChange={event => { setUsername(event.target.value); setError('') }} maxLength={24} autoComplete="nickname" autoCapitalize="none" spellCheck={false} disabled={busy} placeholder="e.g. mike-dev" />
    </Field>
    <Field label="What kind of developer are you?" hint="Shown on your team profile to help people find the right teammate for a task.">
      <Select label="Developer role" value={specialty} onChange={setSpecialty} options={['', ...DEVELOPER_ROLES]} render={value => value || 'Choose your role'} disabled={busy} />
    </Field>
    <p className="text-[12px] leading-relaxed text-label3">Your developer role does not change project access or admin permissions. You can update it in Settings.</p>
    {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger/5 p-3 text-[13px] text-danger">{error}</p>}
    <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !username.trim() || !specialty}>{busy ? 'Saving…' : onboarding ? 'Continue to Devug' : 'Save profile'}</Button>
  </form>
}
