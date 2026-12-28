import React, { useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import App, { Router } from '../../src/App'
import { PreviewDatabaseProvider } from '../../src/database'
import { StoreProvider, useStore } from '../../src/store'
import AppErrorBoundary from '../../src/components/AppErrorBoundary'

export let store
function Probe() {
  const state = useStore()
  useLayoutEffect(() => { store = state })
  return null
}

export const errors = []
const root = createRoot(document.getElementById('root'), {
  onCaughtError: error => errors.push(error),
  onUncaughtError: error => errors.push(error),
})

export function mount() {
  root.render(
    <MotionConfig reducedMotion="always">
      <PreviewDatabaseProvider>
        <StoreProvider>
          <Probe />
          <AppErrorBoundary><Router /></AppErrorBoundary>
        </StoreProvider>
      </PreviewDatabaseProvider>
    </MotionConfig>
  )
}

// Inject a deterministic render failure without corrupting the sample records.
function Fault() { throw new Error('Simulated page failure') }

export function simulateFailure() {
  root.render(<AppErrorBoundary resetKey="board"><Fault /></AppErrorBoundary>)
}

export function navigateAway() {
  root.render(<AppErrorBoundary resetKey="home"><h1>Recovered</h1></AppErrorBoundary>)
}

export function visitPublicPage(path) {
  window.history.replaceState(null, '', path)
  root.render(<App key={path} />)
}

export function unmount() { root.unmount() }
