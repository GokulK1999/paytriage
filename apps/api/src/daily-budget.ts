/**
 * Counts model calls per UTC day, the same day OpenRouter uses.
 *
 * Held in memory, so a restart sets it back to zero. OpenRouter's own daily limit is the
 * final stop; this one keeps the public demo from using all of it.
 */
export class DailyBudget {
  #day = "";
  #used = 0;

  constructor(
    readonly limit: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get remaining(): number {
    this.#startNewDay();
    return this.limit - this.#used;
  }

  /** Uses one call if any are left. */
  take(): boolean {
    if (this.remaining <= 0) return false;
    this.#used += 1;
    return true;
  }

  #startNewDay(): void {
    const today = this.now().toISOString().slice(0, 10);
    if (today !== this.#day) {
      this.#day = today;
      this.#used = 0;
    }
  }
}
