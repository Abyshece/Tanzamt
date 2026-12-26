/*
   The lens in this file is a port of the rounded-rectangle refraction shader from
   Backdrop (https://github.com/Kyant0/AndroidLiquidGlass), changed to run as an SVG
   displacement map and as WebGL.

   Copyright 2025 Kyant

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/

export type LensOptions = {
  /** how far the bent edge reaches inwards, in px */
  height: number;
  /** how far light is bent at the very edge, in px */
  amount: number;
  /** also bends towards the middle, for large panes */
  depth?: boolean;
  /** splits colours a little in the corners */
  fringe?: boolean;
};

export type Glass = { lens: LensOptions; blur: number; saturate?: number; brightness?: number };

/** Sizes and strengths of the components in Backdrop's catalog app. */
export const GLASS = {
  button: { lens: { height: 12, amount: 24 }, blur: 2 },
  bar: { lens: { height: 24, amount: 24 }, blur: 8 },
  sheet: { lens: { height: 24, amount: 48, depth: true }, blur: 16, brightness: 1.08 },
  thumb: { lens: { height: 10, amount: 14, fringe: true }, blur: 0, saturate: 1 },
} satisfies Record<string, Glass>;

/** Where a pixel of the pane takes its light from, relative to itself (−1…1 of `amount`). */
function bend(px: number, py: number, hx: number, hy: number, radius: number, o: LensOptions): [number, number] {
  const cx = Math.abs(px) - (hx - radius);
  const cy = Math.abs(py) - (hy - radius);
  const sd = Math.min(Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) - radius + Math.min(Math.max(cx, cy), 0), 0);
  if (-sd >= o.height) return [0, 0];
  const t = 1 + sd / o.height;
  const d = 1 - Math.sqrt(1 - t * t);
  const gr = Math.min(radius * 1.5, hx, hy);
  let gx = Math.abs(px) - (hx - gr);
  let gy = Math.abs(py) - (hy - gr);
  if (gx >= 0 || gy >= 0) {
    gx = Math.max(gx, 0);
    gy = Math.max(gy, 0);
    const l = Math.hypot(gx, gy) || 1;
    gx /= l;
    gy /= l;
  } else {
    gx = gx >= gy ? 1 : 0;
    gy = 1 - gx;
  }
  gx *= Math.sign(px);
  gy *= Math.sign(py);
  if (o.depth) {
    const l = Math.hypot(px, py) || 1;
    gx += px / l;
    gy += py / l;
  }
  const l = Math.hypot(gx, gy) || 1;
  return [(-d * gx) / l, (-d * gy) / l];
}

/** The lens as an image: red is the horizontal shift, green the vertical one. `split` shifts one colour for the fringe. */
function mapUrl(w: number, h: number, radius: number, o: LensOptions, split = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const hx = w / 2;
  const hy = h / 2;
  const r = Math.min(radius, hx, hy);
  // the pane is symmetric: work out one quarter and mirror it
  for (let y = 0; y < Math.ceil(hy); y++)
    for (let x = 0; x < Math.ceil(hx); x++) {
      const px = x + 0.5 - hx;
      const py = y + 0.5 - hy;
      const [bx, by] = bend(px, py, hx, hy, r, o);
      if (!bx && !by) {
        for (const [i, j] of [[x, y], [w - 1 - x, y], [x, h - 1 - y], [w - 1 - x, h - 1 - y]]) img.data.set([128, 128, 128, 255], (j * w + i) * 4);
        continue;
      }
      const corner = (px * py) / (hx * hy); // positive in the top left and bottom right
      for (const [i, j, sx, sy] of [[x, y, 1, 1], [w - 1 - x, y, -1, 1], [x, h - 1 - y, 1, -1], [w - 1 - x, h - 1 - y, -1, -1]]) {
        const k = 1 + split * corner * sx * sy;
        // half range, so the fringe (up to twice the shift) still fits
        img.data.set([127.5 + bx * sx * k * 63.75, 127.5 + by * sy * k * 63.75, 128, 255], (j * w + i) * 4);
      }
    }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

// ---------- Chromium: bend whatever is really behind the element ----------

const SVG = "http://www.w3.org/2000/svg";
let defs: SVGSVGElement | null = null;
const filters = new Map<string, { id: string; el: Element; users: number }>();
let nextId = 0;

function build(id: string, w: number, h: number, r: number, o: LensOptions) {
  const box = `x="0" y="0" width="${w}" height="${h}"`;
  const image = (name: string, split = 0) => `<feImage href="${mapUrl(w, h, r, o, split)}" ${box} preserveAspectRatio="none" result="${name}"/>`;
  const shift = (map: string, out: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="${map}" scale="${o.amount * 4}" xChannelSelector="R" yChannelSelector="G" result="${out}"/>`;
  const only = (from: string, row: string, out: string) => `<feColorMatrix in="${from}" values="${row}" result="${out}"/>`;
  const body = o.fringe
    ? image("mr", 1) + image("mg") + image("mb", -1) +
      shift("mr", "sr") + shift("mg", "sg") + shift("mb", "sb") +
      only("sr", "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "r") +
      only("sg", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "g") +
      only("sb", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0", "b") +
      `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`
    : image("m") + shift("m", "out");
  const t = document.createElementNS(SVG, "svg");
  t.innerHTML = `<filter id="${id}" ${box} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">${body}</filter>`;
  return t.firstElementChild!;
}

/** Returns a CSS filter reference for this size, and a function that gives it back. */
export function lensFilter(w: number, h: number, radius: number, o: LensOptions): { css: string; release: () => void } {
  if (!defs) {
    defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("aria-hidden", "true");
    defs.setAttribute("width", "0");
    defs.setAttribute("height", "0");
    defs.style.position = "absolute";
    document.body.append(defs);
  }
  const key = [w, h, radius, o.height, o.amount, o.depth, o.fringe].join();
  let f = filters.get(key);
  if (!f) {
    const id = `glass-${nextId++}`;
    f = { id, el: build(id, w, h, radius, o), users: 0 };
    defs.append(f.el);
    filters.set(key, f);
  }
  f.users++;
  const entry = f;
  let given = false;
  return {
    css: `url(#${f.id})`,
    release: () => {
      if (given) return;
      given = true;
      if (--entry.users > 0) return;
      entry.el.remove();
      filters.delete(key);
    },
  };
}

// ---------- Safari and Firefox: bend our own wallpaper ----------
// They can't put an SVG filter on the page behind an element, and no browser lets a page
// read its own pixels. The wallpaper is ours, so the rim is drawn from that with WebGL;
// the middle of the pane still shows the live page through a normal CSS blur.

const FRAGMENT = `
precision highp float;
uniform sampler2D wall;
uniform vec2 size, origin, screen;
uniform float radius, height, amount, depth, blur, dpr;
float sdRoundedRect(vec2 p, vec2 h, float r) {
  vec2 c = abs(p) - (h - vec2(r));
  return length(max(c, 0.0)) - r + min(max(c.x, c.y), 0.0);
}
vec2 gradSdRoundedRect(vec2 p, vec2 h, float r) {
  vec2 c = abs(p) - (h - vec2(r));
  if (c.x >= 0.0 || c.y >= 0.0) return sign(p) * normalize(max(c, 0.0001));
  float gx = step(c.y, c.x);
  return sign(p) * vec2(gx, 1.0 - gx);
}
void main() {
  vec2 coord = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  vec2 h = size * 0.5, p = coord - h;
  float sd = sdRoundedRect(p, h, radius);
  if (-sd >= height) { gl_FragColor = vec4(0.0); return; }
  float t = 1.0 + min(sd, 0.0) / height;
  float d = (1.0 - sqrt(1.0 - t * t)) * -amount;
  vec2 g = normalize(gradSdRoundedRect(p, h, min(radius * 1.5, min(h.x, h.y))) + depth * normalize(p + 0.0001));
  vec2 at = origin + coord + d * g;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 12.0) * blur;
    c += texture2D(wall, (at + vec2(cos(a), sin(a)) * r) / screen).rgb;
  }
  c /= 12.0;
  c = mix(vec3(dot(c, vec3(0.213, 0.715, 0.072))), c, 1.5);
  float alpha = smoothstep(0.0, 0.55, t) * clamp(0.5 - sd, 0.0, 1.0);
  gl_FragColor = vec4(c * alpha, alpha);
}`;

type Painter = { gl: WebGLRenderingContext; canvas: HTMLCanvasElement; at: (n: string) => WebGLUniformLocation | null };
let painter: Painter | null | undefined;
let wall: { image: HTMLCanvasElement; w: number; h: number } | null = null;
const repaint = new Set<() => void>();

function getPainter() {
  if (painter !== undefined) return painter;
  painter = null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.bindAttribLocation(program, 0, "p");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  painter = { gl, canvas, at: (n) => gl.getUniformLocation(program, n) };
  return painter;
}

/** Chromium can bend the live page. Chrome on iPhone is Safari inside and says CriOS. `?glass=wall` forces the other way for testing. */
export function bendsLivePage() {
  return /Chrome\/\d/.test(navigator.userAgent) && !new URLSearchParams(window.location.search).has("glass");
}

/** Call whenever the wallpaper or the window changes. */
export function setWallpaper(svg: SVGSVGElement) {
  if (bendsLivePage() || !getPainter()) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(w));
  copy.setAttribute("height", String(h));
  const img = new Image();
  img.onload = () => {
    const image = document.createElement("canvas");
    image.width = w;
    image.height = h;
    image.getContext("2d")!.drawImage(img, 0, 0, w, h);
    wall = { image, w, h };
    const { gl } = getPainter()!;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    for (const fn of repaint) fn();
  };
  img.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
}

/** Draws the bent rim of `el` into `target` now and whenever the wallpaper changes. */
export function paintRim(el: HTMLElement, target: HTMLCanvasElement, g: Glass) {
  const draw = () => {
    const p = getPainter();
    if (!p || !wall) return;
    const box = el.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > window.innerHeight) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { gl, canvas, at } = p;
    canvas.width = target.width = Math.round(w * dpr);
    canvas.height = target.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at("size"), w, h);
    gl.uniform2f(at("origin"), box.left, box.top);
    gl.uniform2f(at("screen"), wall.w, wall.h);
    gl.uniform1f(at("radius"), Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2));
    gl.uniform1f(at("height"), g.lens.height);
    gl.uniform1f(at("amount"), g.lens.amount);
    gl.uniform1f(at("depth"), g.lens.depth ? 1 : 0);
    gl.uniform1f(at("blur"), g.blur);
    gl.uniform1f(at("dpr"), dpr);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    target.getContext("2d")!.drawImage(canvas, 0, 0);
  };
  let queued = 0;
  const later = () => {
    queued ||= requestAnimationFrame(() => {
      queued = 0;
      draw();
    });
  };
  repaint.add(later);
  window.addEventListener("scroll", later, { passive: true, capture: true });
  later();
  return {
    later,
    stop: () => {
      cancelAnimationFrame(queued);
      repaint.delete(later);
      window.removeEventListener("scroll", later, { capture: true });
    },
  };
}
