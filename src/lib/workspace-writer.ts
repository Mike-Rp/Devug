export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

// Postgres JSONB key order differs from the React document's construction order.
const encode = (value: unknown) => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)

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
    this.saved = encode(initial)
    this.revision = revision
  }

  update(value: T) {
    if (encode(value) !== (this.pending === undefined ? this.saved : encode(this.pending))) this.generation++
    this.pending = value
    if (this.stopped || this.status === 'error') return
    if (!this.running && encode(value) === this.saved) {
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
      revision < this.revision || encode(current) !== this.saved) return false
    clearTimeout(this.timer)
    this.saved = encode(value)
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
        const encoded = encode(value)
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
