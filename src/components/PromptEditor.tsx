import { useRef, useState } from 'react'
import { Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { ME, type Prompt } from '../data'
import { submitPrompt, promptEntries } from '../lib/vault-prompts'
import { useStore } from '../store'
import { AnchoredMenu, Button, Checkbox, Field, Input, MenuItem, Modal, Textarea, Toggle, useAnchor, useOutside } from '../ui'

export function PromptActions({ prompt, onChoose }: { prompt: Prompt; onChoose?: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const position = useAnchor(open, trigger, 100, 184, 'end')
  useOutside(open, [trigger, menu], () => setOpen(false))
  if (prompt.author !== ME) return null
  function choose(action: 'edit' | 'delete') {
    setOpen(false)
    onChoose?.()
    s.setNewPromptOpen({ prompt, action })
  }
  return (
    <div className="shrink-0" onClick={event => event.stopPropagation()} onKeyDown={event => {
      if (open && event.key === 'Escape') { event.stopPropagation(); setOpen(false); trigger.current?.focus() }
    }}>
      <button ref={trigger} type="button" aria-label={'Actions for ' + prompt.title} aria-expanded={open}
        className="-my-1 grid size-8 place-items-center rounded-lg text-label2 hover:bg-white/10 hover:text-label"
        onClick={() => setOpen(!open)}><Ellipsis size={18} /></button>
      <AnchoredMenu open={open} pos={position} menuRef={menu} role="menu" className="!z-[130]">
        <MenuItem onClick={() => choose('edit')}><Pencil size={15} /> Edit prompt</MenuItem>
        <MenuItem danger onClick={() => choose('delete')}><Trash2 size={15} /> Delete prompt</MenuItem>
      </AnchoredMenu>
    </div>
  )
}

function snapshot(entries: Prompt[]) {
  return JSON.stringify(entries.map(p => [p.id, p.title, p.description, p.tags, p.skill, p.visibility, p.project, p.versions])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))))
}

export function PromptEditor({ request }: { request: true | { prompt: Prompt; action: 'edit' | 'delete' } }) {
  const s = useStore()
  const original = request === true ? undefined : request.prompt
  const deleting = request !== true && request.action === 'delete'
  const entries = original ? promptEntries(s.prompts, original) : []
  const [initial] = useState(() => snapshot(entries))
  const [title, setTitle] = useState(original?.title ?? '')
  const [description, setDescription] = useState(original?.description ?? '')
  const [body, setBody] = useState(original?.versions[0]?.body ?? '')
  const [tags, setTags] = useState(original?.tags.join(', ') ?? '')
  const [skill, setSkill] = useState(original?.skill ?? false)
  const [projects, setProjects] = useState<string[]>(() => original
    ? entries.flatMap(p => p.visibility === 'Project' && p.project ? [p.project] : [])
    : s.project ? [s.project] : [])
  const conflict = original && (original.author !== ME || !entries.some(p => p.id === original.id) || initial !== snapshot(entries))
  const unavailable = projects.some(id => !s.canAccess(id))
  const disabled = conflict || (!deleting && (!title.trim() || !body.trim() || unavailable))
  const close = () => s.setNewPromptOpen(false)
  function submit() {
    if (disabled) return
    const draft = deleting ? null : {
      title: title.trim(), description: description.trim(), body, skill, projects,
      tags: Array.from(new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))),
    }
    submitPrompt(s, s.document.prompts, ME, original, draft)
  }

  return (
    <Modal open onClose={close} width={deleting ? 440 : 560}
      title={deleting ? 'Delete prompt?' : original ? 'Edit prompt' : 'New prompt'}
      footer={<>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant={deleting ? 'danger' : 'primary'} disabled={disabled} onClick={submit}>
          {deleting ? 'Delete prompt' : original ? 'Save changes' : 'Save prompt'}
        </Button>
      </>}>
      {conflict ? <p role="alert">This prompt changed or was deleted. Close this window and reopen the prompt.</p>
        : deleting ? <p className="text-sm leading-relaxed text-label2">
          Permanently delete <strong className="wrap-anywhere text-label">{title}</strong> and all its versions
          {projects.length ? ' from ' + projects.map(id => s.myProjects.find(p => p.id === id)?.name ?? 'an unavailable project').join(', ') : ' from your private vault'}? This cannot be undone.
        </p> : <div className="space-y-4">
          <Field label="Title"><Input aria-label="Prompt title" autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Error explainer" /></Field>
          <Field label="Description (optional)"><Input aria-label="Prompt description" value={description} onChange={e => setDescription(e.target.value)} /></Field>
          <Field label="Prompt" hint="Wrap variables in double braces, like {{error}}.">
            <Textarea aria-label="Prompt text" value={body} onChange={e => setBody(e.target.value)} className="min-h-[140px] font-mono !text-[13px] leading-relaxed" />
          </Field>
          <Field label="Tags" hint="Comma separated"><Input aria-label="Tags" value={tags} onChange={e => setTags(e.target.value)} /></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-label2">Who can see it?</legend>
            <div className="grid max-h-52 gap-1 overflow-y-auto rounded-xl bg-elev/60 p-2">
              <Checkbox checked={!projects.length} label="Private · Only me" onChange={() => setProjects([])} />
              {s.myProjects.map(p => <Checkbox key={p.id} label={p.name} checked={projects.includes(p.id)}
                onChange={checked => setProjects(ids => checked ? [...ids, p.id] : ids.filter(id => id !== p.id))} />)}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-label2">
              {projects.length ? 'Edits apply to all selected projects. Uncheck a project to remove its copy and history.' : 'Only you can see this prompt. Select projects to share it.'}
            </p>
            {unavailable && <p role="alert">A project is unavailable. Choose Private, then reselect the projects to share with.</p>}
          </fieldset>
          <label className="flex min-h-12 items-center justify-between rounded-xl bg-elev/60 px-4 text-[15px]">
            Mark as Skill<Toggle on={skill} onChange={setSkill} label="Mark as skill" />
          </label>
        </div>}
    </Modal>
  )
}
