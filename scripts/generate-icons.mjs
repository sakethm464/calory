// Generates Calory's app icons with no dependencies (analytic shapes, 4x4 supersampling).
// Mark: a white "C" ring (a plate with an opening) around a warm calorie dot, on the brand gradient.
//   node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }

const lerp = (a, b, t) => a + (b - a) * t
const PINK = [0xec, 0x48, 0x99], ROSE = [0xf4, 0x3f, 0x5e], AMBER = [0xfb, 0xbf, 0x24], ORANGE = [0xf9, 0x73, 0x16]
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))

/** opts.rounded: transparent rounded-rect corners ("any"); else full bleed (maskable / apple). scale: mark size. */
function render(S, { rounded, scale }) {
  const raw = Buffer.alloc((S * 4 + 1) * S)
  const cx = S / 2, cy = S / 2
  const R = 0.3 * S * scale, T = 0.095 * S * scale, GAP = 40 // degrees open on the right
  const dotR = 0.075 * S * scale
  const a0 = (GAP * Math.PI) / 180
  const ends = [[cx + R * Math.cos(a0), cy - R * Math.sin(a0)], [cx + R * Math.cos(a0), cy + R * Math.sin(a0)]]
  const corner = 0.22 * S
  const N = 4
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0
    for (let x = 0; x < S; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
        const px = x + (sx + 0.5) / N, py = y + (sy + 0.5) / N
        // inside the icon shape?
        let inside = true
        if (rounded) {
          const dx = Math.max(Math.abs(px - cx) - (S / 2 - corner), 0), dy = Math.max(Math.abs(py - cy) - (S / 2 - corner), 0)
          inside = dx * dx + dy * dy <= corner * corner
        }
        if (!inside) continue
        let col = mix(PINK, ROSE, (px + py) / (2 * S)) // 135deg brand gradient
        const rad = Math.hypot(px - cx, py - cy)
        const ang = (Math.atan2(-(py - cy), px - cx) * 180) / Math.PI
        const onRing = Math.abs(rad - R) <= T / 2 && Math.abs(ang) >= GAP
        const onCap = ends.some(([ex, ey]) => Math.hypot(px - ex, py - ey) <= T / 2)
        if (onRing || onCap) col = [255, 255, 255]
        else if (rad <= dotR) col = mix(AMBER, ORANGE, ((px - cx) + (py - cy)) / (4 * dotR) + 0.5)
        r += col[0]; g += col[1]; b += col[2]; a += 1
      }
      const o = y * (S * 4 + 1) + 1 + x * 4
      const n = N * N
      raw[o] = a ? Math.round(r / a) : 0; raw[o + 1] = a ? Math.round(g / a) : 0; raw[o + 2] = a ? Math.round(b / a) : 0
      raw[o + 3] = Math.round((a / n) * 255)
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const out = process.argv[2] ?? 'public'
const files = [
  ['icon-192.png', 192, { rounded: true, scale: 1.05 }], // purpose: any
  ['icon-512.png', 512, { rounded: true, scale: 1.05 }],
  ['icon-maskable-192.png', 192, { rounded: false, scale: 0.95 }], // content inside the 80% safe zone
  ['icon-maskable-512.png', 512, { rounded: false, scale: 0.95 }],
  ['apple-touch-icon.png', 180, { rounded: false, scale: 1.05 }], // iOS rounds the corners itself
]
for (const [name, size, opts] of files) writeFileSync(`${out}/${name}`, render(size, opts))
console.log('wrote', files.map((f) => f[0]).join(', '))
