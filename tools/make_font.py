#!/usr/bin/env python3
"""Собирает css/font.css (woff2 в data:URI) из пиксельных знаков js/font.js."""
import re, sys, base64, io, os
from collections import defaultdict
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, 'js/font.js'), encoding='utf8').read()
body = re.search(r'const SRC = `\n(.*?)`;', src, re.S).group(1).replace('\\\\', '\\')
PX = 100
glyphs = {}
for block in body.split('\n\n'):
    lines = block.strip().split('\n')
    if not lines[0]: continue
    head = lines[0].split(' ')
    top = int(head[0][1:]); chars = head[1:]
    cols = [[t for t in l.split(' ') if t] for l in lines[1:]]
    for i, ch in enumerate(chars):
        glyphs[ch] = (top, [c[i] for c in cols])
alias = dict(re.findall(r"([A-Za-z]):'(.)'", re.search(r'const ALIAS = \{(.*?)\};', src).group(1)))
for a, b in alias.items(): glyphs[a] = glyphs[b]
for a, b in {'„':'"','“':'"','”':'"','’':"'",'−':'–','·':'•'}.items(): glyphs[a] = glyphs[b]

def contours(top, rows):
    filled = set()
    for r, row in enumerate(rows):
        for c, v in enumerate(row):
            if v == '#': filled.add((c, 9 - (top + r) - 1))   # y вверх, базовая линия = 0
    edges = set()
    for x, y in filled:
        for e in (((x,y),(x,y+1)), ((x,y+1),(x+1,y+1)), ((x+1,y+1),(x+1,y)), ((x+1,y),(x,y))):
            if (e[1], e[0]) in edges: edges.discard((e[1], e[0]))
            else: edges.add(e)
    nxt = defaultdict(list)
    for a, b in edges: nxt[a].append(b)
    out = []
    while nxt:
        start = next(iter(nxt)); cur = start; prev = None; path = [start]
        while True:
            opts = nxt[cur]
            if len(opts) > 1 and prev:
                d = (cur[0]-prev[0], cur[1]-prev[1]); right = (d[1], -d[0])
                pick = next((o for o in opts if (o[0]-cur[0], o[1]-cur[1]) == right), opts[0])
            else: pick = opts[0]
            opts.remove(pick)
            if not opts: del nxt[cur]
            prev, cur = cur, pick
            if cur == start: break
            path.append(cur)
        n = len(path)
        simp = [p for i, p in enumerate(path)
                if (path[i-1][0]-p[0])*(path[(i+1)%n][1]-p[1]) != (path[i-1][1]-p[1])*(path[(i+1)%n][0]-p[0])]
        out.append(simp)
    return out

names = {'.notdef': None, 'space': ' ', 'nbsp': '\u00a0'}
for ch in glyphs: names['u%04X' % ord(ch)] = ch
order = list(names)
glyf, metrics, cmap = {}, {}, {}
for n, ch in names.items():
    pen = TTGlyphPen(None)
    if ch in glyphs:
        top, rows = glyphs[ch]
        for c in contours(top, rows):
            pen.moveTo((c[0][0]*PX, c[0][1]*PX))
            for p in c[1:]: pen.lineTo((p[0]*PX, p[1]*PX))
            pen.closePath()
        adv = (len(rows[0]) + 1) * PX
    else: adv = 4 * PX
    glyf[n] = pen.glyph(); metrics[n] = (adv, 0)
    if ch: cmap[ord(ch)] = n
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyf)
glyfT = fb.font['glyf']
fb.setupHorizontalMetrics({n: (metrics[n][0], glyfT[n].xMin if glyfT[n].numberOfContours else 0) for n in order})
fb.setupHorizontalHeader(ascent=900, descent=-200)
fb.setupNameTable({'familyName': 'Versta Pixel', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=900, usWinDescent=200, sxHeight=500, sCapHeight=700)
fb.setupPost()
buf = io.BytesIO(); fb.font.flavor = 'woff2'; fb.save(buf)
b64 = base64.b64encode(buf.getvalue()).decode()
open(os.path.join(ROOT, 'css/font.css'), 'w').write(
    '/* Собрано tools/make_font.py из js/font.js. 1 пиксель шрифта = font-size / 10. */\n'
    "@font-face{font-family:'Versta Pixel';src:url(data:font/woff2;base64,%s) format('woff2');font-display:block}\n" % b64)
print('glyphs', len(order), 'woff2 bytes', len(buf.getvalue()))
