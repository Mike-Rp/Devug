import { useEffect, useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { useDatabase } from '../database'
import { teamRpc, type InviteCheck } from '../lib/team'
import { forgetInvite, pendingInvite, rememberInvite, type InviteKind } from '../lib/invite-context'
import { useStore } from '../store'
import { AuthFrame, CodeStep, Heading, InviteCard, Item, OutlineButton, Story } from './Auth'
import DatabaseAuth from './DatabaseAuth'

export default function InviteJoin() {
  const database = useDatabase()
  const { go } = useStore()
  const [verifiedCode, setVerifiedCode] = useState('')
  const [notice, setNotice] = useState(database.accessNotice)
  const [busy, setBusy] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [ticket] = useState(() => {
    const project = pendingInvite('project')
    return project ? { code: project, kind: 'project' as InviteKind } : { code: pendingInvite('workspace'), kind: 'workspace' as InviteKind }
  })
  const [checkingLink, setCheckingLink] = useState(Boolean(ticket.code))
  const [kind, setKind] = useState<InviteKind>(ticket.kind)
  const continueWithCode = async (code: string, inviteKind: InviteKind = 'workspace') => {
    if (busy) return
    rememberInvite(inviteKind, code)
    if (!database.session) { setKind(inviteKind); setVerifiedCode(code); return }
    setBusy(true); setNotice('')
    try {
      const result = await teamRpc<InviteCheck>('redeem_devug_invite', { p_code: code, p_kind: inviteKind })
      if (result.status !== 'joined' && result.status !== 'already_member') throw new Error(result.status === 'locked' ? 'Too many attempts. Wait 15 minutes, then try again.' : 'That code has expired, was revoked, or has already been used. Ask Mike-Rp for a new one.')
      forgetInvite(inviteKind)
      if (result.project) { sessionStorage.setItem('devug.current-project', result.project.id); window.location.hash = `/open/${encodeURIComponent(result.project.id)}` }
      else go('home')
      database.reload()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not join this workspace.') }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (!ticket.code) return
    let active = true
    void teamRpc<InviteCheck>(ticket.kind === 'project' ? 'inspect_devug_project_invite' : 'inspect_devug_invite', { p_code: ticket.code }).then(result => {
      if (!active) return
      if (result.status === 'valid') { void continueWithCode(ticket.code, ticket.kind); return }
      forgetInvite(ticket.kind)
      setNotice(result.status === 'locked' ? 'Too many attempts. Please wait before opening this invitation again.' : 'This invitation has expired, was revoked, or has already been used. Ask Mike-Rp for a new link.')
    }).catch(error => { if (active) setNotice(error instanceof Error ? error.message : 'Could not check this invitation.') })
      .finally(() => { if (active) setCheckingLink(false) })
    return () => { active = false }
  }, [])
  if (verifiedCode && !database.session) return <DatabaseAuth register inviteCode={verifiedCode} inviteKind={kind} onBackToCode={() => { forgetInvite(kind); setVerifiedCode(''); setResetKey(value => value + 1) }} />
  return (
    <AuthFrame stepKey={`invite-${resetKey}`} story={<Story fig="Fig. 03 · Join" card={<InviteCard />} />}>
      {checkingLink ? <><Heading tag="Join your team" title="Opening your invitation." sub="Checking the link from your project owner." /><Item><Loader2 aria-label="Checking invitation" className="h-5 w-5 animate-spin text-accent" /></Item></> : <div className={busy ? 'pointer-events-none opacity-60' : undefined}>
        <CodeStep key={resetKey} showSignIn={!database.session}
          verifyCode={code => teamRpc<InviteCheck>('inspect_devug_join_invite', { p_code: code })}
          onVerified={(code, result) => {
            const verifiedKind = result.kind ?? 'workspace'
            setKind(verifiedKind)
            // The Sign in link can be used without pressing Continue first.
            rememberInvite(verifiedKind, code)
          }} onValid={code => { void continueWithCode(code, kind) }} />
      </div>}
      {busy && <Item><p role="status" className="mt-4 text-sm text-label2">Joining Devug Team…</p></Item>}
      {notice && <Item><p role="alert" className="mt-4 text-sm text-danger">{notice}</p></Item>}
      {database.session && <Item className="mt-8 space-y-4 border-t border-white/[0.08] pt-6"><p className="text-[13px] text-label2">Signed in as {database.session.user.email || 'your GitHub account'}. You need a valid invitation to join.</p><OutlineButton disabled={busy || checkingLink} onClick={() => {
        setBusy(true)
        void database.signOut().catch(error => setNotice(error instanceof Error ? error.message : 'Could not sign out.')).finally(() => setBusy(false))
      }}><LogOut className="h-3.5 w-3.5" /> Sign out</OutlineButton></Item>}
    </AuthFrame>
  )
}
