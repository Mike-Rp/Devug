import { Glyph } from '../ui'

/** Shared by session restoration and the final dashboard handoff. */
export default function WorkspaceLoading() {
  return (
    <main aria-busy="true" className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-bg px-6 text-label">
      <div aria-hidden="true" className="pointer-events-none absolute h-[420px] w-[420px] max-w-full rounded-full bg-[radial-gradient(ellipse,rgba(10,132,255,0.07),transparent_65%)]" />
      <div className="relative flex flex-col items-center text-center" role="status" aria-live="polite">
        <div aria-hidden="true" className="relative mb-7 flex h-[72px] w-[72px] items-center justify-center rounded-[20px] border border-white/10 bg-linear-to-b from-[#1a1a1d] to-[#0c0c0e] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_40px_-16px_rgba(10,132,255,0.3)]">
          <Glyph className="h-9 w-auto text-accent drop-shadow-[0_0_10px_rgba(10,132,255,0.55)]" stroke={2.8} />
          <span className="absolute top-[32px] left-[49px] h-[19px] w-0.5 rounded-full bg-white/80 motion-safe:animate-soft-blink" />
        </div>
        <p className="mb-3 font-mono text-[10px] tracking-[0.22em] text-label3">DEVUG</p>
        <h1 className="font-display text-[20px] font-semibold tracking-[-0.4px] sm:text-[22px]">Opening your workspace</h1>
        <p className="mt-2 text-[13px] text-label2">Getting everything ready for you.</p>
        <div aria-hidden="true" className="mt-7 flex gap-1.5">
          {[0, 1, 2].map(index => <span key={index} className="h-1 w-6 rounded-full bg-accent/60 motion-safe:animate-soft-blink" style={{ animationDelay: `${index * 180}ms` }} />)}
        </div>
      </div>
    </main>
  )
}
