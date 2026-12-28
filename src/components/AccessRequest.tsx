import { useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Copy } from 'lucide-react'
import { Button, Input, Modal, Textarea } from '../ui'
import { copyToClipboard } from '../lib/clipboard'

const recipient = 'contact@mail.respiciomikhail.site'
const subject = 'Devug invitation request'
const fieldStyle = 'mt-1.5 border border-white/15 !bg-white/[0.02] font-normal placeholder:!text-label2'

export function SignInNotice() {
  return (
    <>
      <span className="block text-balance">Only people invited by <strong className="font-medium text-label">Mikhail Respicio</strong> can sign in to Devug.</span>
      <AccessRequest />
    </>
  )
}

export function AccessRequest() {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [copyStatus, setCopyStatus] = useState<'ready' | 'copied' | 'manual'>('ready')
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new window.FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    const body = [
      'Hi Mikhail,',
      '',
      'I’d like to request an invitation code for Devug.',
      '',
      field('purpose'),
      '',
      'Name: ' + field('firstName') + ' ' + field('lastName'),
      'Reply email: ' + field('email'),
    ].join('\r\n')
    setDraft(body)
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (submitter?.getAttribute('value') === 'copy') {
      void copyToClipboard(body).then(copied => setCopyStatus(copied ? 'copied' : 'manual'))
      return
    }
    setCopyStatus('ready')
    const email = document.createElement('a')
    email.href = 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
    email.click()
  }

  return (
    <>
      <span className="mt-2 block text-[14px]">
        Need an invitation?{' '}
        <button ref={trigger} type="button" onClick={() => { setDraft(''); setOpen(true) }}
          className="inline-flex items-center gap-1 font-medium text-label underline decoration-white/30 underline-offset-4 hover:decoration-white">
          Request access <ArrowUpRight size={14} aria-hidden />
        </button>
      </span>
      <Modal title="Request access" width={444} open={open} onClose={close}>
        <form onSubmit={prepare} onChange={() => setDraft('')} className="space-y-4 text-[13px] font-medium">
          <p className="text-sm leading-relaxed font-normal text-label2">
            Mikhail reviews each request. If approved, you’ll receive a 6-digit invitation code by email.
          </p>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <label className="min-w-0">First name
              <Input className={fieldStyle} name="firstName" placeholder="First name" autoComplete="given-name"
                autoFocus required pattern=".*\S.*" maxLength={60} />
            </label>
            <label className="min-w-0">Last name
              <Input className={fieldStyle} name="lastName" placeholder="Last name" autoComplete="family-name"
                required pattern=".*\S.*" maxLength={60} />
            </label>
          </div>
          <label className="block">Email
            <Input className={fieldStyle} name="email" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} />
          </label>
          <label className="block">How would you use Devug?
            <Textarea className={fieldStyle} name="purpose" rows={4} maxLength={500} required
              onChange={event => event.currentTarget.setCustomValidity(event.currentTarget.value.trim() ? '' : 'Tell us how you would use Devug.')}
              placeholder="Tell me about your project, who you work with, and what you’d like to organize." />
          </label>
          <div className="space-y-3 border-t border-white/10 pt-4">
            <p className="text-[13px] leading-relaxed font-normal text-label2">
              Review and send the draft in your email app, or copy it and email{' '}
              <span className="select-all break-all text-label">{recipient}</span>.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="submit" className="order-last border border-white/10">Open email app <ArrowUpRight size={16} aria-hidden /></Button>
              <Button type="submit" value="copy" variant="ghost" className="!px-2">
                <Copy size={14} aria-hidden />{draft && copyStatus === 'copied' ? 'Copied' : 'Copy message'}
              </Button>
            </div>
            {draft && <p role="status" className="text-[13px] font-normal text-label2">
              {copyStatus === 'copied' ? 'Message copied. Paste it into your email and send it to Mikhail.'
                : copyStatus === 'manual' ? 'Select and copy the message below, then email it to Mikhail.'
                : 'If your email app didn’t open, copy the message and send it to the address above.'}
            </p>}
            {draft && copyStatus === 'manual' && <Textarea readOnly aria-label="Invitation request message" value={draft}
              autoFocus onFocus={event => event.currentTarget.select()} rows={5} />}
          </div>
        </form>
      </Modal>
    </>
  )
}
