import { Component, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  resetKey?: string
  onDismiss?: () => void
}

type Failure = 'render' | 'asset' | null

/** Keep the shell and its pending writes mounted when a screen or dialog fails. */
export default class AppErrorBoundary extends Component<Props, { failure: Failure; key?: string }> {
  state = { failure: null as Failure, key: this.props.resetKey }

  static getDerivedStateFromProps(props: Props, state: { key?: string }) {
    return props.resetKey === state.key ? null : { key: props.resetKey, failure: null }
  }

  static getDerivedStateFromError(error: unknown) {
    const asset = error instanceof Error && /dynamically imported module|importing a module script failed|loading chunk|unable to preload css/i.test(error.message)
    return { failure: asset ? 'asset' : 'render' }
  }

  render() {
    const { children, onDismiss, resetKey } = this.props
    const { failure } = this.state
    if (!failure) return children

    const retry = () => this.setState({ failure: null })
    const close = () => { onDismiss?.(); retry() }
    const button = 'rounded-full bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/15'
    return (
      <div className={onDismiss ? 'fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4' : 'grid min-h-[50vh] place-items-center p-4'}>
        <section role="alert" className="w-full max-w-md rounded-[20px] bg-card p-6 text-label">
          <h2 className="text-lg font-semibold">{onDismiss ? 'This window couldn’t open' : 'This page couldn’t load'}</h2>
          <p className="mt-2 text-sm text-label2">
            {failure === 'asset' ? 'Check your connection and reload to get the latest version of Devug.'
              : onDismiss ? 'Close this window to return to your workspace.'
              : 'Try again or reload the page. Reloading may discard unsaved changes.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {onDismiss ? <button autoFocus className={button} onClick={close} onKeyDown={event => { if (event.key === 'Escape') close() }}>Close</button> : <>
              {resetKey && failure !== 'asset' && <button className={button} onClick={retry}>Try again</button>}
              {!resetKey && <a className={button} href="/home">Back to Home</a>}
              <button className={button} onClick={() => window.location.reload()}>Reload page</button>
            </>}
          </div>
        </section>
      </div>
    )
  }
}
