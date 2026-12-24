/**
 * Reconcile independently bound listeners without restarting their upstream service.
 * A stopped generation can never retain a listener opened by an in-flight bind.
 */
export class ManagedListenerSet<T> {
  private listeners = new Map<string, T>()
  private failedHosts = new Set<string>()
  private generation = 0
  private active = false
  private pending: Promise<void> = Promise.resolve()

  constructor(
    private hosts: () => string[],
    private open: (host: string) => Promise<T>,
    private close: (listener: T) => void,
    private requiredHost = '127.0.0.1',
    private onBindFailure: (host: string, error: unknown) => void = () => {}
  ) {}

  start() {
    if (!this.active) {
      this.active = true
      this.generation++
    }
    return this.reconcile()
  }

  reconcile() {
    const generation = this.generation
    const operation = this.pending.then(async () => {
      if (!this.active || generation !== this.generation) return
      const desired = new Set([this.requiredHost, ...this.hosts()])
      for (const host of this.failedHosts) if (!desired.has(host)) this.failedHosts.delete(host)
      for (const [host, listener] of this.listeners) {
        if (!desired.has(host)) {
          this.close(listener)
          this.listeners.delete(host)
        }
      }
      for (const host of desired) {
        if (this.listeners.has(host)) continue
        let listener: T
        try {
          listener = await this.open(host)
        } catch (error) {
          if (host === this.requiredHost && this.active && generation === this.generation) throw error
          // Network interfaces can disappear during bind. Retry on the next reconciliation.
          if (this.active && generation === this.generation && !this.failedHosts.has(host)) {
            this.failedHosts.add(host)
            this.onBindFailure(host, error)
          }
          continue
        }
        if (!this.active || generation !== this.generation) {
          this.close(listener)
          return
        }
        this.failedHosts.delete(host)
        this.listeners.set(host, listener)
      }
    })
    this.pending = operation.catch(() => {})
    return operation
  }

  stop() {
    this.active = false
    this.generation++
    for (const listener of this.listeners.values()) this.close(listener)
    this.listeners.clear()
    this.failedHosts.clear()
  }
}
