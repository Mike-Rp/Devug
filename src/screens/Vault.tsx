import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BookMarked, Copy, Plus, Search } from 'lucide-react'
import { ME, memberById } from '../data'
import { PromptActions } from '../components/PromptEditor'
import { projectVault } from '../lib/vault-prompts'
import { useStore } from '../store'
import { PageHeader } from '../shell'
import { SkillBadge, UpvoteButton, VisibilityBadge } from '../overlays'
import { Avatar, Button, EmptyState, SMOOTH, Segmented } from '../ui'

type F = 'All' | 'Mine' | 'Shared' | 'Skills'

export default function Vault() {
  const s = useStore()
  const [f, setF] = useState<F>('All')
  const [q, setQ] = useState('')
  const { prompts: projectPrompts, counts } = useMemo(() => projectVault(s.prompts, s.project, ME), [s.prompts, s.project, ME])
  const list = useMemo(() => projectPrompts.filter((p) =>
    (f === 'All' || (f === 'Mine' && p.author === ME) || (f === 'Shared' && p.visibility === 'Project') || (f === 'Skills' && p.skill)) &&
    (!q.trim() || `${p.title} ${p.tags.join(' ')} ${p.description}`.toLowerCase().includes(q.trim().toLowerCase())),
  ), [projectPrompts, f, q])

  const upvote = (id: string) => {
    if (!s.throttle()) return
    void s.votePrompt(id)
  }

  return (
    <>
      <PageHeader title="Prompt Vault" sub="Prompts your team actually reuses. Fill in the variables, copy, ship."
        actions={<Button variant="primary" onClick={() => s.setNewPromptOpen(true)}><Plus className="h-4 w-4" /> New prompt</Button>} />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented id="vault-f" options={['All', 'Mine', 'Shared', 'Skills'] as const} value={f} onChange={setF} counts={counts} className="w-full sm:w-auto" />
        <div className="relative sm:ml-auto">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-label3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prompts or #tags"
            className="focus-ring h-11 w-full rounded-full bg-elev pr-3 pl-9 outline-none transition-shadow placeholder:text-label3 sm:w-64 md:h-9 md:text-[13px]" />
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <EmptyState icon={<BookMarked className="h-6 w-6" />} title={q ? 'No prompts found' : 'No prompts here yet'}
            line={q ? `Nothing matches “${q}”. Maybe it's time to write it.` : 'Save the prompt you keep retyping. Future you (and your team) will thank you.'}
            action={<Button variant="primary" onClick={() => s.setNewPromptOpen(true)}><Plus className="h-4 w-4" /> New prompt</Button>} />
        </div>
      ) : (
        <motion.div layout className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {list.map((p) => {
              const body = p.versions[0]?.body ?? ''
              return (
                <motion.article layout key={p.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={SMOOTH}
                  onClick={() => s.openPrompt(p.id, list.map((x) => x.id))}
                  className="press group flex cursor-pointer flex-col rounded-[20px] bg-card p-5 hover:bg-[#232325]">
                  <div className="flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 wrap-anywhere text-[16px] leading-snug font-semibold">{p.title}</h3>
                    <VisibilityBadge p={p} />
                    <PromptActions prompt={p} />
                  </div>
                  {p.description && <p className="mt-1.5 line-clamp-2 text-[14px] text-label2">{p.description}</p>}
                  <pre className="mt-4 line-clamp-3 overflow-hidden rounded-[12px] bg-[#0c0c0e] p-3 font-mono text-[11.5px] leading-[1.6] whitespace-pre-wrap text-label2 ring-1 ring-white/[0.05]">
                    {body.split(/(\{\{[\w.-]+\}\})/g).map((part, i) => /^\{\{/.test(part) ? <span key={i} className="text-feat">{part}</span> : part)}
                  </pre>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.skill && <SkillBadge />}
                    {p.tags.map((t) => <span key={t} className="rounded-md bg-white/6 px-2 py-0.5 font-mono text-[12px] text-label2">#{t}</span>)}
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-5">
                    <Avatar id={p.author} size={24} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-label2">{memberById(p.author)?.first}{p.author === ME && ' (you)'}</span>
                    <UpvoteButton n={p.upvotes} on={!!p.upvoted} onClick={() => upvote(p.id)} />
                    <button aria-label={`Copy ${p.title}`} onClick={(e) => { e.stopPropagation(); s.copy(body) }}
                      className="press inline-flex h-11 items-center gap-1.5 rounded-full bg-accent/15 px-3.5 text-[13px] font-medium text-accent hover:bg-accent/25 md:h-9">
                      <Copy className="h-4 w-4" /> Copy
                    </button>
                  </div>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </>
  )
}
