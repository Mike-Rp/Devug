import { useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2, LockKeyhole } from 'lucide-react'
import { useDatabase } from '../database'
import { supabase } from '../lib/supabase'
import { useStore } from '../store'

export default function DatabaseAuth({ register = false }: { register?: boolean }) {
  const { go } = useStore()
  const { recovery, finishRecovery } = useDatabase()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reset, setReset] = useState(false)
  const field = 'mt-2 h-12 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-label outline-none focus:border-accent'
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true); setError(''); setNotice('')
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
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-12 text-label">
      <div className="w-full max-w-md">
        {!recovery && <button onClick={() => go('landing')} className="mb-8 flex items-center gap-2 text-sm text-label2"><ArrowLeft size={16} /> Devug</button>}
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-accent"><LockKeyhole size={23} /></div>
        <p className="font-mono text-xs uppercase tracking-widest text-label2">Your workspace</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{recovery ? 'Choose a new password.' : reset ? 'Reset your password.' : register ? 'Create your workspace.' : 'Welcome back.'}</h1>
        <p className="mt-3 text-sm leading-relaxed text-label2">{register ? 'Start with a private workspace. Your projects, tasks, and prompts are saved to your account.' : 'Sign in to access your saved projects and tasks.'}</p>
        <form onSubmit={submit} className="mt-8 space-y-5">
          {register && !reset && !recovery && <label className="block text-sm text-label2">Name<input className={field} autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></label>}
          {!recovery && <label className="block text-sm text-label2">Email<input className={field} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>}
          {!reset && <label className="block text-sm text-label2">Password<input className={field} type="password" minLength={register || recovery ? 8 : 1} autoComplete={register || recovery ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>}
          {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-done/30 bg-done/10 p-3 text-sm text-label">{notice}</p>}
          <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center rounded-lg bg-accent font-medium text-white disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={18} /> : recovery ? 'Save new password' : reset ? 'Send reset email' : register ? 'Create account' : 'Sign in'}</button>
        </form>
        {!recovery && <div className="mt-6 flex flex-wrap justify-between gap-4 text-sm">
          <button className="text-accent" onClick={() => { setReset(false); go(register ? 'login' : 'join') }}>{register ? 'Already have an account? Sign in' : 'Create an account'}</button>
          {!register && <button className="text-label2" onClick={() => { setReset((value) => !value); setError(''); setNotice('') }}>{reset ? 'Back to sign in' : 'Forgot password?'}</button>}
        </div>}
      </div>
    </main>
  )
}
