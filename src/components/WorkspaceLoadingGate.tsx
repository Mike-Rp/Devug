import { useEffect, useRef, useState, type ReactNode } from 'react'
import WorkspaceLoading from './WorkspaceLoading'

type Phase = 'hidden' | 'loading' | 'settling' | 'fading'

/** Keep one overlay mounted across loading -> ready so the exit can finish. */
export default function WorkspaceLoadingGate({ loading, children }: { loading: boolean; children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('hidden')
  const visible = useRef(false)
  useEffect(() => {
    let show: ReturnType<typeof setTimeout>, fade: ReturnType<typeof setTimeout>, hide: ReturnType<typeof setTimeout>
    if (loading) {
      if (visible.current) setPhase('loading')
      else show = setTimeout(() => { visible.current = true; setPhase('loading') }, 400)
    } else if (visible.current) {
      setPhase('settling')
      fade = setTimeout(() => setPhase('fading'), 300)
      hide = setTimeout(() => { visible.current = false; setPhase('hidden') }, 600)
    }
    return () => { clearTimeout(show); clearTimeout(fade); clearTimeout(hide) }
  }, [loading])
  const overlay = phase !== 'hidden'
  return <>
    <div className="workspace-loading-app" inert={loading || overlay} aria-hidden={loading || overlay ? true : undefined} style={{ opacity: !loading && (phase === 'hidden' || phase === 'fading') ? 1 : 0 }}>
      {!loading && children}
    </div>
    {overlay && <div className="workspace-loading-overlay" style={{ opacity: phase === 'fading' ? 0 : 1 }}><WorkspaceLoading completing={phase === 'settling' || phase === 'fading'} /></div>}
  </>
}
