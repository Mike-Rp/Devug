import type { Member } from '../data'
import { useDatabase } from '../database'
import MemberProfileForm from '../components/MemberProfileForm'
import { AuthFrame, CommitCard, Heading, Item, Story } from './Auth'
import { Button } from '../ui'
import { useState } from 'react'

export default function ProfileSetup({ member }: { member: Member }) {
  const database = useDatabase()
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  return <AuthFrame stepKey="profile-setup" story={<Story fig="Fig. 04 · Your profile" card={<CommitCard />} />}>
    <Heading tag="Make yourself at home" title="What should we call you?" sub="Choose your Devug username and tell your team what you work on." />
    <Item><MemberProfileForm member={member} onboarding /></Item>
    {error && <Item><p role="alert" className="mt-4 text-[13px] text-danger">{error}</p></Item>}
    <Item><Button className="mt-6 w-full" disabled={signingOut} onClick={() => {
      setSigningOut(true)
      void database.signOut().catch(cause => setError(cause instanceof Error ? cause.message : 'Could not sign out.')).finally(() => setSigningOut(false))
    }}>{signingOut ? 'Signing out…' : 'Sign out'}</Button></Item>
  </AuthFrame>
}
