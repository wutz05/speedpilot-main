/**
 * RingBuffer – Fixed-size circular buffer for sensor data.
 *
 * New items overwrite the oldest when the buffer is full, avoiding
 * memory allocations during high-frequency sensor processing.
 *
 * @param capacity  Maximum number of items to store.
 */
export class RingBuffer<T> {
  private readonly buf: (T | undefined)[];
  private head = 0;   // index of the next write slot
  private _size = 0;

  constructor(private readonly capacity: number) {
    this.buf = new Array(capacity);
  }

  /** Append an item, overwriting the oldest entry when full. */
  push(item: T): void {
    this.buf[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this._size < this.capacity) this._size++;
  }

  /**
   * Return all stored items in chronological order (oldest first).
   * O(n) – allocates a new array each call.
   */
  toArray(): T[] {
    if (this._size === 0) return [];
    const out: T[] = [];
    const start = this._size < this.capacity ? 0 : this.head;
    for (let i = 0; i < this._size; i++) {
      out.push(this.buf[(start + i) % this.capacity] as T);
    }
    return out;
  }

  /** Return the most recently pushed item, or undefined if empty. */
  newest(): T | undefined {
    if (this._size === 0) return undefined;
    return this.buf[(this.head - 1 + this.capacity) % this.capacity];
  }

  get size(): number {
    return this._size;
  }

  clear(): void {
    this.head = 0;
    this._size = 0;
    this.buf.fill(undefined);
  }
}
