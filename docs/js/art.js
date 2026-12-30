// Sternbild-Figuren (Tiere, Gestalten) als durchscheinende Ebene per WebGL, auch über dem Kamerabild.
const VS = `attribute vec3 p;attribute vec2 a;uniform vec3 R,U,F,up,ab;uniform vec2 res;uniform float S,cam;varying vec2 t;varying float z,h;
void main(){t=a;vec3 d=normalize(p+ab);h=dot(d,up);
  if(h>-.05&&h<.9995){float g=degrees(asin(h)),r=radians(max(0.,1.02/tan(radians(g+10.3/(g+5.11)))/60.));d=normalize(d*cos(r)+normalize(up-h*d)*sin(r));}
  z=dot(d,F);float w=cam>.5?z:(1.+z)*.5;gl_Position=vec4(dot(d,R)*S*2./res.x,dot(d,U)*S*2./res.y,0.,w);}`;
const FS = `precision highp float;varying vec2 t;varying float z,h;uniform sampler2D s;uniform float A,hot,cam,B;
void main(){if(z<(cam>.5?.05:-.6))discard;float l=max(texture2D(s,t).r-.035,0.)*1.5;
  vec3 c=cam>.5?vec3(mix(.72,1.,clamp(l*1.4+hot*.2,0.,1.))):mix(vec3(.30,.50,.95),vec3(.90,.96,1.),clamp(l*.9+hot*.25,0.,1.));
  float o=A*(h<0.?(cam>.5?.8:.5):1.);
  float body=smoothstep(.0,.16,l);
  if(cam>.5){ // heller Körper, dunkler Saum und dunkle Zeichenlinien: so hebt sich die Figur von weißen wie von schwarzen Wänden ab
    float m=smoothstep(.03,.3,max(texture2D(s,t,2.+B).r,texture2D(s,t,3.2+B).r)),a=o*body*(.46+.5*l),k=o*.72*m*(1.-body)*smoothstep(0.,.04,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
    gl_FragColor=vec4(c*a,a+k*(1.-a));return;}
  float a=o*l;gl_FragColor=vec4(c*a,a*.35);}`;
const N = 12, SAME = { Pup: 'Car', Vel: 'Car', Ser: 'Oph' }; // Schiff Argo und Schlangenträger sind je eine gemeinsame Figur
let gl = null, cv, L = {}, figs = [], ready = false, prog, pack = null, lost = false, redraw = () => {};
export async function initArt(canvas, onload) {
  cv = canvas; redraw = onload; gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' }); if (!gl) return;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; ready = false; }); cv.addEventListener('webglcontextrestored', () => { lost = false; setup(); });
  const [meta, bin] = await Promise.all([fetch('data/figures.json').then(r => r.json()), fetch('data/figures.bin').then(r => { if (!r.ok) throw new Error('figures ' + r.status); return r.arrayBuffer(); })]);
  pack = { meta, bin }; if (!lost) await setup();
}
// Manche Safari-Fassungen können WebP nur über <img> entpacken
async function decode(blob) {
  try { return await createImageBitmap(blob); } catch { const i = new Image(), u = URL.createObjectURL(blob); try { i.src = u; await i.decode(); return i; } finally { URL.revokeObjectURL(u); } }
}
async function setup() {
  if (!pack) return;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'a'); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
  for (const u of ['R', 'U', 'F', 'up', 'ab', 'res', 'S', 'cam', 's', 'A', 'hot', 'B']) L[u] = gl.getUniformLocation(prog, u);
  const idx = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; idx.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
  const list = [];
  for (const { id, off, len, m } of pack.meta) {
    const at = (u, v) => { const d = [0, 1, 2].map(k => m[k * 3] * u + m[k * 3 + 1] * v + m[k * 3 + 2]), n = Math.hypot(...d); return d.map(x => x / n); }, p = [];
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) p.push(...at(x / N, y / N), x / N, y / N);
    const c = at(.5, .5), e = at(.6, .5), su = Math.hypot(...c.map((x, i) => x - e[i])) * 10; let rad = 0; for (let i = 0; i < p.length; i += 5) rad = Math.max(rad, Math.acos(Math.min(1, p[i] * c[0] + p[i + 1] * c[1] + p[i + 2] * c[2])));
    let im; try { im = await decode(new Blob([new Uint8Array(pack.bin, off, len)], { type: 'image/webp' })); } catch (e) { console.warn('Figur', id, e); continue; } if (lost) return; // eine kaputte Figur darf nicht alle ausblenden
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, im); const px = im.width; im.close?.();
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    list.push({ id, b, tx, c, rad, texel: su / px, hot: figs.find(f => f.id === id)?.hot || 0 });
  }
  figs = list; ready = true; redraw();
}
/** Vektoren in J2000 wie bei drawBg. hot = Kürzel der hervorgehobenen Sternbilder. Dunkelt bei Kamera auch das Bild dahinter ab.
 * Liefert 0, wenn nichts gezeichnet wurde, sonst 1, und 2, solange noch überblendet wird. */
export function drawArt({ W, H, S, R, U, F, up, ab, fov, cam, on, hot }) {
  if (!gl || !ready) return 0; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);   const near = Math.max(0, Math.min(1, (fov - 5) / 15)); const v = cam && on && near ? .24 : 0; gl.clearColor(0, 0, 0, v); gl.clear(gl.COLOR_BUFFER_BIT); if (!on || !near) return 0; // stark herangezoomt stören die Figuren
  for (const [n, x] of Object.entries({ R, U, F, up, ab })) gl.uniform3fv(L[n], x); gl.uniform2f(L.res, W, H); gl.uniform1f(L.S, S); gl.uniform1f(L.cam, cam ? 1 : 0); gl.uniform1i(L.s, 0);
  const reach = Math.min(Math.PI, fov * Math.PI / 360 * 1.25); let moving = false;
  for (const f of figs) {
    const goal = hot.some(h => (SAME[h] || h) === f.id) ? 1 : 0, d = goal - f.hot; if (Math.abs(d) > .02) { f.hot += d * .16; moving = true; } else f.hot = goal;
    if (Math.acos(Math.max(-1, Math.min(1, f.c[0] * F[0] + f.c[1] * F[1] + f.c[2] * F[2]))) > reach + f.rad) continue;
    gl.uniform1f(L.A, near * (cam ? .7 + .3 * f.hot : .62 + .36 * f.hot)); gl.uniform1f(L.hot, f.hot); gl.uniform1f(L.B, Math.max(0, Math.log2(S * k * f.texel))); /* Saum bleibt beim Heranzoomen gleich breit zur Figur */ gl.bindBuffer(gl.ARRAY_BUFFER, f.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindTexture(gl.TEXTURE_2D, f.tx); gl.drawElements(gl.TRIANGLES, N * N * 6, gl.UNSIGNED_SHORT, 0);
  }
  return moving ? 2 : 1;
}
