import { Component, type ReactNode } from 'react'

/** Contain unexpected render failures without changing successful application rendering. */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    return this.state.failed
      ? <div role="alert">Something went wrong. Please reload this page.</div>
      : this.props.children
  }
}
