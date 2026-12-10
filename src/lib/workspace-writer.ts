export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

/** Serializes saves and uses the database revision to reject stale writes. */
export class WorkspaceWriter<T> {
  revision: number
  status: SaveStatus = 'saved'
  error = ''
  private saved: string
  private pending: T | undefined
  private running: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private stopped = false
  generation = 0

  constructor(
    initial: T,
    revision: number,
    private write: (value: T, revision: number) => Promise<number>,
    private notify: () => void,
  ) {
    this.saved = JSON.stringify(initial)
    this.revision = revision
  }

  update(value: T) {
    if (JSON.stringify(value) !== (this.pending === undefined ? this.saved : JSON.stringify(this.pending))) this.generation++
    this.pending = value
    if (this.stopped || this.status === 'error') return
    if (!this.running && JSON.stringify(value) === this.saved) {
      clearTimeout(this.timer)
      this.status = 'saved'
      this.notify()
      return
    }
    this.status = this.running ? 'saving' : 'pending'
    this.notify()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => { void this.flush().catch(() => {}) }, 450)
  }

  /** Adopt a server read only if no local edit occurred before or during it. */
  adoptRemote(value: T, revision: number, current: T, generation: number): boolean {
    if (this.stopped || this.running || this.status !== 'saved' || generation !== this.generation ||
      revision < this.revision || JSON.stringify(current) !== this.saved) return false
    clearTimeout(this.timer)
    this.saved = JSON.stringify(value)
    this.pending = value
    this.revision = revision
    this.generation++
    return true
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer)
    if (this.stopped) return
    if (this.status === 'error') throw new Error(this.error)
    if (this.running) {
      await this.running
      return this.flush()
    }
    this.running = this.drain()
    try { await this.running } finally { this.running = null }
  }

  private async drain() {
    try {
      while (!this.stopped && this.pending !== undefined) {
        const value = this.pending
        const encoded = JSON.stringify(value)
        if (encoded === this.saved) break
        this.status = 'saving'
        this.notify()
        this.revision = await this.write(value, this.revision)
        this.saved = encoded
      }
      if (!this.stopped) this.status = 'saved'
    } catch (error) {
      this.status = 'error'
      this.error = error instanceof Error ? error.message : 'Could not save your changes.'
      throw error
    } finally { if (!this.stopped) this.notify() }
  }

  async retry() {
    this.error = ''
    this.status = 'pending'
    await this.flush()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.timer)
  }
}
