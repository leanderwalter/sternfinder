#!/usr/bin/env python3
"""Baut docs/data/deep/ (Sternkacheln) und docs/data/dso.json.
Aufruf: python3 -I tools/build_deep.py <Ordner mit athyg1.gz athyg2.gz NGC.csv addendum.csv>
Quellen: ATHYG v3.2 (Tycho-2 + Gaia DR3 + HYG), OpenNGC. Kachel: 6 Byte je Stern, nach Helligkeit sortiert:
u16 RA-Anteil, u16 Dec-Anteil, u8 (mag-4)*20, u8 (B-V+0,5)*80 (255 = unbekannt)"""
import csv, gzip, io, itertools, json, math, os, struct, sys, time
src = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'data')
os.makedirs(os.path.join(out, 'deep'), exist_ok=True)
BAND = 10
ncols = lambda b: max(3, round(36 * math.cos(math.radians(-90 + BAND * (b + .5)))))
YR = (2027.0 - 2000.0)   # Eigenbewegung gleich eingerechnet
def rows():
    fh = [io.TextIOWrapper(gzip.open(os.path.join(src, f)), encoding='utf-8') for f in ('athyg1.gz', 'athyg2.gz')]
    return csv.DictReader(itertools.chain(*fh))
tiles = {}; n = 0; skip = 0
for r in rows():
    if r['hyg'] or not r['mag']: skip += 1; continue      # HYG-Sterne liegen schon in stars.bin
    m = float(r['mag'])
    if m > 14.5: continue
    d0 = float(r['dec']); a = float(r['ra']) * 15; c = max(.01, math.cos(math.radians(d0)))
    a = (a + float(r['pm_ra'] or 0) * YR / 3.6e6 / c) % 360; d = max(-90, min(89.99999, d0 + float(r['pm_dec'] or 0) * YR / 3.6e6))
    b = int((d + 90) // BAND); k = ncols(b); w = 360 / k; t = min(k - 1, int(a // w))
    ci = 255 if not r['ci'] else max(0, min(254, round((float(r['ci']) + .5) * 80)))
    tiles.setdefault((b, t), []).append((max(0, min(255, round((m - 4) * 20))), min(65535, int((a - t * w) / w * 65536)), min(65535, int((d + 90 - b * BAND) / BAND * 65536)), ci)); n += 1
for (b, t), l in tiles.items():
    l.sort()
    with open(os.path.join(out, 'deep', f'{b}-{t}.bin'), 'wb') as fh: fh.write(b''.join(struct.pack('<HHBB', x, y, m, ci) for m, x, y, ci in l))
print(n, 'Sterne', len(tiles), 'Kacheln', skip, 'übersprungen', max(map(len, tiles.values())), 'max/Kachel', sum(ncols(b) for b in range(18)))

DE = {'M31': 'Andromedagalaxie', 'M33': 'Dreiecksgalaxie', 'M42': 'Orionnebel', 'M43': 'De-Mairans-Nebel', 'M45': 'Plejaden (Siebengestirn)', 'M44': 'Krippe (Praesepe)', 'M1': 'Krebsnebel', 'M8': 'Lagunennebel', 'M20': 'Trifidnebel',
  'M16': 'Adlernebel', 'M17': 'Omeganebel', 'M13': 'Herkuleshaufen', 'M27': 'Hantelnebel', 'M57': 'Ringnebel', 'M51': 'Whirlpool-Galaxie', 'M81': 'Bodes Galaxie', 'M82': 'Zigarrengalaxie', 'M97': 'Eulennebel', 'M101': 'Feuerradgalaxie',
  'M104': 'Sombrerogalaxie', 'M64': 'Schwarzaugengalaxie', 'M63': 'Sonnenblumengalaxie', 'M83': 'Südliche Feuerradgalaxie', 'M11': 'Wildentenhaufen', 'M6': 'Schmetterlingshaufen', 'M7': 'Ptolemäus-Haufen', 'M76': 'Kleiner Hantelnebel', 'M24': 'Kleine Sagittariuswolke', 'M87': 'Virgo A',
  'NGC7000': 'Nordamerikanebel', 'IC5070': 'Pelikannebel', 'NGC2238': 'Rosettennebel', 'NGC869': 'h Persei (Doppelhaufen)', 'NGC884': 'χ Persei (Doppelhaufen)', 'NGC1499': 'Kaliforniennebel', 'NGC2024': 'Flammennebel', 'B33': 'Pferdekopfnebel', 'NGC2264': 'Weihnachtsbaum-Haufen',
  'NGC2392': 'Eskimonebel', 'NGC3372': 'Carinanebel', 'NGC2070': 'Tarantelnebel', 'NGC292': 'Kleine Magellansche Wolke', 'ESO56-115': 'Große Magellansche Wolke', 'NGC5139': 'Omega Centauri', 'NGC104': '47 Tucanae', 'NGC5128': 'Centaurus A', 'NGC253': 'Sculptor-Galaxie',
  'NGC4565': 'Nadelgalaxie', 'NGC4631': 'Walgalaxie', 'NGC4038': 'Antennengalaxien', 'NGC4755': 'Schmuckkästchen', 'NGC6543': 'Katzenaugennebel', 'NGC6826': 'Blinkender Planetarischer Nebel', 'NGC6888': 'Mondsichelnebel', 'NGC6946': 'Feuerwerksgalaxie', 'NGC6960': 'Cirrusnebel (West)', 'NGC6992': 'Cirrusnebel (Ost)',
  'NGC7009': 'Saturnnebel', 'NGC7023': 'Irisnebel', 'NGC7293': 'Helixnebel', 'NGC7635': 'Blasennebel', 'NGC7662': 'Blauer Schneeball', 'NGC457': 'Eulenhaufen', 'NGC3242': 'Jupiters Geist', 'IC405': 'Flammender Stern', 'IC443': 'Quallennebel', 'IC434': 'Nebel hinter dem Pferdekopf', 'IC5146': 'Kokonnebel', 'NGC1977': 'Running-Man-Nebel', 'NGC1909': 'Hexenkopfnebel',
  'Mel111': 'Coma-Berenices-Haufen', 'C41': 'Hyaden', 'C99': 'Kohlensack', 'Cl399': 'Kleiderbügel', 'NGC2174': 'Affenkopfnebel', 'NGC6822': 'Barnards Galaxie', 'NGC3115': 'Spindelgalaxie', 'NGC6302': 'Schmetterlingsnebel', 'NGC2736': 'Bleistiftnebel', 'NGC2537': 'Bärentatzen-Galaxie', 'NGC4435': 'Augen-Galaxien', 'NGC2685': 'Helixgalaxie', 'NGC6357': 'Hummernebel', 'NGC3766': 'Perlenhaufen', 'NGC3532': 'Wunschbrunnenhaufen', 'NGC2261': 'Hubbles Veränderlicher Nebel', 'NGC1435': 'Merope-Nebel'}
TY = {'G': 'g', 'GGroup': 'g', 'GPair': 'g', 'GTrpl': 'g', 'OCl': 'o', '*Ass': 'o', 'GCl': 'k', 'PN': 'p', 'Cl+N': 'n', 'Neb': 'n', 'HII': 'n', 'RfN': 'r', 'SNR': 's', 'EmN': 'n', 'DrkN': 'd'}
import re
sx = lambda s: (lambda p: (-1 if s[0] == '-' else 1) * (abs(float(p[0])) + float(p[1]) / 60 + float(p[2]) / 3600))(s.split(':'))
f = lambda x: float(x) if x else None
ds = []
for fn in ('NGC.csv', 'addendum.csv'):
    for x in csv.DictReader(open(os.path.join(src, fn), encoding='utf-8'), delimiter=';'):
        if x['Type'] not in TY or not x['RA']: continue
        v = f(x['V-Mag']); b = f(x['B-Mag']); m = v if v is not None else (b - .8 if b is not None else None)
        nm = re.sub(r'^([A-Za-z]+)0*(\d)', r'\1\2', x['Name']); mes = 'M' + x['M'].lstrip('0') if x['M'] else 'M102' if nm == 'NGC5866' else ''
        if not (mes or x['Common names'] or (m is not None and m <= 11.5)): continue
        de = DE.get(mes) or DE.get(nm) or ''
        ds.append([mes or nm, nm if mes else '', de, x['Common names'].split(',')[0] if x['Common names'] else '', TY[x['Type']], round(sx(x['RA']) * 15, 4), round(sx(x['Dec']), 4), m and round(m, 1), f(x['MajAx']), f(x['MinAx']), f(x['PosAng'])])
for l in ds:
    if l[0] == 'M45': l[7] = l[7] or 1.2; l[8] = l[8] or 110
    if l[0] == 'M24': l[7] = l[7] or 4.6
have = {l[0] for l in ds}; print(len(ds), 'Objekte; Messier fehlen:', [i for i in range(1, 111) if f'M{i}' not in have], 'DE ohne Treffer:', [k for k in DE if k not in have and k not in {l[1] for l in ds}])
ds.sort(key=lambda l: (l[7] if l[7] is not None else 20))
DE2 = {'IC4703': 'Adlernebel', 'HCG92': 'Stephans Quintett', 'NGC4039': 'Antennen-Galaxien', 'NGC6995': 'Östlicher Schleiernebel', 'IC2602': 'Südliche Plejaden'}
MAG2 = {'C41': 0.5, 'Mel111': 1.8, 'NGC4755': 4.2}  # fehlen in OpenNGC, Literaturwerte
for x in ds:
    x[2] = DE2.get(x[0], x[2]); x[7] = MAG2.get(x[0]) if x[7] is None else x[7]
MAG3 = {'IC2602': 1.9, 'NGC5139': 3.9, 'M10': 6.6, 'M8': 4.6, 'NGC253': 7.2}  # OpenNGC-Werte falsch oder leer, Literaturwerte
ds = [x for x in ds if x[0] != 'C14']  # doppelt mit h und chi Persei
for x in ds:
    x[7] = MAG3.get(x[0], x[7]); x[1] = 'C14' if x[0] == 'NGC869' else x[1]
ds.sort(key=lambda l: (l[7] if l[7] is not None else 20))
json.dump(ds, open(os.path.join(out, 'dso.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
