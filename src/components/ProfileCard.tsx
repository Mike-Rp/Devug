import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { ME } from '../data'
import { useStore } from '../store'
import { Avatar, Button, Mono, cx } from '../ui'
import { useAvatarUrl } from '../lib/avatars'

export default function ProfileCard() {
  const s = useStore(), card = s.profileCard
  const [position, setPosition] = useState({ top: 16, left: 16 }), [lightbox, setLightbox] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const member = s.members.find(item => item.id === card?.id)
  const photo = useAvatarUrl(member?.id, member?.avatarVersion)
  useLayoutEffect(() => {
    if (!card) return
    setLightbox(false)
    const place = () => { const anchor = card.anchor.getBoundingClientRect(); const height = ref.current?.offsetHeight ?? 400; const below = window.innerHeight - anchor.bottom; setPosition({ left: Math.max(12, Math.min(anchor.left, window.innerWidth - 292)), top: Math.max(12, Math.min(below > height + 12 ? anchor.bottom + 8 : anchor.top - height - 8, window.innerHeight - height - 12)) }) }
    place(); window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [card, member?.avatarVersion])
  useEffect(() => {
    if (!card) return
    const click = (event: PointerEvent) => { if (!lightbox && !ref.current?.contains(event.target as Node) && !card.anchor.contains(event.target as Node)) s.setProfileCard(null) }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (lightbox) setLightbox(false); else { s.setProfileCard(null); card.anchor.focus() } } }
    document.addEventListener('pointerdown', click, true); document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', click, true); document.removeEventListener('keydown', key, true) }
  }, [card, lightbox, s.setProfileCard])
  if (!card || !member) return null
  const projects = s.myProjects.filter(project => project.members.includes(member.id) || member.role === 'Owner')
  const task = s.tasks.find(item => item.assignee === member.id && item.status === 'In Progress')
  const seen = member.lastSeen ? Math.max(0, Math.floor((Date.now() - new Date(member.lastSeen).getTime()) / 60000)) : null
  const status = member.online ? 'Online' : seen === null ? 'Offline' : seen < 1 ? 'Last seen just now' : seen < 60 ? `Last seen ${seen}m ago` : seen < 1440 ? `Last seen ${Math.floor(seen / 60)}h ago` : `Last seen ${Math.floor(seen / 1440)}d ago`
  return createPortal(<>
    <div ref={ref} data-profile-popover role="dialog" aria-label={`${member.name}'s profile`} className="thin-scroll fixed z-[130] w-[280px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[14px] border border-white/10 bg-[#1C1C1E]/[.98] p-5 shadow-2xl backdrop-blur-[30px]" style={{ ...position, maxHeight: 'calc(100dvh - 24px)' }}>
      <button aria-label="Close profile" onClick={() => s.setProfileCard(null)} className="absolute top-3 right-3 rounded-full p-1 text-label2 hover:bg-white/8"><X className="h-4 w-4" /></button>
      <button aria-label={photo ? 'View profile photo' : 'Profile photo unavailable'} aria-haspopup="dialog" aria-expanded={lightbox} disabled={!photo} onClick={() => setLightbox(true)} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent"><Avatar id={member.id} size={64} interactive={false} /></button>
      <h2 className="mt-3 break-words text-[17px] font-semibold">{member.name}</h2><Mono className="text-xs text-label2">@{member.handle}</Mono>
      <div className="mt-3"><span className="rounded-full bg-white/8 px-2 py-1 text-[11px] text-label2">{member.specialty ?? 'Still exploring'}</span></div>
      <p className="mt-4 flex items-center gap-2 text-xs text-label2"><span className={cx('h-1.5 w-1.5 rounded-full', member.online ? 'bg-done' : 'bg-label3')} />{status}</p>
      <div className="my-4 border-t border-white/8" />
      {task ? <button className="text-left text-xs leading-relaxed text-label2 hover:text-white" onClick={() => { s.setProfileCard(null); s.openTask(task.id) }}>Working on: <span className="text-label">{task.id} {task.title}</span></button> : <p className="text-xs text-label3">No active task</p>}
      <p className="mt-4 text-[10px] tracking-wide text-label3 uppercase">Shared projects</p><div className="mt-2 flex flex-wrap gap-1.5">{projects.map(project => <span key={project.id} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-white/5 px-2 py-1 text-[11px] text-label2"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: project.color }} /><span className="truncate">{project.name}</span></span>)}{!projects.length && <p className="text-xs text-label3">No shared projects</p>}</div>
      <div className="mt-5 flex gap-2"><Button size="sm" onClick={() => { if (task) s.setProject(task.project); else if (projects[0]) s.setProject(projects[0].id); s.setBoardPerson(member.id); s.go('board'); s.setSettingsSection(null); s.setProfileCard(null) }}>View tasks</Button>{member.id === ME && <Button size="sm" variant="ghost" onClick={() => { s.setProfileCard(null); s.openSettings('Profile') }}>Edit profile</Button>}</div>
    </div>
    {lightbox && photo && <div role="dialog" aria-modal="true" aria-label="Profile photo" className="fixed inset-0 z-[140] flex items-center justify-center bg-black/90 p-8 backdrop-blur-xl" onClick={() => setLightbox(false)}><button aria-label="Close photo" className="absolute top-5 right-5 rounded-full bg-white/10 p-2"><X className="h-5 w-5" /></button><img src={photo} alt={`${member.name}'s profile photo`} className="max-h-[85vh] max-w-[90vw] object-contain" onClick={event => event.stopPropagation()} /></div>}
  </>, document.body)
}
