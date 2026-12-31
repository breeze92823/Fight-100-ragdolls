// Faces: our own cartoon design. Eyes and mouths are painted once into a small atlas (ink, white and
// colour masks); brows, pupils, teeth, black eyes and goo are drawn by the head's shader, so every
// ragdoll has its own live face at no extra draw calls.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three'

export const EYE = { open: 0, wide: 1, half: 2, angry: 3, shut: 4, happy: 5, cross: 6, dizzy: 7, squint: 8, cry: 9, plead: 10, swollen: 11 }
export const MOUTH = { smile: 0, flat: 1, talk: 2, shock: 3, frown: 4, grit: 5, grin: 6, scream: 7, wave: 8, tongue: 9, ko: 10, smirk: 11, blow: 12, sad: 13 }
// name: [left eye, right eye, mouth, brow angle L, brow angle R, brow height, pupil size]
const E = EYE
const M = MOUTH
export const FACE = {
  calm: [E.open, E.open, M.smile, 0.05, -0.05, 0, 0.42],
  happy: [E.happy, E.happy, M.grin, 0.15, -0.15, 0.1, 0.42],
  talking: [E.open, E.open, M.talk, 0.1, -0.1, 0.05, 0.42],
  smirk: [E.half, E.open, M.smirk, -0.1, -0.25, 0.04, 0.4],
  shocked: [E.wide, E.wide, M.shock, 0.3, -0.3, 0.26, 0.2],
  scared: [E.wide, E.wide, M.wave, 0.5, -0.5, 0.18, 0.18],
  angry: [E.angry, E.angry, M.frown, -0.5, 0.5, -0.12, 0.34],
  attacking: [E.angry, E.angry, M.grit, -0.62, 0.62, -0.16, 0.3],
  yelling: [E.angry, E.angry, M.scream, -0.55, 0.55, -0.1, 0.3],
  hurtL: [E.shut, E.squint, M.grit, 0.3, 0.1, 0, 0.3],
  hurtR: [E.squint, E.shut, M.grit, -0.1, -0.3, 0, 0.3],
  dizzy: [E.dizzy, E.dizzy, M.wave, 0.35, -0.1, 0.1, 0.3],
  blinded: [E.shut, E.shut, M.frown, 0.4, -0.4, 0.02, 0.3],
  crying: [E.cry, E.cry, M.sad, 0.55, -0.55, 0.12, 0.4],
  begging: [E.plead, E.plead, M.wave, 0.6, -0.6, 0.16, 0.55],
  out: [E.cross, E.cross, M.ko, 0.2, -0.2, 0.08, 0.3],
  outTongue: [E.cross, E.shut, M.tongue, 0.2, -0.3, 0.08, 0.3],
  taunt: [E.half, E.half, M.tongue, 0.2, -0.2, 0.12, 0.4],
  sing: [E.happy, E.happy, M.scream, 0.3, -0.3, 0.12, 0.4],
  blow: [E.shut, E.shut, M.blow, 0.2, -0.2, 0.1, 0.4],
  freeze: [E.wide, E.wide, M.grit, 0.4, -0.4, 0.2, 0.2],
}
const COLS = 8
const ROWS = 4
const N = 128

let atlas = null
export function faceAtlas() {
  if (atlas) return atlas
  const c = document.createElement('canvas')
  c.width = COLS * N
  c.height = ROWS * N
  const g = c.getContext('2d', { willReadFrequently: false })
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'lighter' // red = ink, green = white, blue = colour
  g.lineCap = g.lineJoin = 'round'
  const INK = '#f00'
  const WHITE = '#0f0'
  const TINT = '#00f'
  const cell = (i, row, fn) => {
    g.save()
    g.translate((i % COLS) * N + N / 2, (row + Math.floor(i / COLS)) * N + N / 2)
    g.beginPath()
    g.rect(-N / 2 + 2, -N / 2 + 2, N - 4, N - 4)
    g.clip()
    fn()
    g.restore()
  }
  const oval = (x, y, rx, ry, fill, stroke, w = 7) => {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, 7)
    if (fill) (g.fillStyle = fill), g.fill()
    if (stroke) (g.strokeStyle = stroke), (g.lineWidth = w), g.stroke()
  }
  const line = (pts, color, w) => {
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
  }
  const curve = (x0, y0, cx, cy, x1, y1, color, w) => {
    g.beginPath()
    g.moveTo(x0, y0)
    g.quadraticCurveTo(cx, cy, x1, y1)
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
  }
  // Half-closed eyes: a white oval cut off by a lid line
  const lidded = (top0, top1, ry = 40) => {
    g.save()
    g.beginPath()
    g.moveTo(-60, top0)
    g.lineTo(60, top1)
    g.lineTo(60, 60)
    g.lineTo(-60, 60)
    g.clip()
    oval(0, 0, 36, ry, WHITE, INK, 7)
    g.restore()
    line([[-37, top0 + (top1 - top0) * 0.2], [37, top0 + (top1 - top0) * 0.8]], INK, 10)
  }
  cell(E.open, 0, () => oval(0, 0, 33, 42, WHITE, INK))
  cell(E.wide, 0, () => oval(0, 0, 42, 50, WHITE, INK))
  cell(E.half, 0, () => lidded(-8, -8))
  cell(E.angry, 0, () => lidded(-30, 2))
  cell(E.shut, 0, () => (curve(-34, 4, 0, 24, 34, 4, INK, 10), line([[-26, 18], [-34, 27]], INK, 6), line([[26, 18], [34, 27]], INK, 6)))
  cell(E.happy, 0, () => curve(-34, 14, 0, -34, 34, 14, INK, 11))
  cell(E.cross, 0, () => (line([[-27, -27], [27, 27]], INK, 13), line([[27, -27], [-27, 27]], INK, 13)))
  cell(E.dizzy, 0, () => {
    g.beginPath()
    for (let i = 0; i < 60; i++) g.lineTo(Math.cos(i * 0.32) * i * 0.7, Math.sin(i * 0.32) * i * 0.7)
    g.strokeStyle = INK
    g.lineWidth = 7
    g.stroke()
  })
  cell(E.squint, 0, () => (line([[-28, -24], [22, 0], [-28, 24]], INK, 11)))
  cell(E.cry, 0, () => (oval(0, -8, 33, 36, WHITE, INK), oval(-16, 38, 9, 16, TINT), oval(14, 44, 8, 14, TINT)))
  cell(E.plead, 0, () => (oval(0, 0, 40, 44, WHITE, INK), curve(-30, 30, 0, 44, 30, 30, TINT, 9)))
  cell(E.swollen, 0, () => (g.save(), g.beginPath(), g.rect(-60, -2, 120, 24), g.clip(), oval(0, 6, 32, 20, WHITE, INK), g.restore(), line([[-34, 0], [34, 0]], INK, 13), curve(-30, 22, 0, 32, 30, 22, INK, 7)))

  // Mouths. Green marks where teeth are; missing ones show the ink behind them.
  const open = (path, teeth, tongue) => {
    g.beginPath()
    path()
    g.fillStyle = INK
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 8
    g.stroke()
    g.save()
    g.beginPath()
    path()
    g.clip()
    if (tongue) oval(...tongue, TINT)
    g.fillStyle = WHITE
    for (const [x, y, w, h] of teeth) g.fillRect(x, y, w, h)
    g.restore()
  }
  const rr = (x, y, w, h, r) => () => g.roundRect(x, y, w, h, r)
  cell(M.smile, 2, () => (curve(-36, -4, 0, 32, 36, -4, INK, 9), line([[-42, -9], [-32, -1]], INK, 7), line([[42, -9], [32, -1]], INK, 7)))
  cell(M.flat, 2, () => line([[-26, 0], [26, 0]], INK, 10))
  cell(M.talk, 2, () => open(() => g.ellipse(0, 0, 30, 24, 0, 0, 7), [[-40, -30, 80, 16]], [0, 20, 20, 12]))
  cell(M.shock, 2, () => open(() => g.ellipse(0, 4, 22, 34, 0, 0, 7), [[-40, -36, 80, 16]], [0, 34, 18, 12]))
  cell(M.frown, 2, () => (curve(-34, 14, 0, -20, 34, 14, INK, 10), line([[-40, 18], [-30, 12]], INK, 7), line([[40, 18], [30, 12]], INK, 7)))
  cell(M.grit, 2, () => open(rr(-46, -24, 92, 48, 16), [[-42, -20, 84, 19], [-42, 2, 84, 18]]))
  cell(M.grin, 2, () => open(() => (g.moveTo(-46, -16), g.lineTo(46, -16), g.quadraticCurveTo(40, 36, 0, 38), g.quadraticCurveTo(-40, 36, -46, -16)), [[-46, -16, 92, 20]], [0, 34, 24, 16]))
  cell(M.scream, 2, () => open(rr(-40, -36, 80, 76, 26), [[-40, -36, 80, 18], [-34, 24, 68, 14]], [0, 26, 24, 18]))
  cell(M.wave, 2, () => {
    g.beginPath()
    for (let i = 0; i <= 40; i++) g.lineTo(-40 + i * 2, Math.sin(i * 0.63) * 9)
    g.strokeStyle = INK
    g.lineWidth = 9
    g.stroke()
  })
  cell(M.tongue, 2, () => (open(() => g.ellipse(0, -8, 34, 20, 0, 0, 7), [[-40, -30, 80, 14]]), g.beginPath(), g.roundRect(-13, -4, 28, 46, 14), (g.fillStyle = TINT), g.fill()))
  cell(M.ko, 2, () => (open(rr(-36, -24, 72, 50, 20), [[-36, -24, 72, 17], [-30, 12, 60, 12]]), g.beginPath(), g.roundRect(8, 4, 24, 42, 12), (g.fillStyle = TINT), g.fill()))
  cell(M.smirk, 2, () => (curve(-32, 10, 14, 22, 38, -14, INK, 9), line([[32, -20], [44, -10]], INK, 7)))
  cell(M.blow, 2, () => oval(0, 0, 12, 12, INK, INK, 7))
  cell(M.sad, 2, () => open(() => (g.moveTo(-34, 22), g.quadraticCurveTo(0, -48, 34, 22), g.quadraticCurveTo(0, 8, -34, 22)), [[-30, -20, 60, 16]]))

  atlas = new CanvasTexture(c)
  atlas.colorSpace = NoColorSpace
  atlas.minFilter = LinearMipmapLinearFilter
  atlas.magFilter = LinearFilter
  atlas.anisotropy = 4
  atlas.flipY = false
  return atlas
}

// Attributes: aFaceA = eyeL, eyeR, mouth, teeth bits; aFaceB = brow angles, brow height, pupil;
// aFaceC = look x, look y, marks (1 black eye L, 2 R, 4 nose), cover (what is splashed on the face)
export const FACE_VERTEX_PARS = 'attribute vec4 aFaceA; attribute vec4 aFaceB; attribute vec4 aFaceC; varying vec4 vFaceA; varying vec4 vFaceB; varying vec4 vFaceC;'
export const FACE_VERTEX = 'vFaceA=aFaceA; vFaceB=aFaceB; vFaceC=aFaceC;'
export const FACE_PARS = `
uniform sampler2D uFaces;
varying vec4 vFaceA; varying vec4 vFaceB; varying vec4 vFaceC;
vec3 faceCell(float i, float row, vec2 p){
  p = clamp(p, -1.0, 1.0) * 0.47 + 0.5;
  vec2 c = vec2(mod(i, 8.0), row + floor(i / 8.0));
  return texture2D(uFaces, (c + p) / vec2(8.0, 4.0)).rgb;
}
float inBox(vec2 p){ return step(max(abs(p.x), abs(p.y)), 1.0); }
void eye(inout vec3 col, vec2 f, vec2 c, float idx, vec2 look, float pupil, float black, float blink){
  vec2 p = (f - c) / vec2(0.36, 0.36);
  p.y = -p.y;
  if (black > 0.5) col = mix(col, uGoo * 0.75 + 0.1, smoothstep(1.35, 0.7, length(p)) * 0.8);
  if (inBox(p) < 0.5) return;
  vec3 t = faceCell(floor(idx + 0.5), 0.0, p);
  col = mix(col, vec3(0.97), t.g);
  float d = length(p - look * 0.34);
  float pu = smoothstep(pupil + 0.05, pupil - 0.05, d);
  pu *= 1.0 - smoothstep(0.17, 0.09, length(p - look * 0.34 - vec2(0.14, -0.16)));
  col = mix(col, vec3(0.03, 0.03, 0.06), pu * t.g);
  col = mix(col, vec3(0.35, 0.75, 1.0), t.b * 0.9);
  col = mix(col, vec3(0.03, 0.03, 0.06), t.r);
}
void face(inout vec3 col, vec3 L){
  if (L.z < 0.03) return;
  // Unrolled round the head so nothing stretches at the sides
  vec2 f = vec2(atan(L.x, L.z) * 0.2 / 0.165, (L.y - 0.215) / 0.165);
  if (abs(f.x) > 1.25 || abs(f.y) > 1.2) return;
  vec2 look = vFaceC.xy;
  float marks = floor(vFaceC.z + 0.5);
  eye(col, f, vec2(0.42, 0.2), vFaceA.x, look, vFaceB.w, mod(marks, 2.0), 0.0);
  eye(col, f, vec2(-0.42, 0.2), vFaceA.y, look, vFaceB.w, mod(floor(marks / 2.0), 2.0), 0.0);
  // Brows: rounded bars
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? 1.0 : -1.0;
    float a = i == 0 ? -vFaceB.x : -vFaceB.y;
    vec2 p = f - vec2(0.43 * s, 0.68 + vFaceB.z);
    p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    float d = length(vec2(max(abs(p.x) - 0.2, 0.0), p.y + p.x * p.x * 0.8)) - 0.062;
    col = mix(col, vec3(0.05, 0.045, 0.07), smoothstep(0.02, -0.015, d));
  }
  // Nose: a small soft bump, a flat purple one when it was squashed
  float sq = step(4.0, marks);
  vec2 np = (f - vec2(0.0, -0.1)) / (sq > 0.5 ? vec2(0.2, 0.09) : vec2(0.1, 0.1));
  col = mix(col, sq > 0.5 ? uGoo * 0.9 + 0.1 : col * 0.8, smoothstep(1.0, 0.6, length(np)) * (sq > 0.5 ? 0.9 : 0.55));
  // Mouth with eight teeth: four above, four below
  vec2 p = (f - vec2(0.0, -0.52)) / vec2(0.5, 0.42);
  p.y = -p.y;
  if (inBox(p) > 0.5) {
    vec3 t = faceCell(floor(vFaceA.z + 0.5), 2.0, p);
    float tx = (p.x / 0.72 + 1.0) * 2.0;
    float ti = clamp(floor(tx), 0.0, 3.0) + (p.y > 0.04 ? 4.0 : 0.0);
    float has = mod(floor(vFaceA.w / exp2(ti)), 2.0);
    float gap = smoothstep(0.05, 0.11, abs(fract(tx + 0.5) - 0.5)) ;
    vec3 inkC = vec3(0.09, 0.02, 0.07);
    col = mix(col, inkC, clamp(t.r, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.42, 0.5), t.b);
    col = mix(col, mix(inkC, vec3(0.99, 0.98, 0.93), gap), t.g * has);
  }
  // Something splashed on the face
  if (vFaceC.w > 0.5) {
    float n = noise3(vec3(f * 2.6, vFaceC.w * 3.0)) * 0.9 + noise3(vec3(f * 6.0, 1.0)) * 0.35;
    float m = smoothstep(0.52, 0.62, n + 0.28 - length(f - vec2(0.0, 0.12)) * 0.32);
    vec3 cv = vFaceC.w < 1.5 ? vec3(0.8, 0.05, 0.04) : vFaceC.w < 2.5 ? vec3(0.97, 0.75, 0.08) : vFaceC.w < 3.5 ? vec3(1.0, 0.86, 0.9) : vec3(0.96, 0.95, 0.9);
    col = mix(col, cv, m);
  }
}`
