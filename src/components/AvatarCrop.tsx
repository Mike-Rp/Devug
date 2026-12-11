import { useEffect, useRef, useState } from 'react'
import { cropAvatar, cropGeometry } from '../lib/avatars'
import { Button, Modal } from '../ui'

export default function AvatarCrop({ file, onClose, onApply }: { file: File; onClose: () => void; onApply: (blob: Blob) => void }) {
  const [url, setUrl] = useState(''), [zoom, setZoom] = useState(1)
  const [dimensions, setDimensions] = useState({ width: 240, height: 240 })
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const dragging = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  useEffect(() => { const value = URL.createObjectURL(file); setUrl(value); return () => URL.revokeObjectURL(value) }, [file])
  const geometry = cropGeometry(dimensions.width, dimensions.height, zoom, position.x, position.y)
  const apply = async () => {
    setBusy(true); setError('')
    try { onApply(await cropAvatar(file, zoom, geometry.x, geometry.y)) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not crop this photo.'); setBusy(false) }
  }
  return <Modal open title="Crop profile photo" onClose={busy ? () => {} : onClose} width={420}
    footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || !url} onClick={() => { void apply() }}>{busy ? 'Preparing…' : 'Apply'}</Button></>}>
    <p className="mb-5 text-sm text-label2">Drag to reposition your photo. Use the slider to zoom.</p>
    <div role="img" aria-label="Circular photo crop. Drag to reposition." className="relative mx-auto h-60 w-60 touch-none overflow-hidden rounded-full bg-black ring-2 ring-white/30" tabIndex={0}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); dragging.current = { x: event.clientX, y: event.clientY, left: geometry.x, top: geometry.y } }}
      onPointerMove={event => { const start = dragging.current; if (start) setPosition({ x: start.left + event.clientX - start.x, y: start.top + event.clientY - start.y }) }}
      onPointerUp={() => { dragging.current = null }} onPointerCancel={() => { dragging.current = null }}
      onKeyDown={event => { const moves: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }; const delta = moves[event.key]; if (delta) { event.preventDefault(); setPosition({ x: geometry.x + delta[0], y: geometry.y + delta[1] }) } }}>
      {url && <img src={url} alt="" draggable={false} onLoad={event => setDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => setError('This image could not be opened. Choose another photo.')} className="pointer-events-none absolute max-w-none select-none" style={{ width: dimensions.width * geometry.scale, height: dimensions.height * geometry.scale, left: 120 - dimensions.width * geometry.scale / 2 + geometry.x, top: 120 - dimensions.height * geometry.scale / 2 + geometry.y }} />}
    </div>
    <label className="mt-6 block text-xs text-label2">Zoom<input aria-label="Photo zoom" type="range" min="1" max="3" step="0.01" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="mt-3 block w-full accent-accent" /></label>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </Modal>
}
