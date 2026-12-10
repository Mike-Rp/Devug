import { useEffect, useState, type CSSProperties } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { Glyph } from '../ui'

const STATUS = ['LOADING WORKSPACE', 'SYNCING COMMITS', 'FETCHING TASKS', 'ALMOST READY']
const TRACE = ['M140 84V54H104V0', 'M162 84V64H196V0', 'M196 128H226V96H280', 'M196 156H240V190H280', 'M140 196V230H178V280', 'M118 196V244H84V280', 'M84 150H50V184H0', 'M84 122H36V90H0']

export default function WorkspaceLoading({ completing = false }: { completing?: boolean }) {
  const reduced = useReducedMotion()
  const rotation = useMotionValue(0)
  const sheen = useTransform(rotation, value => `${50 - Math.sin(value * Math.PI / 180) * 90}% 0%`)
  const glow = useTransform(rotation, value => 0.45 + 0.55 * Math.pow(Math.max(0, Math.cos(value * Math.PI / 180)), 6))
  const [status, setStatus] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setStatus(value => (value + 1) % STATUS.length), 1200)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (reduced) { rotation.set(0); return }
    const control = completing
      ? animate(rotation, Math.ceil(rotation.get() / 360) * 360, { duration: 0.18, ease: 'easeOut' })
      : animate(rotation, [rotation.get(), rotation.get() + 360], { duration: 2.4, repeat: Infinity, ease: [0.45, 0, 0.55, 1] })
    return () => control.stop()
  }, [completing, reduced, rotation])
  return (
    <div className={`workspace-loading ${completing ? 'workspace-loading-complete' : ''}`} role="status" aria-live="polite" aria-label={STATUS[status]}>
      <div className="workspace-loading-grid" aria-hidden="true" />
      <div className="workspace-loading-grain" aria-hidden="true" />
      <div className="workspace-loading-content">
        <div className="workspace-loading-scene" aria-hidden="true">
          <div className="workspace-loading-floor" />
          <motion.div className="workspace-loading-float" animate={reduced || completing ? { y: 0 } : { y: [-4, 4, -4] }} transition={{ duration: completing ? 0.18 : 2.4, repeat: completing || reduced ? 0 : Infinity, ease: 'easeInOut' }}>
            <motion.div className="workspace-loading-chip" style={{ rotateY: rotation, rotateX: reduced ? -6 : -8 }}>
              {Array.from({ length: 16 }, (_, index) => <div key={index} className="workspace-loading-core" style={{ transform: `translateZ(${-14 + (index + 1) * 28 / 17}px)` }} />)}
              <div className="workspace-loading-side workspace-loading-side-top" />
              <div className="workspace-loading-side workspace-loading-side-bottom" />
              <div className="workspace-loading-side workspace-loading-side-left" />
              <div className="workspace-loading-side workspace-loading-side-right" />
              {[false, true].map(back => <div key={String(back)} className={`workspace-loading-face ${back ? 'workspace-loading-back' : ''}`}>
                <motion.div className="workspace-loading-sheen" style={{ backgroundPosition: sheen }} />
                <svg viewBox="0 0 280 280" className="workspace-loading-traces" fill="none"><g stroke="rgba(255,255,255,0.12)" strokeWidth="1.2">{TRACE.map(path => <path key={path} d={path} />)}</g></svg>
                <div className="workspace-loading-engraving">
                  <motion.div className="workspace-loading-logo-light" style={{ opacity: reduced ? 0.6 : completing ? 1 : glow }} />
                  <Glyph className="workspace-loading-mark" stroke={2.5} />
                </div>
              </div>)}
            </motion.div>
          </motion.div>
        </div>
        <div className="workspace-loading-status" aria-hidden="true">
          <span key={status} className="workspace-loading-type" style={{ '--letters': STATUS[status].length } as CSSProperties}>{STATUS[status]}</span><span className="workspace-loading-cursor" />
        </div>
        <div className="workspace-loading-progress" aria-hidden="true"><span /></div>
      </div>
    </div>
  )
}
