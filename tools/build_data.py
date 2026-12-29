#!/usr/bin/env python3
"""Baut data/ aus den Rohdaten. Aufruf: python3 -I tools/build_data.py <Ordner mit Downloads>
Quellen: HYG v4.1 (hygdata_v41.csv), d3-celestial (constellations*.json), IAU-CSN.txt, WMM_2025.COF"""
import csv, json, math, os, sys
from array import array
src = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'data')
p = lambda f: os.path.join(src, f)

iau = {}; iau_hd = {}
for l in open(p('IAU-CSN.txt'), encoding='utf-8'):
    if l[0] in '#$' or not l.strip(): continue
    name = l[18:36].strip(); t = l[36:].split()
    # letzte Spalten vor dem Datum: ... HIP HD RA Dec Datum
    i = next((k for k, x in enumerate(t) if len(x) == 10 and x[4] == '-' and x[7] == '-'), None)
    if i and t[i-4].isdigit(): iau.setdefault(int(t[i-4]), name)
    if i and t[i-3].isdigit(): iau_hd.setdefault(int(t[i-3]), name)

gj = json.load(open(p('constellations.json'), encoding='utf-8'))['features']
FIX = {'Hyi': 'Kleine Wasserschlange', 'Hya': 'Wasserschlange', 'Ind': 'Indianer', 'Car': 'Kiel des Schiffs'}
cons = {}
for f in gj:
    q = f['properties']; i = f['id']
    if i in cons: continue
    GEN = {'Cru': 'Crucis'}
    cons[i] = dict(id=i, de=FIX.get(i, q['de'].replace('\u2005', ' ')), la=q['la'].replace('\u2005', ' '),
                   gen=GEN.get(i, q['gen'].replace('\u2005', ' ')), rank=int(q['rank']), lines=[])
for f in json.load(open(p('constellations.lines.json')))['features']:
    cons[f['id']]['lines'] += [[[round(a % 360, 3), round(b, 3)] for a, b in l] for l in f['geometry']['coordinates']]
order = sorted(cons)
ix = {c: n for n, c in enumerate(order)}

GR = dict(Alp='α', Bet='β', Gam='γ', Del='δ', Eps='ε', Zet='ζ', Eta='η', The='θ', Iot='ι', Kap='κ', Lam='λ', Mu='μ', Nu='ν',
          Xi='ξ', Omi='ο', Pi='π', Rho='ρ', Sig='σ', Tau='τ', Ups='υ', Phi='φ', Chi='χ', Psi='ψ', Ome='ω')
SUP = str.maketrans('0123456789', '⁰¹²³⁴⁵⁶⁷⁸⁹')
rows = [r for r in csv.DictReader(open(p('hygdata_v41.csv'), encoding='utf-8')) if r['id'] != '0' and r['con'] in ix]
rows.sort(key=lambda r: float(r['mag']))
A = {k: array(t) for k, t in dict(ra='f', dec='f', ly='f', hip='I', hd='I', pmra='h', pmdec='h', mag='h', ci='h', con='B', sp='B').items()}
cl = lambda v: max(-32767, min(32767, int(round(v))))
names = {}; used = set()
for n, r in enumerate(rows):
    f = lambda k: float(r[k] or 0)
    A['ra'].append(f('ra') * 15); A['dec'].append(f('dec'))
    d = f('dist'); A['ly'].append(d * 3.26156 if 0 < d < 100000 else 0)
    A['hip'].append(int(r['hip'] or 0)); A['hd'].append(int(r['hd'] or 0))
    A['pmra'].append(cl(f('pmra'))); A['pmdec'].append(cl(f('pmdec')))
    A['mag'].append(cl(f('mag') * 100)); A['ci'].append(cl(f('ci') * 1000) if r['ci'] else 32767)
    A['con'].append(ix[r['con']]); A['sp'].append(ord(r['spect'][0]) if r['spect'] and r['spect'][0].isascii() else 0)
    h = int(r['hip'] or 0); official = iau.get(h) if h else iau_hd.get(int(r['hd'] or 0))
    if official in used: official = None
    if official: used.add(official)
    prop = official or r['proper']
    by = ''
    if r['bayer']:
        b, _, s = r['bayer'].partition('-'); by = GR.get(b, b) + s.translate(SUP)
    if prop or by or r['flam']: names[n] = [prop, 1 if official else 0, by, r['flam']]
N = len(rows)
with open(os.path.join(out, 'stars.bin'), 'wb') as fh:
    array('I', [N]).tofile(fh)
    for k in A: A[k].tofile(fh)
W = []
for l in open(p('WMM_2025.COF')).read().splitlines()[1:]:
    t = l.split()
    if len(t) == 6: W.append([int(t[0]), int(t[1])] + [float(x) for x in t[2:]])
# Schwerpunkt der Figur (für Höhe/Sichtbarkeit) und hellster Stern
for c in order:
    v = [0, 0, 0]
    for l in cons[c]['lines']:
        for a, d in l:
            a, d = math.radians(a), math.radians(d)
            v[0] += math.cos(d) * math.cos(a); v[1] += math.cos(d) * math.sin(a); v[2] += math.sin(d)
    cons[c]['c'] = [round(math.degrees(math.atan2(v[1], v[0])) % 360, 2), round(math.degrees(math.atan2(v[2], math.hypot(v[0], v[1]))), 2)]
    cons[c]['top'] = next(n for n, r in enumerate(rows) if r['con'] == c)
dump = lambda o, f: json.dump(o, open(os.path.join(out, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
dump([cons[c] for c in order], 'constellations.json'); dump(names, 'names.json'); dump(W, 'wmm2025.json')
print(N, 'Sterne', len(names), 'Namen', len(used), 'IAU von', len(iau), len(order), 'Sternbilder', len(W), 'WMM')
print({c: cons[c]['c'] for c in ('Ori', 'Dra', 'UMa', 'Ser')}, names[0], names[5])
