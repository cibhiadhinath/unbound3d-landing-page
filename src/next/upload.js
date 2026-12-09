// Your part: a small WebGL viewer. Choose or drop an STL (binary or ASCII) or OBJ and the actual
// geometry renders and "prints": everything below a rising cut height is solid with layer lines,
// a blue band marks the current layer, and a faint ghost shows what's still to come.
// Files are read locally; nothing is uploaded. STEP/IGES/3MF need CAD kernels, so we point to Hanzof.

const MAX_TRIS = 1_500_000

// ---------- Parsers → Float32Array of positions (9 floats per triangle) ----------
function parseSTL(buf) {
  const dv = new DataView(buf)
  if (buf.byteLength >= 84) {
    const n = dv.getUint32(80, true)
    if (84 + n * 50 === buf.byteLength) {
      const out = new Float32Array(n * 9)
      for (let i = 0; i < n; i++) {
        const o = 84 + i * 50 + 12
        for (let j = 0; j < 9; j++) out[i * 9 + j] = dv.getFloat32(o + j * 4, true)
      }
      return out
    }
  }
  const text = new TextDecoder().decode(buf)
  const nums = []
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g
  let m
  while ((m = re.exec(text))) nums.push(+m[1], +m[2], +m[3])
  return new Float32Array(nums)
}

function parseOBJ(buf) {
  const text = new TextDecoder().decode(buf)
  const v = []
  const out = []
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); v.push([+p[1], +p[2], +p[3]]) }
    else if (line.startsWith('f ')) {
      const idx = line.trim().split(/\s+/).slice(1).map((t) => { const i = parseInt(t, 10); return i < 0 ? v.length + i : i - 1 })
      for (let k = 1; k + 1 < idx.length; k++) for (const i of [idx[0], idx[k], idx[k + 1]]) out.push(...(v[i] || [0, 0, 0]))
    }
  }
  return new Float32Array(out)
}

// Sample part (no file yet): a twisted, tapered gear tower
function samplePart() {
  const S = 64, L = 60, out = []
  const r = (a, t) => (0.42 - 0.08 * t) * (1 + 0.1 * (Math.tanh(4 * Math.sin(a * 12))))
  const pt = (j, i) => { const t = i / L, a = (j / S) * Math.PI * 2 + t * 0.9; const rr = r((j / S) * Math.PI * 2, t); return [rr * Math.cos(a), t, rr * Math.sin(a)] }
  for (let i = 0; i < L; i++) for (let j = 0; j < S; j++) {
    const a = pt(j, i), b = pt(j + 1, i), c = pt(j + 1, i + 1), d = pt(j, i + 1)
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  for (const i of [0, L]) for (let j = 0; j < S; j++) {
    const a = pt(j, i), b = pt(j + 1, i)
    out.push(0, i / L, 0, ...(i ? b : a), ...(i ? a : b))
  }
  return new Float32Array(out)
}

// Normalise: Z-up (STL) → Y-up, centre on the plate, base at y = 0, largest size = 1
function prepare(pos, zUp) {
  if (zUp) for (let i = 0; i < pos.length; i += 3) { const y = pos[i + 1]; pos[i + 1] = pos[i + 2]; pos[i + 2] = -y }
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]) }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const s = 1 / Math.max(...size, 1e-9)
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2
  for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * s; pos[i + 1] = (pos[i + 1] - min[1]) * s; pos[i + 2] = (pos[i + 2] - cz) * s }
  // flat normals
  const nor = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2]
    const vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    for (let k = 0; k < 3; k++) { nor[i + k * 3] = nx; nor[i + k * 3 + 1] = ny; nor[i + k * 3 + 2] = nz }
  }
  return { pos, nor, height: size[1] * s, heightMM: size[1] }
}

const VS = `
attribute vec3 aPos; attribute vec3 aNor;
uniform mat4 uMVP; uniform mat3 uRot;
varying vec3 vN; varying float vY;
void main() { vN = uRot * aNor; vY = aPos.y; gl_Position = uMVP * vec4(aPos, 1.0); }`
const FS = `
precision mediump float;
varying vec3 vN; varying float vY;
uniform float uCut; uniform float uLayers; uniform float uGhost;
void main() {
  if (uGhost > 0.5) { if (vY <= uCut) discard; gl_FragColor = vec4(0.55, 0.65, 0.9, 0.07); return; }
  if (vY > uCut) discard;
  vec3 n = normalize(vN);
  float diff = max(dot(n, normalize(vec3(0.4, 0.8, 0.6))), 0.0) * 0.75 + max(dot(n, normalize(vec3(-0.6, 0.2, -0.4))), 0.0) * 0.2;
  vec3 base = vec3(0.82, 0.84, 0.88) * (0.28 + diff);
  float l = fract(vY * uLayers);
  base *= 0.9 + 0.1 * smoothstep(0.0, 0.25, l) * smoothstep(1.0, 0.75, l);
  float band = smoothstep(uCut - 0.012, uCut, vY);
  gl_FragColor = vec4(mix(base, vec3(0.42, 0.61, 1.0), band), 1.0);
}`

const mat4mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s } return o }

export default function upload(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const drop = section.querySelector('[data-drop]')
  const input = section.querySelector('[data-file]')
  const pick = section.querySelector('[data-pick]')
  const title = section.querySelector('[data-upload-title]')
  const msg = section.querySelector('[data-upload-msg]')
  const hint = section.querySelector('[data-hint]')
  const meta = section.querySelector('[data-meta]')
  const metaName = section.querySelector('[data-meta-name]')
  const metaTris = section.querySelector('[data-meta-tris]')
  const metaLayer = section.querySelector('[data-meta-layer]')

  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false })
  if (!gl) { hint.textContent = 'WebGL is not available in this browser'; return {} }

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s }
  const prog = gl.createProgram()
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog)
  const loc = (n) => gl.getUniformLocation(prog, n)
  const U = { mvp: loc('uMVP'), rot: loc('uRot'), cut: loc('uCut'), layers: loc('uLayers'), ghost: loc('uGhost') }
  const aPos = gl.getAttribLocation(prog, 'aPos'), aNor = gl.getAttribLocation(prog, 'aNor')
  const bufPos = gl.createBuffer(), bufNor = gl.createBuffer()

  let mesh = null
  let cut = 0, printing = false, yaw = -0.6, pitch = 0.42, w = 0, h = 0

  const load = (m, name, triCount) => {
    mesh = m
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, bufNor); gl.bufferData(gl.ARRAY_BUFFER, m.nor, gl.STATIC_DRAW)
    mesh.count = m.pos.length / 3
    mesh.layers = Math.max(20, Math.min(400, Math.round(m.heightMM / 0.2)))
    cut = reduced ? 1 : 0
    printing = !reduced
    if (name) {
      meta.hidden = false
      metaName.textContent = name
      metaTris.textContent = triCount.toLocaleString('en-IN')
      hint.textContent = `${name} · drag to rotate`
    }
  }

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = r.width; h = r.height
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr))
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  const draw = () => {
    if (!mesh || !w) return
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(prog)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    // rotation: yaw about Y, then pitch about X (column-major)
    const R = new Float32Array([cy, sy * sp, -sy * cp, 0, 0, cp, sp, 0, sy, -cy * sp, cy * cp, 0, 0, 0, 0, 1])
    const T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -mesh.height / 2, 0, 1])
    const aspect = w / h, k = 1.45
    const P = new Float32Array([2 / (k * aspect), 0, 0, 0, 0, 2 / k, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1])
    gl.uniformMatrix4fv(U.mvp, false, mat4mul(P, mat4mul(R, T)))
    gl.uniformMatrix3fv(U.rot, false, new Float32Array([R[0], R[1], R[2], R[4], R[5], R[6], R[8], R[9], R[10]]))
    gl.uniform1f(U.cut, cut * mesh.height)
    gl.uniform1f(U.layers, mesh.layers / Math.max(mesh.height, 1e-6))

    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, bufNor); gl.enableVertexAttribArray(aNor); gl.vertexAttribPointer(aNor, 3, gl.FLOAT, false, 0, 0)

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND)
    gl.uniform1f(U.ghost, 0); gl.drawArrays(gl.TRIANGLES, 0, mesh.count)
    if (cut < 1) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false)
      gl.uniform1f(U.ghost, 1); gl.drawArrays(gl.TRIANGLES, 0, mesh.count)
      gl.depthMask(true)
    }
    metaLayer.textContent = `${Math.round(cut * mesh.layers)} / ${mesh.layers}`
  }

  // ---------- files ----------
  const open = async (file) => {
    const ext = file.name.split('.').pop().toLowerCase()
    if (!['stl', 'obj'].includes(ext)) {
      title.innerHTML = 'Got it.<br>Quote it on Hanzof.'
      msg.textContent = `${ext.toUpperCase()} files need full CAD software to preview. Upload ${file.name} on Hanzof for an engineer-reviewed quote, or drop an STL here to watch it print.`
      return
    }
    hint.textContent = `Reading ${file.name}…`
    try {
      const buf = await file.arrayBuffer()
      let pos = ext === 'stl' ? parseSTL(buf) : parseOBJ(buf)
      let tris = pos.length / 9
      if (!tris) throw new Error('No triangles found')
      if (tris > MAX_TRIS) { // keep the preview responsive on huge meshes
        const step = Math.ceil(tris / MAX_TRIS)
        const keep = new Float32Array(Math.floor(tris / step) * 9)
        for (let i = 0, j = 0; j < keep.length; i += step * 9, j += 9) keep.set(pos.subarray(i, i + 9), j)
        pos = keep
      }
      load(prepare(pos, ext === 'stl'), file.name, tris)
      title.innerHTML = 'Your part,<br>layer by layer.'
      msg.textContent = 'Happy with it? Upload the same file on Hanzof for an engineer-reviewed quote.'
    } catch {
      hint.textContent = `Couldn’t read ${file.name}. Try a binary or ASCII STL, or an OBJ.`
    }
  }

  pick.addEventListener('click', () => input.click())
  input.addEventListener('change', () => { if (input.files[0]) open(input.files[0]) })
  ;['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over') }))
  ;['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over') }))
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) open(f) })

  // ---------- rotate by dragging ----------
  let dragging = false, lx = 0, ly = 0, lastTouch = 0
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return
    yaw += (e.clientX - lx) * 0.01
    pitch = Math.min(1.2, Math.max(0.05, pitch + (e.clientY - ly) * 0.006))
    lx = e.clientX; ly = e.clientY; lastTouch = performance.now()
  })
  const end = () => { dragging = false; lastTouch = performance.now() }
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end)

  resize()
  load(prepare(samplePart(), false), null, 0)
  new ResizeObserver(() => { resize(); draw() }).observe(canvas)

  return {
    frame(now, dt) {
      if (printing) { cut = Math.min(1, cut + dt / 3200); if (cut >= 1) printing = false }
      if (!reduced && !dragging && now - lastTouch > 2500) yaw += dt * 0.0003
      draw()
    },
    resize() { resize(); draw() },
  }
}
