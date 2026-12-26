import { animator, Spring } from "@/lib/glass/spring";

/** The moving drop of glass in Backdrop's tabs, slider and toggle. */
export function makeDrop(el: HTMLElement, { value, pressedScale, place }: { value: number; pressedScale: number; place: (value: number) => string }) {
  const at = new Spring(value, 1, 1000, 0.0005);
  const press = new Spring(0, 1, 1000);
  const sx = new Spring(1, 0.6, 250);
  const sy = new Spring(1, 0.7, 250);
  let held = false;
  const release = () => {
    press.target = 0;
    sx.target = sy.target = 1;
  };
  const draw = () => {
    // turns back into a solid pill once it has arrived
    if (!held && press.target === 1 && Math.abs(at.value - at.target) < 0.025) release();
    const speed = Math.max(-0.2, Math.min(0.2, at.velocity / 10));
    el.style.transform = `${place(at.value)} scale(${sx.value / (1 - Math.abs(speed) * 0.75)}, ${sy.value * (1 - Math.abs(speed) * 0.25)})`;
    el.style.setProperty("--press", press.value.toFixed(3));
    el.dataset.held = String(press.value > 0.02);
  };
  const anim = animator([at, press, sx, sy], draw);
  draw();
  const swell = () => {
    press.target = 1;
    sx.target = sy.target = pressedScale;
  };
  return {
    get target() {
      return at.target;
    },
    /** follow without any show, e.g. while the song plays */
    set(v: number) {
      if (held) return;
      at.snap(v);
      draw();
    },
    go(v: number) {
      if (v === at.target) return;
      at.target = v;
      swell();
      anim.run();
    },
    hold(v: number) {
      held = true;
      at.target = v;
      swell();
      anim.run();
    },
    drop() {
      held = false;
      anim.run();
    },
    redraw: draw,
    stop: () => anim.stop(),
  };
}
