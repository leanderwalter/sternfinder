// Baut docs/img/milchstrasse.jpg (2048x1024, J2000, RA 0h in der Mitte, nach links steigend) und docs/img/mond.png.
// Aufruf: node tools/build_images.mjs <Rohdaten: milkyway_2020_4k.exr als mw4k.exr, moon1k.jpg> <cdp-Treiber.mjs>
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
const [src, drv] = process.argv.slice(2), out = new URL('../docs/img/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const b = fs.readFileSync(path.join(src, 'mw4k.exr')), W = 4096, H = 2048; let o = 8; // Kopf überspringen
while (b[o]) { while (b[o++]); while (b[o++]); o += 4 + b.readInt32LE(o); } o++;
const half = h => { const e = h >> 10 & 31, f = h & 1023; return (h & 32768 ? -1 : 1) * (e ? e === 31 ? 65504 : 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * f / 1024); };
const LUT = Float32Array.from({ length: 65536 }, (_, i) => half(i)), w = W / 2, h = H / 2, img = new Float32Array(w * h * 3);
for (let c = 0; c < H / 16; c++) {
  const p = Number(b.readBigUInt64LE(o + c * 8)), y0 = b.readInt32LE(p), n = b.readInt32LE(p + 4), raw = 16 * W * 6;
  let d = b.subarray(p + 8, p + 8 + n);
  if (n < raw) { const t = zlib.inflateSync(d); for (let i = 1; i < t.length; i++) t[i] = t[i - 1] + t[i] - 128 & 255; d = Buffer.alloc(raw); const m = raw + 1 >> 1; for (let i = 0; i < raw; i++) d[i] = i & 1 ? t[m + (i >> 1)] : t[i >> 1]; }
  for (let l = 0; l < 16; l++) for (let k = 0; k < 3; k++) for (let x = 0; x < W; x++) img[((y0 + l >> 1) * w + (x >> 1)) * 3 + 2 - k] += LUT[d.readUInt16LE((l * 3 + k) * W * 2 + x * 2)] / 4;
}
const s = [...img.filter((_, i) => i % 97 === 0)].sort((a, b) => a - b), q = f => s[Math.floor(s.length * f)]; console.log('Quantile', q(.1), q(.5), q(.9), q(.99), q(.999));
const lo = q(.05), hi = q(.997), px = Buffer.alloc(h * (w * 3 + 1));
for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) px[y * (w * 3 + 1) + 1 + x] = 255 * Math.min(1, Math.max(0, (img[y * w * 3 + x] - lo) / (hi - lo)) ** .62);
const crc = zlib.crc32, chunk = (t, d) => { const r = Buffer.alloc(12 + d.length); r.writeUInt32BE(d.length); r.write(t, 4, 'latin1'); d.copy(r, 8); r.writeUInt32BE(crc(r.subarray(4, 8 + d.length)), 8 + d.length); return r; };
const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
const { open } = await import(path.resolve(drv)), br = await open({ port: 9340 });
const run = (data, code) => br.ev(`(async()=>{const i=new Image();i.src=${JSON.stringify(data)};await i.decode();${code}})()`);
const save = (f, u) => { fs.writeFileSync(out + f, Buffer.from(u.split(',')[1], 'base64')); console.log(f, fs.statSync(out + f).size); };
save('milchstrasse.jpg', await run('data:image/png;base64,' + png.toString('base64'), `const c=document.createElement('canvas');c.width=${w};c.height=${h};c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/jpeg',.82)`));
save('mond.png', await run('data:image/jpeg;base64,' + fs.readFileSync(path.join(src, 'moon1k.jpg')).toString('base64'), `const S=256,a=document.createElement('canvas');a.width=i.width;a.height=i.height;const g=a.getContext('2d');g.drawImage(i,0,0);const D=g.getImageData(0,0,a.width,a.height).data,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),I=x.createImageData(S,S);
for(let v=0;v<S;v++)for(let u=0;u<S;u++){const X=(u+.5)/S*2-1,Y=1-(v+.5)/S*2,r=X*X+Y*Y;if(r>1)continue;const Z=Math.sqrt(1-r),lat=Math.asin(Y),lon=Math.atan2(X,Z),sx=Math.floor((lon/6.28318530718+.5)*a.width)%a.width,sy=Math.min(a.height-1,Math.floor((.5-lat/Math.PI)*a.height)),k=(sy*a.width+sx)*4,j=(v*S+u)*4;for(let q=0;q<3;q++)I.data[j+q]=Math.min(255,D[k+q]*.92);I.data[j+3]=255*Math.min(1,(1-Math.sqrt(r))*S/2)}x.putImageData(I,0,0);return c.toDataURL('image/png')`));
br.close();
