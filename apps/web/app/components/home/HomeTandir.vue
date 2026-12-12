<script setup lang="ts">
/**
 * Tandir — jurnal muqovasidek sahifa. Tekis surat chuqurlik xaritasi (AI bilan hisoblangan)
 * yordamida WebGL'da 3D bo'ladi: kursor yoki scroll siljisa, oldingi plan (non, usta)
 * orqa plandan ko'proq suriladi. Katta "TANDIR" so'zi esa usta ORTIDA turadi —
 * piksel chuqurligi bo'yicha: yaproqlar ustida ko'rinadi, odamning orqasiga yashirinadi.
 * WebGL bo'lmasa yoki harakat kamaytirilgan bo'lsa — oddiy surat va matn.
 */
const { t } = useI18n();
const root = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const gl3d = ref(false);

const IMG = '/images/home/fx/tandir.webp';
const DEPTH = '/images/home/fx/tandir-depth.webp';
const THRESH = 0.22; // shu chuqurlikdan uzoq piksellar ustiga so'z yoziladi
const FOCUS = [0.45, 0.4]; // tor ekranda kesishda markaz — ustaning yuzi

const VERT = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `
precision highp float;
uniform sampler2D uImg, uDepth, uText;
uniform vec2 uRes, uImgRes, uMouse, uFocus;
uniform float uScroll, uReveal, uTextRev, uThresh, uTime, uOcclude;
varying vec2 vUv;
vec2 cover(vec2 uv) {
  float ra = uRes.x / uRes.y, ri = uImgRes.x / uImgRes.y;
  vec2 s = ra > ri ? vec2(1., ri / ra) : vec2(ra / ri, 1.);
  vec2 c = clamp(uFocus, s * .5, 1. - s * .5);
  return (uv - .5) * s + c;
}
void main() {
  // kirishda surat sekin yaqinlashib tiniqlashadi
  vec2 base = (vUv - .5) / (1. + .14 * (1. - uReveal)) + .5;
  vec2 uv = cover(base);
  vec2 shift = uMouse * vec2(.03, .022) + vec2(0., uScroll * .05);
  float d = texture2D(uDepth, uv).r;
  vec2 puv = uv - shift * (d - .25);
  float dd = texture2D(uDepth, puv).r;
  vec3 col = texture2D(uImg, puv).rgb;
  // so'z o'z chuqurlik tekisligida siljiydi va pastdan ko'tariladi
  vec2 tuv = vUv + vec2(uMouse.x * .03, uMouse.y * .022 - uScroll * .05) * (uThresh - .25) * 1.2;
  tuv.y += (1. - uTextRev) * .12;
  vec4 tx = texture2D(uText, tuv);
  // faqat usta so'zni to'sadi: tandir tomoni (suratning o'ng qismi) har doim so'z ortida qoladi
  float person = smoothstep(.64, .56, puv.x) * uOcclude;
  float behind = 1. - person * smoothstep(uThresh - .035, uThresh + .035, dd);
  col = mix(col, tx.rgb, tx.a * behind * uTextRev);
  // cho'g' tomondan iliq nafas
  float ember = smoothstep(.55, 1., vUv.x) * smoothstep(.1, .6, 1. - vUv.y) * (.5 + .5 * sin(uTime * 1.3));
  col += vec3(.09, .035, 0.) * ember * .35;
  float vig = smoothstep(1.15, .35, length((vUv - .5) * vec2(1.1, 1.3)));
  col *= mix(.55, 1., vig);
  gl_FragColor = vec4(col * uReveal, 1.);
}`;

let raf = 0;
let visible = false;
let io: IntersectionObserver | undefined;
let ro: ResizeObserver | undefined;
let ctx: gsap.Context | undefined;
let redraw: (() => void) | undefined;
const { locale } = useI18n();
watch(locale, () => nextTick(() => redraw?.()));
const state = { mx: 0, my: 0, tx: 0, ty: 0, scroll: 0, reveal: 0, textRev: 0, lastMove: 0 };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

async function setup() {
  const c = canvas.value!;
  const maybe = c.getContext('webgl', { antialias: false, premultipliedAlpha: false });
  if (!maybe) return false;
  const gl: WebGLRenderingContext = maybe;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);

  const [img, depth] = await Promise.all([loadImage(IMG), loadImage(DEPTH)]);
  await document.fonts?.load('500 200px "Cormorant Garamond Variable"').catch(() => undefined);
  const textCanvas = document.createElement('canvas');

  const tex = (unit: number, source: TexImageSource) => {
    const tx = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    return tx;
  };
  tex(0, img);
  tex(1, depth);
  const textTex = tex(2, textCanvas);
  gl.uniform1i(u('uImg'), 0);
  gl.uniform1i(u('uDepth'), 1);
  gl.uniform1i(u('uText'), 2);
  gl.uniform2f(u('uImgRes'), img.naturalWidth, img.naturalHeight);
  gl.uniform2f(u('uFocus'), FOCUS[0]!, FOCUS[1]!);
  gl.uniform1f(u('uThresh'), THRESH);

  /** So'zni ekran o'lchamida chizamiz: tor ekranda kichrayadi, har doim usta boshi ortida. */
  function drawWord(w: number, h: number) {
    textCanvas.width = w;
    textCanvas.height = h;
    const g = textCanvas.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    const word = t('tandir.word').toUpperCase();
    let size = Math.min(h * 0.36, w * 0.3);
    g.font = `500 ${size}px "Cormorant Garamond Variable", Georgia, serif`;
    const fit = (w * 0.94) / g.measureText(word).width;
    if (fit < 1) size *= fit;
    g.font = `500 ${size}px "Cormorant Garamond Variable", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#f3e7d2';
    g.shadowColor = 'rgba(30, 14, 8, 0.35)';
    g.shadowBlur = size * 0.08;
    g.shadowOffsetY = size * 0.02;
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.02}px`;
    // tik ekranda usta kadrni to'ldiradi: so'z sarlavha panelidan pastroqda, uning ustida turadi
    g.fillText(word, w * 0.5, (w < h ? h * 0.11 : h * 0.06) + size * 0.86);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (!w || !h) return;
    c.width = w;
    c.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u('uRes'), w, h);
    gl.uniform1f(u('uOcclude'), w > h ? 1 : 0);
    drawWord(w, h);
  }
  redraw = () => drawWord(c.width, c.height);
  resize();
  ro = new ResizeObserver(resize);
  ro.observe(c);

  const uMouse = u('uMouse');
  const uScroll = u('uScroll');
  const uReveal = u('uReveal');
  const uTextRev = u('uTextRev');
  const uTime = u('uTime');
  const t0 = performance.now();
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    const now = performance.now();
    // kursor bo'lmasa, surat o'zi sekin "nafas oladi" — hech qachon butunlay qotmaydi
    if (now - state.lastMove > 2200) {
      const k = (now - t0) / 1000;
      state.tx = Math.sin(k * 0.35) * 0.35;
      state.ty = Math.cos(k * 0.27) * 0.25;
    }
    state.mx += (state.tx - state.mx) * 0.055;
    state.my += (state.ty - state.my) * 0.055;
    gl.uniform2f(uMouse, state.mx, state.my);
    gl.uniform1f(uScroll, state.scroll);
    gl.uniform1f(uReveal, state.reveal);
    gl.uniform1f(uTextRev, state.textRev);
    gl.uniform1f(uTime, (now - t0) / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  raf = requestAnimationFrame(frame);
  return true;
}

function point(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  const r = root.value!.getBoundingClientRect();
  state.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
  state.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
  state.lastMove = performance.now();
}

onMounted(async () => {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  if (!reduced) gl3d.value = await setup().catch(() => false);
  if (gl3d.value) {
    io = new IntersectionObserver(([en]) => (visible = !!en?.isIntersecting), { rootMargin: '120px' });
    io.observe(el);
  }
  if (reduced) return;
  ctx = gsap.context(() => {
    gsap.set('.td-in', { autoAlpha: 0 });
    gsap
      .timeline({ scrollTrigger: { trigger: el, start: 'top 60%', once: true }, defaults: { ease: 'expo.out' } })
      .to(state, { reveal: 1, duration: 2.2, ease: 'expo.out' }, 0)
      .to(state, { textRev: 1, duration: 1.8, ease: 'expo.out' }, 0.5)
      .fromTo('.td-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 }, 0.7)
      .fromTo('.td-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.75)
      .fromTo('.td-in', { y: 18, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter' }, 1)
      .fromTo('.td-stat', { y: 40, rotationX: -50, autoAlpha: 0 }, { y: 0, rotationX: 0, autoAlpha: 1, duration: 1.2, stagger: 0.1 }, 1.1);
    gsap.to(state, { scroll: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }, startAt: { scroll: -1 } });
    if (!gl3d.value) gsap.fromTo('.td-fallback', { scale: 1.12 }, { scale: 1, duration: 2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 60%', once: true } });
  }, el);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  io?.disconnect();
  ro?.disconnect();
  ctx?.revert();
  const gl = canvas.value?.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
});
</script>

<template>
  <section ref="root" data-tone="light" class="td relative overflow-hidden text-cream" @pointermove="point">
    <div class="td-media" aria-hidden="true">
      <canvas v-show="gl3d" ref="canvas" class="td-canvas" />
      <template v-if="!gl3d">
        <img class="td-fallback" :src="IMG" alt="" />
        <span class="td-word display">{{ t('tandir.word') }}</span>
      </template>
      <span class="td-shade" />
    </div>

    <p v-if="gl3d" class="td-hint td-in eyebrow glass">
      <span class="td-dot" />
      {{ t('tandir.hint') }}
    </p>

    <div class="td-body relative z-[1] grid gap-10 px-6 pb-16 sm:px-[7vw] md:pb-20 lg:grid-cols-[1.2fr_1fr] lg:items-end">
      <div>
        <p class="td-eyebrow eyebrow text-gold">{{ t('tandir.eyebrow') }}</p>
        <SplitText :text="t('tandir.title')" tag="h2" class="td-title display mt-5 text-[clamp(2.4rem,4.8vw,4.8rem)]" />
        <p class="td-in mt-6 max-w-[30rem] text-[0.95rem] leading-relaxed text-cream/75">{{ t('tandir.lead') }}</p>
      </div>
      <dl class="td-stats grid grid-cols-3 gap-3">
        <div v-for="k in ['s1', 's2', 's3']" :key="k" class="td-stat glass">
          <dt class="order-2 mt-1 text-[0.72rem] leading-tight text-cream/65">{{ t(`tandir.${k}`) }}</dt>
          <dd class="font-serif text-[clamp(1.4rem,2.2vw,2.1rem)] leading-none">{{ t(`tandir.${k}v`) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.td {
  min-height: max(44rem, 100svh);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: #120d0b;
}
.td-media {
  position: absolute;
  inset: 0;
}
.td-canvas,
.td-fallback {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 45% 40%;
}
.td-word {
  position: absolute;
  top: 6%;
  left: 50%;
  translate: -50% 0;
  font-size: min(30vw, 34svh);
  color: #f3e7d2;
  mix-blend-mode: overlay;
}
.td-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 40%, rgb(12 8 7 / 0.55) 70%, rgb(12 8 7 / 0.92));
  pointer-events: none;
}
.td-hint {
  position: absolute;
  top: 6.5rem;
  right: 1.5rem;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.95rem;
  border-radius: 999px;
  font-size: 0.62rem;
}
.td-dot {
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 999px;
  background: var(--color-gold);
  animation: td-ping 2.4s var(--ease-out-expo) infinite;
}
@keyframes td-ping {
  0% { box-shadow: 0 0 0 0 rgb(200 155 90 / 0.7); }
  70%, 100% { box-shadow: 0 0 0 0.6rem rgb(200 155 90 / 0); }
}
.td-stats {
  perspective: 800px;
}
.td-stat {
  display: flex;
  flex-direction: column;
  padding: 1rem 1rem 1.1rem;
  border-radius: 1.1rem;
  transform-origin: 50% 100%;
  transition: translate 0.6s var(--ease-out-expo);
}
.td-stat:hover {
  translate: 0 -4px;
}
@media (pointer: coarse) {
  .td-hint {
    display: none;
  }
}
@media (max-width: 767px) {
  .td-shade {
    background: linear-gradient(180deg, transparent 22%, rgb(12 8 7 / 0.6) 48%, rgb(12 8 7 / 0.94) 75%);
  }
}
</style>
