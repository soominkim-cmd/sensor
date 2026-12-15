"""Clean, layered line work for the H04 drawing parts.

Layers per part (crop coordinates):
  fill – silhouette area (x-ray fill)
  o    – outline (silhouette contour)
  m    – main structure lines (long, strong)
  i    – inner structure lines
  h    – limited mesh (only where the zone allows it)
"""
import cv2, numpy as np, json, math
from skimage.morphology import skeletonize

meta = json.load(open('out/meta.json'))
N8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a = np.array(pts, float)
    s, e = a[0], a[-1]
    d = e - s
    n = math.hypot(*d)
    dist = np.hypot(*(a - s).T) if n == 0 else np.abs(d[0] * (a[:, 1] - s[1]) - d[1] * (a[:, 0] - s[0])) / n
    i = int(np.argmax(dist))
    if dist[i] > eps:
        return rdp(pts[: i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


def smooth(P, k=7, closed=False):
    if len(P) <= k:
        return P
    ker = np.ones(k) / k
    if closed:
        Q = np.vstack([P[-k:], P, P[:k]])
        return np.vstack([np.convolve(Q[:, 0], ker, 'same'), np.convolve(Q[:, 1], ker, 'same')]).T[k:-k]
    pad = k // 2
    Q = np.vstack([np.repeat(P[:1], pad, 0), P, np.repeat(P[-1:], pad, 0)])
    sm = np.vstack([np.convolve(Q[:, 0], ker, 'valid'), np.convolve(Q[:, 1], ker, 'valid')]).T
    sm[0] = P[0]
    sm[-1] = P[-1]
    return sm


def to_d(s, closed=False):
    if len(s) < 2:
        return ''
    if len(s) == 2:
        return f'M{s[0][0]:.1f} {s[0][1]:.1f}L{s[1][0]:.1f} {s[1][1]:.1f}'
    d = f'M{s[0][0]:.1f} {s[0][1]:.1f}'
    for i in range(1, len(s) - 1):
        mx = (s[i][0] + s[i + 1][0]) / 2
        my = (s[i][1] + s[i + 1][1]) / 2
        d += f'Q{s[i][0]:.1f} {s[i][1]:.1f} {mx:.1f} {my:.1f}'
    d += f'L{s[-1][0]:.1f} {s[-1][1]:.1f}'
    return d + ('Z' if closed else '')


def skeleton_paths(alpha, up=3):
    A = cv2.resize(alpha, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC)
    A = cv2.GaussianBlur(A, (3, 3), 0)
    sk = skeletonize(A > 70)
    ys, xs = np.nonzero(sk)
    S = set(zip(ys.tolist(), xs.tolist()))
    nb = lambda p: [(p[0] + dy, p[1] + dx) for dy, dx in N8 if (p[0] + dy, p[1] + dx) in S]
    nodes = {p for p in S if len(nb(p)) != 2}
    seen = set()
    out = []

    def walk(p, q):
        line = [p, q]
        prev, cur = p, q
        while cur not in nodes:
            nx = [r for r in nb(cur) if r != prev and frozenset((cur, r)) not in seen]
            if not nx:
                break
            seen.add(frozenset((cur, nx[0])))
            prev, cur = cur, nx[0]
            line.append(cur)
        return line

    for src in (nodes, S):
        for p in list(src):
            for q in nb(p):
                e = frozenset((p, q))
                if e in seen:
                    continue
                seen.add(e)
                out.append(walk(p, q))
    res = []
    for pl in out:
        P = np.array([(x / up, y / up) for y, x in pl], float)
        L = float(np.sum(np.hypot(*np.diff(P, axis=0).T))) if len(P) > 1 else 0
        I = float(np.mean([alpha[min(int(y), alpha.shape[0] - 1), min(int(x), alpha.shape[1] - 1)] for x, y in P[::2]]))
        res.append((P, L, I))
    return res


def contour_paths(mask, eps=0.6):
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    ds = []
    for c in cs:
        if cv2.contourArea(c) < 400:
            continue
        P = c[:, 0, :].astype(float)
        P = smooth(P, 9, closed=True)
        s = rdp([tuple(p) for p in P] + [tuple(P[0])], eps)
        ds.append(to_d(s[:-1], closed=True))
    return ''.join(ds)


def clipped_outline(sil, pm, x0, y0, w, h):
    cs, _ = cv2.findContours(sil, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    inside = cv2.erode(pm, np.ones((3, 3), np.uint8))
    ds = []
    for c in cs:
        if cv2.contourArea(c) < 400:
            continue
        P = smooth(c[:, 0, :].astype(float), 9, closed=True)
        keep = [inside[min(int(y), inside.shape[0] - 1), min(int(x), inside.shape[1] - 1)] > 0 for x, y in P]
        run = []
        for p, k in zip(P, keep + [False]):
            if k:
                run.append((p[0] - x0, p[1] - y0))
            elif run:
                if len(run) > 6:
                    ds.append(to_d(rdp(run, 0.6)))
                run = []
        if run and len(run) > 6:
            ds.append(to_d(rdp(run, 0.6)))
    return ''.join(ds)


# zone rules: min lengths for main / inner / mesh, and whether mesh is kept
ZONES = {
    'dense': dict(main=12, inner=14, mesh=8, mesh_i=40, keep_mesh=True, mi=130, ii=70),
    'mid': dict(main=28, inner=30, mesh=14, mesh_i=50, keep_mesh=True, mi=140, ii=85),
    'low': dict(main=40, inner=30, mesh=9999, mesh_i=255, keep_mesh=False, mi=140, ii=85),
}


def build(name, src, sil, zone_of, extra=None, erase=None, outline_on=True):
    m = meta[name]
    x0, y0, w, h = m['x'], m['y'], m['w'], m['h']
    pm = cv2.imread(f'out/mask-{name}.png', 0)
    alpha = cv2.imread(src, 0)
    a = cv2.bitwise_and(alpha, pm)
    if erase is not None:
        a = cv2.bitwise_and(a, cv2.bitwise_not(erase))
    crop = a[y0:y0 + h, x0:x0 + w]
    S = cv2.bitwise_and(sil, cv2.dilate(pm, np.ones((5, 5), np.uint8)))
    Sc = S[y0:y0 + h, x0:x0 + w]
    outline = clipped_outline(sil, pm, x0, y0, w, h) if outline_on else ''
    # distance to the outline, to drop traced lines that only duplicate it
    edge = np.zeros_like(Sc)
    cs, _ = cv2.findContours(Sc, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(edge, cs, -1, 255, 1)
    dist = cv2.distanceTransform(cv2.bitwise_not(edge), cv2.DIST_L2, 3)
    layers = {'m': [], 'i': [], 'h': []}
    for P, L, I in skeleton_paths(crop):
        if len(P) < 3:
            continue
        cx, cy = P[len(P) // 2]
        z = ZONES[zone_of(cx + x0, cy + y0)]
        near = np.mean([dist[min(int(y), h - 1), min(int(x), w - 1)] < 3.5 for x, y in P])
        if outline_on and near > 0.7:
            continue
        if I > z['mi'] and L >= z['main']:
            role = 'm'
        elif I > z['ii'] and L >= z['inner']:
            role = 'i'
        elif z['keep_mesh'] and L >= z['mesh'] and I > z['mesh_i']:
            role = 'h'
        else:
            continue
        Ps = smooth(P, 7)
        layers[role].append(to_d(rdp([tuple(p) for p in Ps], 0.22)))
    fill = contour_paths(Sc) if (outline_on or name == 'd-hand') else ''
    res = {'fill': fill, 'o': outline, 'm': ''.join(layers['m']), 'i': ''.join(layers['i']), 'h': ''.join(layers['h'])}
    if extra:
        for k, v in extra(x0, y0).items():
            res[k] += v
    print(name, {k: len(v) // 1000 for k, v in res.items()})
    return res


# ---------------------------------------------------------------- desktop
dsil = cv2.imread('desk-sil.png', 0)
msil = cv2.imread('mobile-sil.png', 0)
W = (615, 225)


def desk_zone(x, y):
    if y > 1000:
        return 'low'
    if (x - 1375) ** 2 + (y - 970) ** 2 < 125 ** 2 or (x - 1185) ** 2 + (y - 295) ** 2 < 105 ** 2:
        return 'dense'
    if x > 672:
        return 'mid'
    return 'dense'


# clean wrist: circular joint -> short neck -> cylindrical module -> palm base
WR = np.zeros(dsil.shape, np.uint8)
cv2.fillPoly(WR, [np.array([(430, 140), (495, 140), (495, 395), (430, 395)], np.int32)], 255)
cv2.fillPoly(WR, [np.array([(492, 160), (735, 160), (735, 405), (680, 405), (680, 505), (668, 540), (560, 540), (545, 505), (545, 405), (492, 405)], np.int32)], 255)


def ell(cx, cy, rx, ry, a0=0, a1=360, n=48):
    pts = []
    for i in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((cx + rx * math.cos(t), cy + ry * math.sin(t)))
    return pts


def wrist_lines(x0, y0):
    T = lambda pts: [(x - x0, y - y0) for x, y in pts]
    def D(pts, closed=False):
        P = T(pts)
        if len(P) <= 6:
            return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in P) + ('Z' if closed else '')
        return to_d(P, closed)
    o, m, i, h = [], [], [], []
    cx, cy = W
    # joint drum (face on), with side depth toward upper right
    o.append(D(ell(cx, cy, 56, 56)[:-1], True))
    i.append(D(ell(cx + 9, cy - 7, 56, 56, 200, 380, 24)))
    m.append(D(ell(cx, cy, 46, 46)[:-1], True))
    i.append(D(ell(cx, cy, 38, 38)[:-1], True))
    m.append(D(ell(cx, cy, 26, 26)[:-1], True))
    i.append(D(ell(cx, cy, 16, 16)[:-1], True))
    m.append(D(ell(cx, cy, 7, 7)[:-1], True))
    for k in range(10):
        t = math.radians(k * 36 + 18)
        h.append(D(ell(cx + 42 * math.cos(t), cy + 42 * math.sin(t), 2.6, 2.6, 0, 360, 10)[:-1], True))
    for k in range(12):
        t = math.radians(k * 30)
        h.append(D([(cx + 16 * math.cos(t), cy + 16 * math.sin(t)), (cx + 25 * math.cos(t), cy + 25 * math.sin(t))]))
    # short neck
    nt, nb_ = cy + 56, cy + 74
    o.append(D([(cx - 22, nt - 2), (cx - 22, nb_)]))
    o.append(D([(cx + 22, nt - 2), (cx + 22, nb_)]))
    i.append(D(ell(cx, nt + 6, 22, 4, 0, 180, 16)))
    i.append(D(ell(cx, nb_ - 4, 22, 4, 0, 180, 16)))
    for dx in (-11, 0, 11):
        h.append(D([(cx + dx, nt + 2), (cx + dx, nb_ - 2)]))
    # cylindrical wrist module
    R, ry = 98, 15
    t0, t1 = nb_ + 2, nb_ + 74
    o.append(D(ell(cx, t0, R, ry)[:-1], True))
    o.append(D([(cx - R, t0), (cx - R, t1)]))
    o.append(D([(cx + R, t0), (cx + R, t1)]))
    o.append(D(ell(cx, t1, R, ry, 0, 180)))
    i.append(D(ell(cx, t1, R, ry, 180, 360, 24)))
    m.append(D(ell(cx, t0, R * 0.72, ry * 0.72)[:-1], True))
    i.append(D(ell(cx, t0, R * 0.46, ry * 0.46)[:-1], True))
    for yy in (t0 + 14, t1 - 14):
        m.append(D(ell(cx, yy, R, ry, 0, 180)))
    for yy in (t0 + 20, t1 - 20):
        i.append(D(ell(cx, yy, R, ry, 0, 180)))
    # ribs on the visible half, spaced as on a cylinder
    for k in range(1, 18):
        th = math.radians(k * 10)
        x = cx - R * math.cos(th)
        y = math.sin(th) * ry
        h.append(D([(x, t0 + 22 + y), (x, t1 - 22 + y)]))
    # slot and access port
    m.append(D([(cx - 10, t0 + 30), (cx + 10, t0 + 30), (cx + 10, t1 - 30), (cx - 10, t1 - 30)], True))
    i.append(D(ell(cx + 52, t0 + 37, 6, 6)[:-1], True))
    # lower collar to the palm base
    c0, c1 = t1 + 4, t1 + 24
    o.append(D([(cx - 78, c0 + 6), (cx - 78, c1)]))
    o.append(D([(cx + 78, c0 + 6), (cx + 78, c1)]))
    m.append(D(ell(cx, c0 + 6, 78, 12, 0, 180)))
    i.append(D(ell(cx, c1, 78, 12, 0, 180)))
    # palm base: housing, cover panel, tendon rails, soft palm pad
    py0, py1 = c1 + 2, c1 + 84
    o.append(D([(cx - 70, py0), (cx + 70, py0), (cx + 58, py1), (cx - 58, py1)], True))
    m.append(D([(cx - 54, py0 + 10), (cx + 54, py0 + 10), (cx + 46, py1 - 16), (cx - 46, py1 - 16)], True))
    for dx in (-24, 0, 24):
        i.append(D([(cx + dx, py0 + 14), (cx + dx * 0.88, py1 - 20)]))
    for yy in (py0 + 28, py0 + 46):
        h.append(D([(cx - 50, yy), (cx + 50, yy)]))
    for dx in (-36, 36):
        i.append(D(ell(cx + dx, py0 + 36, 7, 7)[:-1], True))
    o.append(D([(cx - 56, py1 + 1), (cx + 56, py1 + 1), (cx + 50, py1 + 12), (cx - 50, py1 + 12)], True))
    for k in range(-5, 6):
        h.append(D([(cx + k * 9, py1 + 3), (cx + k * 8.4, py1 + 10)]))
    return {'o': ''.join(o), 'm': ''.join(m), 'i': ''.join(i), 'h': ''.join(h)}


# wrist silhouette replaced by the clean module
WS = np.zeros(dsil.shape, np.uint8)
cv2.circle(WS, W, 56, 255, -1)
cv2.rectangle(WS, (W[0] - 22, W[1] + 50), (W[0] + 22, W[1] + 76), 255, -1)
cv2.ellipse(WS, (W[0], W[1] + 76), (98, 15), 0, 0, 360, 255, -1)
cv2.rectangle(WS, (W[0] - 98, W[1] + 76), (W[0] + 98, W[1] + 150), 255, -1)
cv2.ellipse(WS, (W[0], W[1] + 150), (98, 15), 0, 0, 360, 255, -1)
cv2.rectangle(WS, (W[0] - 78, W[1] + 150), (W[0] + 78, W[1] + 176), 255, -1)
cv2.fillPoly(WS, [np.array([(W[0] - 70, W[1] + 178), (W[0] + 70, W[1] + 178), (W[0] + 56, W[1] + 274), (W[0] - 56, W[1] + 274)], np.int32)], 255)
dsil_h = cv2.bitwise_or(cv2.bitwise_and(dsil, cv2.bitwise_not(WR)), WS)

def fine_sil(name):
    im = cv2.imread(name + '.png'); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    bg = np.median(g[:50, :50])
    red = ((hsv[..., 1] > 60) & ((hsv[..., 0] < 14) | (hsv[..., 0] > 160)))
    red = cv2.dilate(red.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    g = g.copy(); g[red] = bg
    m = (cv2.GaussianBlur(g, (3, 3), 0) > bg + 20).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    ff = m.copy(); h, w = m.shape; mk = np.zeros((h + 2, w + 2), np.uint8); cv2.floodFill(ff, mk, (0, 0), 255); m = m | cv2.bitwise_not(ff)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    return m

dfine = fine_sil('desk')
mfine = fine_sil('mobile')
out = {}
out['d-base'] = build('d-base', 'desk-alpha.png', dsil, desk_zone)
out['d-upper'] = build('d-upper', 'desk-alpha.png', dsil, desk_zone)
out['d-fore'] = build('d-fore', 'desk-alpha.png', dsil, desk_zone)
out['d-hand'] = build('d-hand', 'desk-alpha.png', dsil_h, desk_zone, extra=wrist_lines, erase=WR, outline_on=False)
out['d-fl'] = build('d-fl', 'desk-alpha.png', dfine, desk_zone)
out['d-fr'] = build('d-fr', 'desk-alpha.png', dfine, desk_zone)


# ---------------------------------------------------------------- mobile
def mob_zone(x, y):
    if y < 990:
        return 'mid' if 560 < y < 760 else 'low'
    return 'dense'


json.dump(out, open('out/lines.json', 'w'))
