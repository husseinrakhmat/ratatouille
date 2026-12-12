<script setup lang="ts">
/**
 * Tugma atrofidan cho'ziladigan ugra iplari. Kursor tugmaga yaqinlashganda chetlaridan
 * yupqa, yaltiroq lag'mon iplari o'sib chiqadi va kursorga intiladi (verlet fizikasi:
 * har ip — og'irlik va cho'zilishga ega zanjir). Kursor uzoqlashsa, iplar sekin
 * orqaga tortiladi; tugma bosilganda "uzilib" tez yig'iladi.
 * Sensorli ekranda va harakat kamaytirilganda iplar chizilmaydi — faqat tugma.
 */
const emit = defineEmits<{ active: [boolean] }>();

const root = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const PAD = 340; // tuval tugma atrofidan shuncha kengroq
const REACH = 330;
const SEG = 14;

interface Strand {
  side: number; // 0 yuqori, 1 o'ng, 2 past, 3 chap
  t: number; // chetdagi joyi 0..1
  len: number;
  width: number;
  grow: number;
  delay: number;
  phase: number;
  px: Float32Array;
  py: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
}

let raf = 0;
let strands: Strand[] = [];
const ptr = { x: -9999, y: -9999, inside: false };
let near = false;
let snapAt = 0;
let idleFrames = 0;
let alive = false;

function anchor(s: Strand, r: DOMRect) {
  const cx = PAD;
  const cy = PAD;
  const rad = r.height / 2;
  // tugma "kapsula" shaklida: chetdagi nuqta va tashqariga qaragan normal
  if (s.side === 0 || s.side === 2) {
    const x = cx + rad + s.t * (r.width - 2 * rad);
    return { x, y: s.side === 0 ? cy : cy + r.height, nx: 0, ny: s.side === 0 ? -1 : 1 };
  }
  const a = (s.t - 0.5) * Math.PI * 0.9 + (s.side === 1 ? 0 : Math.PI);
  const ox = s.side === 1 ? cx + r.width - rad : cx + rad;
  return { x: ox + Math.cos(a) * rad, y: cy + rad + Math.sin(a) * rad, nx: Math.cos(a), ny: Math.sin(a) };
}

function build() {
  const layout = [
    [1, 0.35], [1, 0.7], [0, 0.85], [2, 0.6], [0, 0.3], [3, 0.5], [2, 0.15], [1, 0.52], [0, 0.6],
  ] as const;
  strands = layout.map(([side, t], i) => ({
    side,
    t,
    len: 150 + ((i * 53) % 120),
    width: 7.4 - (i % 3) * 1.2,
    grow: 0,
    delay: i * 0.045,
    phase: i * 1.7,
    px: new Float32Array(SEG),
    py: new Float32Array(SEG),
    ox: new Float32Array(SEG),
    oy: new Float32Array(SEG),
  }));
}

function step(now: number) {
  raf = requestAnimationFrame(step);
  const c = canvas.value;
  const btn = root.value?.firstElementChild as HTMLElement | null;
  if (!c || !btn) return;
  const g = c.getContext('2d')!;
  const r = btn.getBoundingClientRect();
  const host = root.value!.getBoundingClientRect();
  // tugmaning o'zi magnitdek siljiydi — langarlarni har kadr qayta o'qiymiz
  const bx = r.left - host.left;
  const by = r.top - host.top;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = (r.width + PAD * 2) * dpr;
  const H = (r.height + PAD * 2) * dpr;
  if (c.width !== Math.round(W) || c.height !== Math.round(H)) {
    c.width = Math.round(W);
    c.height = Math.round(H);
    c.style.width = `${r.width + PAD * 2}px`;
    c.style.height = `${r.height + PAD * 2}px`;
  }
  c.style.transform = `translate(${bx - PAD}px, ${by - PAD}px)`;
  const mx = ptr.x - (r.left - PAD);
  const my = ptr.y - (r.top - PAD);
  const dist = Math.hypot(ptr.x - (r.left + r.width / 2), ptr.y - (r.top + r.height / 2));
  const wantNear = dist < REACH && now > snapAt;
  if (wantNear !== near) {
    near = wantNear;
    emit('active', near);
  }
  const reach = near ? Math.max(0, Math.min(1, 1.15 - dist / REACH)) : 0;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  let anyVisible = false;
  const t = now / 1000;

  for (const s of strands) {
    const target = near ? Math.min(1, 0.45 + reach) : 0;
    const speed = (near ? 0.07 : now < snapAt ? 0.22 : 0.035) * (1 - s.delay);
    s.grow += (target - s.grow) * speed;
    const a = anchor(s, r);
    const segLen = (s.len * s.grow) / (SEG - 1);
    if (s.grow < 0.015) {
      for (let i = 0; i < SEG; i++) {
        s.px[i] = s.ox[i] = a.x;
        s.py[i] = s.oy[i] = a.y;
      }
      continue;
    }
    anyVisible = true;
    // verlet: inersiya + kuchlar
    for (let i = 1; i < SEG; i++) {
      const vx = (s.px[i]! - s.ox[i]!) * 0.9;
      const vy = (s.py[i]! - s.oy[i]!) * 0.9;
      s.ox[i] = s.px[i]!;
      s.oy[i] = s.py[i]!;
      const k = i / (SEG - 1);
      // tashqariga o'sish va nafasdek to'lqin
      let fx = a.nx * 0.55 + Math.sin(t * 1.8 + s.phase + k * 3) * 0.25;
      let fy = a.ny * 0.55 + Math.cos(t * 1.5 + s.phase + k * 2.4) * 0.25 + 0.12;
      if (near) {
        const dx = mx - s.px[i]!;
        const dy = my - s.py[i]!;
        const d = Math.hypot(dx, dy) || 1;
        const pull = k * k * 1.6 * reach;
        fx += (dx / d) * pull;
        fy += (dy / d) * pull;
      }
      s.px[i] = s.px[i]! + vx + fx;
      s.py[i] = s.py[i]! + vy + fy;
    }
    s.px[0] = a.x;
    s.py[0] = a.y;
    // uzunlik cheklovlari
    for (let it = 0; it < 6; it++) {
      for (let i = 1; i < SEG; i++) {
        const dx = s.px[i]! - s.px[i - 1]!;
        const dy = s.py[i]! - s.py[i - 1]!;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - segLen) / d;
        if (i === 1) {
          s.px[i] = s.px[i]! - dx * diff;
          s.py[i] = s.py[i]! - dy * diff;
        } else {
          s.px[i - 1] = s.px[i - 1]! + dx * diff * 0.5;
          s.py[i - 1] = s.py[i - 1]! + dy * diff * 0.5;
          s.px[i] = s.px[i]! - dx * diff * 0.5;
          s.py[i] = s.py[i]! - dy * diff * 0.5;
        }
      }
      s.px[0] = a.x;
      s.py[0] = a.y;
    }
    draw(g, s);
  }
  if (!anyVisible && !near) {
    if (++idleFrames > 30) {
      cancelAnimationFrame(raf);
      alive = false;
    }
  } else idleFrames = 0;
}

/** Ip: asosda yo'g'on, uchida ingichka; ostida soya, ustida yaltiroq chiziq. */
function draw(g: CanvasRenderingContext2D, s: Strand) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const layers: [string, number, number][] = [
    ['rgba(40, 8, 8, 0.35)', 1.6, 2.2],
    ['#d9b67a', 1, 0],
    ['#f3dfb3', 0.55, -0.6],
    ['rgba(255, 255, 255, 0.7)', 0.16, -1.1],
  ];
  for (const [color, wk, off] of layers) {
    g.strokeStyle = color;
    for (let i = 1; i < SEG; i++) {
      const k = 1 - (i - 1) / (SEG - 1);
      g.lineWidth = Math.max(0.6, s.width * wk * (0.35 + 0.65 * k) * Math.min(1, s.grow * 1.6));
      g.beginPath();
      const x0 = s.px[i - 1]!, y0 = s.py[i - 1]!, x1 = s.px[i]!, y1 = s.py[i]!;
      g.moveTo(x0 + off * 0.4, y0 + off);
      if (i < SEG - 1) {
        const mx2 = (x1 + s.px[i + 1]!) / 2, my2 = (y1 + s.py[i + 1]!) / 2;
        g.quadraticCurveTo(x1 + off * 0.4, y1 + off, mx2 + off * 0.4, my2 + off);
      } else g.lineTo(x1 + off * 0.4, y1 + off);
      g.stroke();
    }
  }
}

function wake() {
  if (alive) return;
  alive = true;
  idleFrames = 0;
  raf = requestAnimationFrame(step);
}
function onMove(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  ptr.x = e.clientX;
  ptr.y = e.clientY;
  const r = root.value?.getBoundingClientRect();
  if (r && Math.abs(e.clientX - (r.left + r.width / 2)) < REACH + r.width && Math.abs(e.clientY - (r.top + r.height / 2)) < REACH + r.height) wake();
}
/** Bosilganda iplar uzilib, tez yig'iladi. */
function snap() {
  snapAt = performance.now() + 900;
  for (const s of strands) {
    for (let i = 1; i < SEG; i++) {
      s.ox[i] = s.px[i]! - (Math.random() - 0.5) * 18;
      s.oy[i] = s.py[i]! - (Math.random() - 0.5) * 18;
    }
  }
  wake();
}

const enabled = ref(false);
onMounted(() => {
  const { reduced } = useMotion();
  enabled.value = !reduced && matchMedia('(pointer: fine)').matches;
  if (!enabled.value) return;
  build();
  addEventListener('pointermove', onMove, { passive: true });
});
onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  removeEventListener('pointermove', onMove);
});
</script>

<template>
  <span ref="root" class="nd" @click.capture="snap">
    <slot />
    <canvas v-if="enabled" ref="canvas" class="nd-canvas" aria-hidden="true" />
  </span>
</template>

<style scoped>
.nd {
  position: relative;
  display: inline-flex;
  isolation: isolate;
}
.nd-canvas {
  position: absolute;
  left: 0;
  top: 0;
  z-index: -1;
  pointer-events: none;
}
</style>
