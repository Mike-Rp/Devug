import { useState } from 'react'
import { useDatabase } from '../database'
import { PENDING_WORKSPACE_INVITE, teamRpc, type InviteCheck } from '../lib/team'
import { useStore } from '../store'
import { AuthFrame, CodeStep, InviteCard, Item, Story } from './Auth'
import DatabaseAuth from './DatabaseAuth'

export default function InviteJoin() {
  const database = useDatabase()
  const { go } = useStore()
  const [verifiedCode, setVerifiedCode] = useState('')
  const [notice, setNotice] = useState(database.accessNotice)
  const [busy, setBusy] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [prefill] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search).get('code') ?? '')
  const continueWithCode = async (code: string) => {
    if (busy) return
    sessionStorage.setItem(PENDING_WORKSPACE_INVITE, code)
    if (!database.session) { setVerifiedCode(code); return }
    setBusy(true); setNotice('')
    try {
      const result = await teamRpc<InviteCheck>('redeem_devug_invite', { p_code: code, p_kind: 'workspace' })
      if (result.status !== 'joined' && result.status !== 'already_member') throw new Error(result.status === 'locked' ? 'Too many attempts. Wait 15 minutes, then try again.' : 'That code has expired, was revoked, or has already been used. Ask Mike-Rp for a new one.')
      sessionStorage.removeItem(PENDING_WORKSPACE_INVITE)
      go('home'); database.reload()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not join this workspace.') }
    finally { setBusy(false) }
  }
  if (verifiedCode && !database.session) return <DatabaseAuth register inviteCode={verifiedCode} onBackToCode={() => { setVerifiedCode(''); setResetKey(value => value + 1) }} />
  return (
    <AuthFrame stepKey={`invite-${resetKey}`} story={<Story fig="Fig. 03 · Join" card={<InviteCard />} />}>
      <div className={busy ? 'pointer-events-none opacity-60' : undefined}>
        <CodeStep key={resetKey} initialCode={resetKey ? '' : prefill} verifyCode={code => teamRpc<InviteCheck>('inspect_devug_invite', { p_code: code })} onValid={code => { void continueWithCode(code) }} />
      </div>
      {busy && <Item><p role="status" className="mt-4 text-sm text-label2">Joining Devug Team…</p></Item>}
      {notice && <Item><p role="alert" className="mt-4 text-sm text-danger">{notice}</p></Item>}
      <Item><button disabled={busy} className="mt-4 text-[13px] text-label2 hover:text-label" onClick={() => { setNotice(''); setResetKey(value => value + 1) }}>Use another code</button></Item>
      {database.session && <Item><button className="mt-5 text-[13px] text-label2 hover:text-label" onClick={() => { void database.signOut() }}>Sign out</button></Item>}
    </AuthFrame>
  )
}
