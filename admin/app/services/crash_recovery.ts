/** Bounded, cancellable retry for a managed service. Never retries after cancellation. */
export class CrashRecovery {
  private attempts = 0
  private generation = 0
  private healthySince: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly delays = [2000, 5000, 15000]

  constructor(
    private retry: (isCurrent: () => boolean) => Promise<void>,
    private exhausted: () => void,
    private now: () => number = Date.now,
    private scheduleTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = (fn, ms) => setTimeout(fn, ms)
  ) {}

  private events: string[] = []

  private record(message: string) {
    this.events.push(new Date(this.now()).toISOString() + ' ' + message)
    if (this.events.length > 20) this.events.shift()
  }

  status() {
    return { pending: Boolean(this.timer), attempts: this.attempts, limit: this.delays.length, events: [...this.events] }
  }

  healthy() { this.healthySince = this.now(); this.record('Service ready') }

  cancel() {
    this.generation++
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    this.attempts = 0
    this.healthySince = null
  }

  schedule() {
    if (this.timer) return
    if (this.healthySince !== null && this.now() - this.healthySince >= 60000) this.attempts = 0
    this.healthySince = null
    if (this.attempts >= this.delays.length) { this.record('Automatic recovery exhausted'); this.exhausted(); return }
    const generation = this.generation
    const delay = this.delays[this.attempts++]
    this.record('Automatic restart scheduled')
    this.timer = this.scheduleTimer(() => {
      this.timer = undefined
      if (generation !== this.generation) return
      void this.retry(() => generation === this.generation)
        .catch(() => { if (generation === this.generation) this.schedule() })
    }, delay)
    if (typeof this.timer === 'object' && 'unref' in this.timer) this.timer.unref()
  }
}
