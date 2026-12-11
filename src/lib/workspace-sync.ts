/** Coalesce background reads and discard responses after a session is closed. */
export function lostProjectAccess(previous: readonly string[], projects: readonly { id: string }[]): boolean {
  const allowed = new Set(projects.map(project => project.id))
  return previous.some(id => !allowed.has(id))
}

export class WorkspaceSync<T> {
  private running: Promise<void> | null = null
  private stopped = false
  private invalidated = false

  constructor(private load: () => Promise<T>, private receive: (value: T) => void, private onError: (error: unknown) => void = () => {}) {}

  refresh(): Promise<void> {
    if (this.stopped) return Promise.resolve()
    if (this.running) return this.running
    this.running = this.load().then(value => {
      if (!this.stopped) this.receive(value)
    }).catch(error => {
      if (!this.stopped) this.onError(error)
    }).finally(() => {
      this.running = null
      if (this.invalidated && !this.stopped) { this.invalidated = false; void this.refresh() }
    })
    return this.running
  }

  invalidate(): void {
    if (this.running) this.invalidated = true
    else void this.refresh()
  }

  stop(): void { this.stopped = true }
}
