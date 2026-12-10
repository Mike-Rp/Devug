/** Coalesce background reads and discard responses after a session is closed. */
export class WorkspaceSync<T> {
  private running: Promise<void> | null = null
  private stopped = false

  constructor(private load: () => Promise<T>, private receive: (value: T) => void, private onError: (error: unknown) => void = () => {}) {}

  refresh(): Promise<void> {
    if (this.stopped) return Promise.resolve()
    if (this.running) return this.running
    this.running = this.load().then(value => {
      if (!this.stopped) this.receive(value)
    }).catch(error => {
      if (!this.stopped) this.onError(error)
    }).finally(() => { this.running = null })
    return this.running
  }

  stop() { this.stopped = true }
}
