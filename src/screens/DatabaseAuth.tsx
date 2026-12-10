import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { useDatabase } from '../database'
import { supabase } from '../lib/supabase'
import { useStore } from '../store'
import { AuthField, AuthFrame, CommitCard, Divider, Heading, Item, OutlineButton, PasswordInput, Story, TextInput } from './Auth'
import { GithubCTA, InviteCTA, MONO_LABEL } from './landing/parts'
import { cx } from '../ui'
import { teamRpc, type InviteCheck } from '../lib/team'
import { rememberInvite, type InviteKind } from '../lib/invite-context'

export default function DatabaseAuth({ register = false, inviteCode, inviteKind = 'workspace', onBackToCode }: { register?: boolean; inviteCode?: string; inviteKind?: InviteKind; onBackToCode?: () => void }) {
  const { go } = useStore()
  const { recovery, finishRecovery, authError, clearAuthError } = useDatabase()
  const uid = useId()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reset, setReset] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const visibleError = error || authError
  const signingUp = register && !reset && !recovery
  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim())
  const invalidPassword = !reset && (register || recovery ? password.length < 8 : !password)
  const errors = submitted ? {
    name: signingUp && !name.trim() ? 'Tell your team what to call you.' : undefined,
    email: !recovery && !validEmail ? 'Enter a valid email address.' : undefined,
    password: invalidPassword ? (register || recovery ? 'Use at least 8 characters.' : 'Enter your password.') : undefined,
  } : {}
  const mode = recovery ? 'recovery' : reset ? 'reset' : register ? 'register' : 'login'
  const changeReset = (value: boolean) => { setReset(value); setSubmitted(false); setError(''); setNotice('') }
  const signInWithGithub = async () => {
    if (!supabase || busy) return
    setBusy(true); setError(''); setNotice('')
    if (authError) { go('login'); clearAuthError() }
    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY! }, signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error('Could not check GitHub sign-in. Please try again.')
      const settings = await response.json()
      if (!settings.external?.github) throw new Error('GitHub sign-in is not configured yet. Ask Mike-Rp to enable GitHub in Supabase.')
      if (register && !inviteCode) throw new Error('Enter a valid invitation before creating an account.')
      if (inviteCode) rememberInvite(inviteKind, inviteCode)
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: `${window.location.origin}/?auth=callback` } })
      if (error) throw error
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause ? String(cause.message) : 'Could not start GitHub sign-in.')
    } finally { setBusy(false) }
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || busy) return
    setSubmitted(true)
    if ((!recovery && !validEmail) || invalidPassword || (signingUp && !name.trim())) return
    setBusy(true); setError(''); setNotice('')
    if (authError) { go('login'); clearAuthError() }
    try {
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        finishRecovery(); go('home')
      } else if (reset) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/` })
        if (error) throw error
        setNotice('If that address has an account, you will receive a password reset email.')
      } else if (register) {
        if (!inviteCode) throw new Error('Enter a valid invitation before creating an account.')
        const invitation = await teamRpc<InviteCheck>(inviteKind === 'project' ? 'inspect_devug_project_invite' : 'inspect_devug_invite', { p_code: inviteCode })
        if (invitation.status !== 'valid') throw new Error('That invitation is no longer valid. Ask Mike-Rp for a new code.')
        rememberInvite(inviteKind, inviteCode)
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password,
          options: { data: { name: name.trim() }, emailRedirectTo: `${window.location.origin}/` } })
        if (error) throw error
        if (data.session) go('home')
        else setNotice('Check your email to confirm your account, then sign in. If you already registered, use Sign in below.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        go('home')
      }
    } catch (cause) {
      setError(cause && typeof cause === 'object' && 'message' in cause ? String(cause.message) : 'Could not connect. Please try again.')
    } finally { setBusy(false) }
  }
  return (
    <AuthFrame stepKey={mode} story={<Story fig={register ? 'Fig. 03 · Create account' : 'Fig. 02 · Sign in'} card={<CommitCard />} />}>
      {register && onBackToCode && <Item><button type="button" onClick={onBackToCode} className={cx('-ml-1 mb-5 inline-flex h-9 items-center gap-1.5 text-label2 hover:text-label', MONO_LABEL)}><ArrowLeft className="h-3.5 w-3.5" /> Code</button></Item>}
      {reset && <Item><button type="button" onClick={() => changeReset(false)} className={cx('-ml-1 mb-5 inline-flex h-9 items-center gap-1.5 text-label2 hover:text-label', MONO_LABEL)}><ArrowLeft className="h-3.5 w-3.5" /> Sign in</button></Item>}
      <Heading tag={recovery ? 'Password recovery' : reset ? 'Reset password' : register ? 'Create account' : 'Sign in'}
        title={recovery ? 'Choose a new password.' : reset ? 'Reset your password.' : register ? 'Create your account.' : 'Welcome back.'}
        sub={recovery ? 'Use at least 8 characters.' : reset ? "We'll email you a link to reset your password." : register ? inviteKind === 'project' ? 'Project invitation accepted · continue to join as a Member.' : 'Invite accepted · join Devug Team as a Member.' : 'Your team is mid-sprint.'} />
      {!reset && !recovery && <>
        <Item><GithubCTA github block label={register ? 'Continue with GitHub' : 'Sign in with GitHub'} disabled={busy} onClick={() => { void signInWithGithub() }} /></Item>
        <Item><Divider label="Or with email" /></Item>
      </>}
      <form noValidate onSubmit={submit} className="space-y-5">
        {signingUp && <Item><AuthField id={`${uid}-name`} label="Name" error={errors.name}>
          <TextInput id={`${uid}-name`} error={errors.name} autoComplete="name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="Your full name" />
        </AuthField></Item>}
        {!recovery && <Item><AuthField id={`${uid}-email`} label="Email" error={errors.email}>
          <TextInput id={`${uid}-email`} error={errors.email} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@team.dev" />
        </AuthField></Item>}
        {!reset && <Item><AuthField id={`${uid}-password`} label="Password" error={errors.password}
          aside={!register && !recovery && <button type="button" disabled={busy} onClick={() => changeReset(true)} className="text-[13px] text-label2 hover:text-label">Forgot password?</button>}>
          <PasswordInput id={`${uid}-password`} error={errors.password} value={password} onChange={setPassword} placeholder={register || recovery ? 'At least 8 characters' : 'Enter your password'} autoComplete={register || recovery ? 'new-password' : 'current-password'} />
        </AuthField></Item>}
        {visibleError && <Item><p role="alert" className="rounded-[8px] border border-danger/25 bg-danger/5 p-3 text-[13px] leading-relaxed text-danger">{visibleError}</p></Item>}
        {notice && <Item><p role="status" className="rounded-[8px] border border-white/10 p-3 text-[13px] leading-relaxed text-label2">{notice}</p></Item>}
        <Item><OutlineButton type="submit" disabled={busy || (!recovery && !email) || (!reset && !password) || (signingUp && !name.trim())}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : recovery ? 'Save new password' : reset ? 'Send reset email' : register ? 'Create account' : 'Sign in'}
        </OutlineButton></Item>
      </form>
      {!reset && !recovery && !register && <>
        <Item className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6">
          <span className="text-[13px] text-label2">Have an invite code?</span>
          <InviteCTA invite onClick={() => go('join')} />
        </Item>
        <Item><p className="mt-6 text-[12px] leading-relaxed text-label3">By signing in you agree to the <button className="underline underline-offset-2 hover:text-label2">Terms</button> and <button className="underline underline-offset-2 hover:text-label2">Privacy Policy</button>.</p></Item>
      </>}
      {register && !recovery && <Item className="mt-8 border-t border-white/[0.08] pt-6"><button className="text-[13px] text-label2 hover:text-label" onClick={() => go('login')}>Already have an account? Sign in</button></Item>}
    </AuthFrame>
  )
}
