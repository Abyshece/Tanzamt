/** Springs as in Jetpack Compose: `damping` 1 settles without overshoot, `stiffness` sets the speed. */
export class Spring {
  velocity = 0;
  target: number;
  constructor(public value: number, private damping: number, private stiffness: number, private rest = 0.001) {
    this.target = value;
  }
  snap(v: number) {
    this.value = this.target = v;
    this.velocity = 0;
  }
  /** Advances by `dt` seconds. Returns false once it has come to rest. */
  step(dt: number) {
    const w = Math.sqrt(this.stiffness);
    for (let left = dt; left > 0; left -= 0.004) {
      const h = Math.min(left, 0.004);
      this.velocity += (-this.stiffness * (this.value - this.target) - 2 * this.damping * w * this.velocity) * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.value - this.target) > this.rest || Math.abs(this.velocity) > this.rest * 20) return true;
    this.snap(this.target);
    return false;
  }
}

/** Runs `draw` every frame until all springs rest. */
export function animator(springs: Spring[], draw: () => void) {
  let frame = 0;
  let last = 0;
  const tick = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    let moving = false;
    for (const s of springs) moving = s.step(dt) || moving;
    draw();
    frame = moving ? requestAnimationFrame(tick) : 0;
  };
  return {
    run() {
      if (frame) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const s of springs) s.snap(s.target);
        draw();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
