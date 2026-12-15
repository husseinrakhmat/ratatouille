/**
 * Zal xaritasi yordamchilari. Stollarning o'zi bazadan keladi (`useFloor`, admin: /admin/floor).
 * Koordinatalar — pol kengligi/balandligiga nisbatan foiz.
 */
export type Zone = 'window' | 'center' | 'sofa' | 'terrace' | 'private';

export interface FloorTable {
  id: string;
  no: number;
  zone: Zone;
  seats: number;
  x: number;
  y: number;
  shape: 'round' | 'rect';
}

/** Stul joylari (stol markaziga nisbatan, stol o'lchamining ulushida). */
export function chairs(t: FloorTable): { x: number; y: number; r: number }[] {
  if (t.shape === 'round') {
    return Array.from({ length: t.seats }, (_, i) => {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2;
      return { x: Math.cos(a) * 0.82, y: Math.sin(a) * 0.82, r: (a * 180) / Math.PI + 90 };
    });
  }
  // to'rtburchak: uzun tomonlarda yonma-yon
  const per = t.seats / 2;
  return Array.from({ length: t.seats }, (_, i) => {
    const side = i < per ? -1 : 1;
    const k = i % per;
    return { x: ((k + 0.5) / per - 0.5) * 0.9, y: side * 0.78, r: side < 0 ? 0 : 180 };
  });
}

/** Toshkent vaqtidagi hozirgi sana va daqiqa (server va brauzer vaqt mintaqasidan qat'i nazar). */
export function tashkentNow() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "+998 90 123 45 67" ko'rinishi; qaytaradi: ko'rinish va 9 ta raqam. */
export function formatPhone(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  d = d.slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return { text: d ? `+998 ${parts.join(' ')}` : '', digits: d };
}
