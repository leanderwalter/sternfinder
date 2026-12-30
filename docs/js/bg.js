// Himmelshintergrund per WebGL: Milchstraße (NASA), Dämmerung, Horizontdunst, Boden.
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;
uniform vec2 res;uniform float S,sunAlt,mw,gnd;uniform vec3 R,U,F,up,sun;uniform sampler2D t;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 p=(gl_FragCoord.xy-res*.5)/S;float q=dot(p,p);
  vec3 d=(4.*p.x*R+4.*p.y*U+(4.-q)*F)/(4.+q);
  float s=dot(d,up),h=max(s,0.),day=smoothstep(-14.,3.,sunAlt),hz=pow(1.-h,5.);
  vec3 c=mix(vec3(.014,.022,.055),vec3(.045,.07,.13),hz);
  vec2 uv=vec2(fract(.5-atan(d.y,d.x)/6.2831853),.5+asin(clamp(d.z,-1.,1.))/3.14159265);
  vec3 m=max(texture2D(t,uv).rgb-.07,0.);
  c+=m*vec3(.62,.64,.74)*mw*(1.-day)*(1.-.75*pow(1.-h,8.));
  vec3 dc=mix(vec3(.07,.17,.36),vec3(.26,.40,.56),pow(1.-h,3.));
  c=mix(c,dc,day);
  vec3 sh=normalize(sun-up*dot(sun,up)+1e-5),dh=normalize(d-up*s+1e-5);
  float az=pow(.5+.5*dot(sh,dh),3.),tw=smoothstep(-17.,-5.,sunAlt)*(1.-smoothstep(2.,14.,sunAlt));
  c+=tw*az*(vec3(.75,.34,.12)*exp(-h*9.)+vec3(.30,.13,.22)*exp(-h*3.5)*.6);
  if(gnd>.5&&s<0.){vec3 g=mix(vec3(.018,.036,.040),vec3(.07,.10,.09),day);g+=vec3(.03,.045,.05)*exp(s*14.);c=mix(g,c,.12);}
  c+=(hash(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`;
let gl = null, L = {}, ready = false, cv;
export function initBg(canvas, onload) {
  cv = canvas; gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return false;
  const setup = () => {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const u of ['res', 'S', 'sunAlt', 'mw', 'gnd', 'R', 'U', 'F', 'up', 'sun', 't']) L[u] = gl.getUniformLocation(p, u);
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
    const par = () => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }; par();
    const im = new Image(); im.onload = () => { if (gl.isContextLost()) return; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); onload?.(); }; im.src = 'img/milchstrasse.jpg'; ready = true;
  };
  try { setup(); } catch (e) { console.warn('WebGL', e); gl = null; return false; }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); cv.addEventListener('webglcontextrestored', () => { try { setup(); } catch { ready = false; } onload?.(); });
  return true;
}
/** Vektoren in J2000; S = Pixel je Radiant (CSS-px). Liefert false, wenn WebGL fehlt. */
export function drawBg({ W, H, S, R, U, F, up, sun, sunAlt, mw, ground }) {
  if (!gl || !ready) return false; const k = Math.min(1.5, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k); // weicher Hintergrund: halbe Auflösung genügt
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);
  gl.uniform2f(L.res, w, h); gl.uniform1f(L.S, S * k); gl.uniform1f(L.sunAlt, sunAlt); gl.uniform1f(L.mw, mw); gl.uniform1f(L.gnd, ground ? 1 : 0);
  gl.uniform3fv(L.R, R); gl.uniform3fv(L.U, U); gl.uniform3fv(L.F, F); gl.uniform3fv(L.up, up); gl.uniform3fv(L.sun, sun); gl.uniform1i(L.t, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
}
