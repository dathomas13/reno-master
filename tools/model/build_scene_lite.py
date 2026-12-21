#!/usr/bin/env python3
"""Build <variant>.json from the house file without any CAD dependency.

The house file is haus-<variant>.json in RENO_HAUS_DIR (see hausdatei.py), the scene is
written next to it. The app builds the same scene in src/modules/modelBuild/buildScene.ts.

Same output as build_scene.py, which needs CadQuery/OCP (~150 MB) because the print and
STEP exports need watertight solids. The viewer only needs triangles, so this script uses
the standard library alone:

    python3 tools/model/build_scene_lite.py --variant ist --version 0.23

Every part is a list of disjoint *wedges*. A wedge is extruded along x from x0 to x1 and
its profile over y in [y0, y1] is a trapezoid whose lower and upper bounds zb(y), zt(y)
are linear in y. A box is a wedge without slope; the 36 deg roof, the OG walls cut to the
rafters and the garage roof are wedges with slope. That single primitive covers the whole
house, so subtraction, intersection and union reduce to interval arithmetic.

Coincident opposite faces inside a part are removed before triangulation, so a wall split
by a window stays one clean shell - the viewer draws EdgesGeometry per part and would
otherwise show a seam at every cut.

Format documented in tools/model/README-MODELL.md, section 6.
"""
from __future__ import annotations

import argparse
import datetime as dt
import importlib
import json
import math
import pathlib
import sys

EPS = 1e-6

# Vertex tolerances in mm, each an order of magnitude apart:
WELD_DIGITS = 2  # 0.01 mm - vertices this close are one vertex while welding, so a corner
#                  reached along two different interpolation paths does not split in two
TOL_LINE = 0.05  # a vertex this close to an edge lies on it, so the edge is split there
OUT_DIGITS = 1   # 0.1 mm output grid, as GRID below
GRID = 0.1       # a vertex nearer than this to an end of an edge is never inserted: the
#                  output rounding merges those two anyway, and the sliver between them
#                  would collapse into a degenerate triangle

REPO = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from hausdatei import DATA as MODELS  # noqa: E402

# --------------------------------------------------------------------------- bands
# band = (a0, a1, lo0, lo1, hi0, hi1): over a in [a0, a1] the region spans b from the
# line lo0->lo1 to the line hi0->hi1. Used for the (y, z) profile of a wedge and, one
# dimension down, for the polygons of a face during internal-face removal.


def _lerp(p0: float, p1: float, a0: float, a1: float, a: float) -> float:
    if a1 - a0 <= EPS:
        return p0
    return p0 + (p1 - p0) * (a - a0) / (a1 - a0)


def band_clip(b, p: float, q: float):
    """Restrict a band to a in [p, q], interpolating its bounds. None if empty."""
    a0, a1 = b[0], b[1]
    p, q = max(p, a0), min(q, a1)
    if q - p <= EPS:
        return None
    return (p, q,
            _lerp(b[2], b[3], a0, a1, p), _lerp(b[2], b[3], a0, a1, q),
            _lerp(b[4], b[5], a0, a1, p), _lerp(b[4], b[5], a0, a1, q))


def band_ok(b) -> bool:
    """A band is real if it has extent in a and positive height somewhere."""
    return b is not None and b[1] - b[0] > EPS and (b[4] - b[2] > EPS or b[5] - b[3] > EPS)


def _crossing(b, f0: float, f1: float, g0: float, g1: float):
    """Where line f crosses line g inside b's a-range, else None."""
    d0, d1 = f0 - g0, f1 - g1
    if (d0 > EPS and d1 < -EPS) or (d0 < -EPS and d1 > EPS):
        return b[0] + (d0 / (d0 - d1)) * (b[1] - b[0])
    return None


def _splits(m, c):
    """a-values where the bounds of m and c cross, so each slice has a constant order."""
    cuts = {m[0], m[1]}
    for f0, f1 in ((m[2], m[3]), (m[4], m[5])):
        for g0, g1 in ((c[2], c[3]), (c[4], c[5])):
            x = _crossing(m, f0, f1, g0, g1)
            if x is not None:
                cuts.add(x)
    return sorted(cuts)


def band_sub_one(a, b):
    """a minus b, both in the same plane."""
    p, q = max(a[0], b[0]), min(a[1], b[1])
    if q - p <= EPS:
        return [a]
    out = []
    for keep in (band_clip(a, a[0], p), band_clip(a, q, a[1])):
        if band_ok(keep):
            out.append(keep)
    mid, sub = band_clip(a, p, q), band_clip(b, p, q)
    if not band_ok(mid):
        return out
    if not band_ok(sub):
        out.append(mid)
        return out
    xs = _splits(mid, sub)
    for s, t in zip(xs, xs[1:]):
        m, c = band_clip(mid, s, t), band_clip(sub, s, t)
        if not band_ok(m):
            continue
        if not band_ok(c):
            out.append(m)
            continue
        # below the cut, then above it - the min/max are safe because the order of the
        # bounds does not change inside a slice
        for cand in ((s, t, m[2], m[3], min(m[4], c[2]), min(m[5], c[3])),
                     (s, t, max(m[2], c[4]), max(m[3], c[5]), m[4], m[5])):
            if band_ok(cand):
                out.append(cand)
    return out


def band_sub(bands, subtrahends):
    out = list(bands)
    for b in subtrahends:
        nxt = []
        for a in out:
            nxt.extend(band_sub_one(a, b))
        out = nxt
    return out


def band_inter_one(a, b):
    p, q = max(a[0], b[0]), min(a[1], b[1])
    if q - p <= EPS:
        return []
    m, c = band_clip(a, p, q), band_clip(b, p, q)
    if not (band_ok(m) and band_ok(c)):
        return []
    out = []
    xs = _splits(m, c)
    for s, t in zip(xs, xs[1:]):
        mm, cc = band_clip(m, s, t), band_clip(c, s, t)
        if not (band_ok(mm) and band_ok(cc)):
            continue
        cand = (s, t, max(mm[2], cc[2]), max(mm[3], cc[3]), min(mm[4], cc[4]), min(mm[5], cc[5]))
        if band_ok(cand):
            out.append(cand)
    return out


# --------------------------------------------------------------------------- solids
# solid = list of wedges, each (x0, x1, band in (y, z)). Wedges of one solid are disjoint.


def box(x0, y0, z0, x1, y1, z1):
    if x1 - x0 <= EPS or y1 - y0 <= EPS or z1 - z0 <= EPS:
        return []
    return [(x0, x1, (y0, y1, z0, z0, z1, z1))]


def prism(x0, x1, y0, y1, lo0, lo1, hi0, hi1):
    """Wedge with bounds linear in y - the roof slopes, garage roof, dormer cheeks."""
    if x1 - x0 <= EPS or y1 - y0 <= EPS:
        return []
    w = (x0, x1, (y0, y1, lo0, lo1, hi0, hi1))
    return [w] if band_ok(w[2]) else []


def solid_sub(a, b):
    out = list(a)
    for bx0, bx1, bb in b:
        nxt = []
        for x0, x1, band in out:
            p, q = max(x0, bx0), min(x1, bx1)
            if q - p <= EPS:
                nxt.append((x0, x1, band))
                continue
            if p - x0 > EPS:
                nxt.append((x0, p, band))
            if x1 - q > EPS:
                nxt.append((q, x1, band))
            for r in band_sub([band], [bb]):
                nxt.append((p, q, r))
        out = nxt
    return out


def solid_inter(a, b):
    out = []
    for ax0, ax1, ab in a:
        for bx0, bx1, bb in b:
            p, q = max(ax0, bx0), min(ax1, bx1)
            if q - p <= EPS:
                continue
            for r in band_inter_one(ab, bb):
                out.append((p, q, r))
    return out


def solid_union(a, b):
    """Disjoint union: whatever b adds on top of a."""
    return list(a) + solid_sub(b, a)


def volume(solid) -> float:
    total = 0.0
    for x0, x1, (y0, y1, lo0, lo1, hi0, hi1) in solid:
        total += (x1 - x0) * (y1 - y0) * ((hi0 - lo0) + (hi1 - lo1)) / 2
    return total


# --------------------------------------------------------------------------- faces
# Every face of a wedge lies in a plane that is axis aligned in x or y, or is the
# z = s*y + c plane of a sloped top/bottom. Two coincident faces with opposite normals
# are interior, so they cancel. What survives is the outer shell of the part.


def faces_of(solid):
    """[(group_key, plane, sign, band)] - band in the plane's two in-plane coordinates.

    group_key is rounded, so faces that should be coplanar land in the same group even
    when their bounds were interpolated along different paths. plane keeps the exact
    numbers, because reconstructing a vertex from a rounded plane would move it off the
    corner that the neighbouring face computed - the two would no longer weld.
    """
    out = []
    for x0, x1, (y0, y1, lo0, lo1, hi0, hi1) in solid:
        # x = const, in-plane (y, z)
        out.append((("x", round(x0, 3)), ("x", x0), -1, (y0, y1, lo0, lo1, hi0, hi1)))
        out.append((("x", round(x1, 3)), ("x", x1), +1, (y0, y1, lo0, lo1, hi0, hi1)))
        # y = const, in-plane (x, z)
        out.append((("y", round(y0, 3)), ("y", y0), -1, (x0, x1, lo0, lo0, hi0, hi0)))
        out.append((("y", round(y1, 3)), ("y", y1), +1, (x0, x1, lo1, lo1, hi1, hi1)))
        # z = s*y + c, in-plane (x, y)
        for (zb, zt), sign in (((lo0, lo1), -1), ((hi0, hi1), +1)):
            s = (zt - zb) / (y1 - y0)
            c = zb - s * y0
            out.append((("z", round(s, 9), round(c, 3)), ("z", s, c), sign, (x0, x1, y0, y0, y1, y1)))
    return out


def shell(solid):
    """Faces of the solid with all interior ones removed."""
    groups: dict[tuple, dict] = {}
    for key, plane, sign, band in faces_of(solid):
        grp = groups.setdefault(key, {"plane": plane, +1: [], -1: []})
        grp[sign].append(band)      # one plane per group, so a group stays self-consistent
    out = []
    for grp in groups.values():
        for sign in (+1, -1):
            for band in band_sub(grp[sign], grp[-sign]):
                if band_ok(band):
                    out.append((grp["plane"], sign, band))
    return out


def _normal(plane, sign):
    if plane[0] == "x":
        return (sign, 0.0, 0.0)
    if plane[0] == "y":
        return (0.0, sign, 0.0)
    return (0.0, -plane[1] * sign, float(sign))


def _to3d(plane, a, b):
    if plane[0] == "x":
        return (plane[1], a, b)                   # a = y, b = z
    if plane[0] == "y":
        return (a, plane[1], b)                   # a = x, b = z
    return (a, b, plane[1] * b + plane[2])        # a = x, b = y, z on the plane


def _on_segment(p, a, b):
    """Position of p along a->b if it lies inside the segment, else None.

    The line tolerance is wider than the weld grid on purpose: a corner of a sloped face
    sits on that grid, so it can miss the exact line by half a grid step per axis.
    """
    ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    ap = (p[0] - a[0], p[1] - a[1], p[2] - a[2])
    length = math.sqrt(ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)
    if length <= GRID:
        return None
    along = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / length
    if not GRID < along < length - GRID:
        return None
    cr = (ap[1] * ab[2] - ap[2] * ab[1], ap[2] * ab[0] - ap[0] * ab[2], ap[0] * ab[1] - ap[1] * ab[0])
    if math.sqrt(cr[0] ** 2 + cr[1] ** 2 + cr[2] ** 2) / length > TOL_LINE:
        return None
    return along


def weld_tjunctions(triangles):
    """Split edges that carry another vertex in their interior.

    Coplanar neighbours of different height leave a T - one triangle's edge meets the
    middle of another's. The volume is still right, but the edge has no partner, so
    three.js EdgesGeometry treats it as an outline and draws a seam across the part.
    Fanning the offending triangle from its opposite corner closes the mesh and keeps
    every triangle non-degenerate, because that corner never lies on the split edge.
    """
    points = {p for tri in triangles for p in tri}
    queue, out, guard = list(triangles), [], 0
    while queue:
        guard += 1
        if guard > 200000:                            # cannot happen; never hang a build
            raise RuntimeError("weld_tjunctions did not settle")
        tri = queue.pop()
        chain = None
        for i in range(3):
            a, b, apex = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
            lo = [min(a[k], b[k]) - 1e-3 for k in range(3)]
            hi = [max(a[k], b[k]) + 1e-3 for k in range(3)]
            hits = []
            for p in points:
                if p == a or p == b:
                    continue
                if not (lo[0] <= p[0] <= hi[0] and lo[1] <= p[1] <= hi[1] and lo[2] <= p[2] <= hi[2]):
                    continue
                t = _on_segment(p, a, b)
                if t is not None:
                    hits.append((t, p))
            if hits:
                hits.sort()
                # (apex, u, w) is a cyclic rotation of the original corners, so the
                # winding - and with it the outward normal - is preserved
                chain = (apex, [a] + [p for _, p in hits] + [b])
                break
        if chain is None:
            out.append(tri)
        else:
            apex, pts = chain
            for u, w in zip(pts, pts[1:]):
                queue.append((apex, u, w))
    return out


def triangulate(solid):
    """Shell of the solid as (vertices in mm, triangle indices)."""
    triangles = []

    def emit(p0, p1, p2, n):
        u = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
        v = (p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
        cr = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        if abs(cr[0]) + abs(cr[1]) + abs(cr[2]) < 1e-3:
            return                                    # degenerate sliver
        if cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0:
            p1, p2 = p2, p1
        triangles.append((p0, p1, p2))

    def snap(p):
        # the weld grid is fine enough to keep a sloped edge straight, but coarse enough
        # that one corner reached along two different interpolation paths is one vertex
        return (round(p[0], WELD_DIGITS), round(p[1], WELD_DIGITS), round(p[2], WELD_DIGITS))

    for plane, sign, (a0, a1, lo0, lo1, hi0, hi1) in shell(solid):
        n = _normal(plane, sign)
        c00, c10 = _to3d(plane, a0, lo0), _to3d(plane, a1, lo1)
        c11, c01 = _to3d(plane, a1, hi1), _to3d(plane, a0, hi0)
        emit(snap(c00), snap(c10), snap(c11), n)
        emit(snap(c00), snap(c11), snap(c01), n)

    verts: list[tuple[float, float, float]] = []
    index: dict[tuple, int] = {}
    tris: list[int] = []
    for tri in weld_tjunctions(triangles):
        for p in tri:
            key = tuple(round(c, OUT_DIGITS) for c in p)
            if key not in index:
                index[key] = len(verts)
                verts.append(key)
            tris.append(index[key])
    return [c for p in verts for c in p], tris


# --------------------------------------------------------------------------- scene
FRAME_W = 70     # Ansichtsbreite eines Fenster- oder Glastürrahmens
FRAME_D = 80     # seine Tiefe um die Scheibe
POST_W = 90      # Pfosten zwischen zwei Flügeln


def glazed_parts(piece, a0, a1, z0, z1, mid, wings):
    """A frame FRAME_W wide around a glazed area a0..a1 x z0..z1 and FRAME_D deep around the
    pane, a post POST_W wide between each two of `wings` leaves, and the panes between them,
    40 thick; `piece` places a range along the opening, a depth range and a height range."""
    d0, d1 = mid - FRAME_D / 2, mid + FRAME_D / 2
    frame = solid_union(piece(a0, a1, d0, d1, z0, z0 + FRAME_W), piece(a0, a1, d0, d1, z1 - FRAME_W, z1))
    frame = solid_union(frame, piece(a0, a0 + FRAME_W, d0, d1, z0 + FRAME_W, z1 - FRAME_W))
    frame = solid_union(frame, piece(a1 - FRAME_W, a1, d0, d1, z0 + FRAME_W, z1 - FRAME_W))
    edges = [a0 + FRAME_W]
    for k in range(1, wings):
        c = a0 + ((a1 - a0) * k) / wings
        frame = solid_union(frame, piece(c - POST_W / 2, c + POST_W / 2, d0, d1, z0 + FRAME_W, z1 - FRAME_W))
        edges += [c - POST_W / 2, c + POST_W / 2]
    edges.append(a1 - FRAME_W)
    glass = []
    for k in range(0, len(edges), 2):
        glass = glass + piece(edges[k], edges[k + 1], mid - 20, mid + 20, z0 + FRAME_W, z1 - FRAME_W)
    return frame, glass


def build(m, variant: str, version: str, note: str) -> dict:
    zu = m.roof_z_under
    ridge = m.HOUSE_D / 2
    ov = m.ROOF_OVERHANG
    dz_t = m.ROOF_T / math.cos(math.radians(m.ROOF_PITCH))
    g = m.GAUBE
    gtop = m.Z_OG + g["wall_h"] if g else 0

    # everything below the rafters, plus the dormer volume - the OG walls are cut to it
    under_roof = (prism(-ov - 1, m.HOUSE_W + 1, -ov - 1, ridge,
                        m.Z_OG - 500, m.Z_OG - 500, zu(-ov - 1), zu(ridge))
                  + prism(-ov - 1, m.HOUSE_W + 1, ridge, m.HOUSE_D + ov + 1,
                          m.Z_OG - 500, m.Z_OG - 500, zu(ridge), zu(m.HOUSE_D + ov + 1)))
    under_roof_g = under_roof
    if g:
        under_roof_g = solid_union(under_roof, box(g["x0"], -1, m.Z_OG - 500, g["x1"], g["depth"], gtop + 50))
    clip_outer = under_roof_g

    # Dachstuhl: Sparren, Mittelpfetten, Stützen, Dachhaut und Schleppgauben. Alles in u,
    # dem Abstand von der Innenkante der Traufwand nach innen - Nord und Süd sind gleich.
    rf = m.ROOF_FRAME
    dormers = m.DORMERS if rf else []
    tr = m.tan_roof()
    z_k = m.Z_OG + m.KNIESTOCK                  # UK Sparren an der Innenkante der Traufwand
    u_r = ridge - m.T_OUT                        # First
    u_e = -(m.T_OUT + ov)                        # Traufe, Oberkante Sparren

    def zr(u):
        return z_k + tr * u

    def band(side, x0, x1, ua, ub, lo_a, lo_b, hi_a, hi_b):
        """A piece between distances ua < ub from the inner face of the eave wall."""
        if side == "N":
            y_in = m.HOUSE_D - m.T_OUT
            return prism(x0, x1, y_in - ub, y_in - ua, lo_b, lo_a, hi_b, hi_a)
        return prism(x0, x1, m.T_OUT + ua, m.T_OUT + ub, lo_a, lo_b, hi_a, hi_b)

    purlin_cut = []                              # die Pfetten und alles darüber - dort enden die Innenwände
    if rf:
        hr = rf["rafter_h"] / math.cos(math.radians(m.ROOF_PITCH))
        hs = dz_t - hr                           # Dachhaut (Lattung + Deckung) über den Sparren
        rb = rf["rafter_b"]
        step = (m.HOUSE_W - 2 * m.T_OUT - rb) / (rf["rafters"] - 1)
        sp_x = [m.T_OUT + i * step for i in range(rf["rafters"])]
        z_c = z_k + hr                           # OK Sparren an der Innenkante
        z_pt = m.OG_CEIL + 200                   # OK Mittelpfette = OK Spitzbodendecke
        u_seat = (z_pt - z_k) / tr               # UK Sparren erreicht OK Pfette
        u_pn = u_seat - 70                       # Außenkante Pfette, Kerve 7 cm lang
        u_pi = u_pn + rf["purlin_b"]
        u_eb = u_e + rf["rafter_h"] * math.sin(math.radians(m.ROOF_PITCH))   # rechtwinkliger Kopf
        ti = rf["ties"]
        if ti:
            # Zangen: OK und UK, wo das schräge Ende die UK und die OK verlässt
            z_tt = z_pt - rf["purlin_h"] + ti["notch"]
            z_tb = z_tt - ti["h"]
            dp = ti["play"] / math.cos(math.radians(m.ROOF_PITCH))   # Spiel rechtwinklig zum Dach, lotrecht gemessen
            u_tb = (z_tb + dp - hr - z_k) / tr
            u_tt = (z_tt + dp - hr - z_k) / tr
            z_ceil = z_tb - ti["lining"]
        for d in dormers:
            i0, i1 = d["rafters"][0] - 1, d["rafters"][1] - 1
            tg = math.tan(math.radians(d["pitch"]))
            hrg = rf["rafter_h"] / math.cos(math.radians(d["pitch"]))
            hsg = (m.ROOF_T - rf["rafter_h"]) / math.cos(math.radians(d["pitch"]))
            d.update(i0=i0, i1=i1, x0=sp_x[i0], x1=sp_x[i1] + rb, tg=tg, hrg=hrg, hsg=hsg,
                     z_w=z_c + d["front_h"])
            d["u_a"] = (d["front_h"] - tg * d["front_t"]) / (tr - tg)
            d["u_b"] = d["u_a"] + hrg / (tr - tg)
            d["u_k"] = (d["front_h"] - tg * d["front_t"] + hrg + hsg - hs) / (tr - tg)
        clip_outer = (prism(-ov - 1, m.HOUSE_W + 1, -ov - 1, ridge,
                            m.Z_OG - 500, m.Z_OG - 500, zu(-ov - 1) + hr, zu(ridge) + hr)
                      + prism(-ov - 1, m.HOUSE_W + 1, ridge, m.HOUSE_D + ov + 1,
                              m.Z_OG - 500, m.Z_OG - 500, zu(ridge) + hr, zu(m.HOUSE_D + ov + 1) + hr))
        # inner walls end under the Spitzboden ceiling, which spans between the purlins, and
        # under the purlins themselves - with ties under them and their lining instead
        z_high = zr(u_r) + dz_t + 1000
        if not ti:
            under_roof_g = solid_sub(under_roof_g, box(-ov - 1, m.T_OUT + u_pi, m.OG_CEIL, m.HOUSE_W + ov + 1,
                                                       m.HOUSE_D - m.T_OUT - u_pi, z_high))
        for side in ("S", "N"):
            cut = band(side, -ov - 1, m.HOUSE_W + ov + 1, u_pn, u_pi,
                       z_pt - rf["purlin_h"], z_pt - rf["purlin_h"], z_high, z_high)
            purlin_cut = purlin_cut + cut
            under_roof_g = solid_sub(under_roof_g, cut)
        for d in dormers:
            # between the cheeks, behind the front and in front of the purlin only - walls must
            # not grow into a cheek, the front or the purlin
            u_end = min(d["u_a"], u_pn)
            under_roof_g = solid_union(under_roof_g, band(
                d["side"], d["x0"] + rb, d["x1"] - rb, d["front_t"], u_end, m.Z_OG - 500, m.Z_OG - 500,
                d["z_w"], d["z_w"] + d["tg"] * (u_end - d["front_t"])))
        if ti:
            under_roof_g = solid_sub(under_roof_g, box(-ov - 1, m.T_OUT + u_tb, z_ceil, m.HOUSE_W + ov + 1,
                                                       m.HOUSE_D - m.T_OUT - u_tb, z_high))

    # Kaminköpfe vom OG bis `above` über OK First, als volle Säulen
    flues = [box(c["x0"], c["y0"], m.Z_OG, c["x1"], c["y1"], zu(ridge) + dz_t + c["above"]) for c in m.CHIMNEYS]

    def without_flues(s):
        for f in flues:
            s = solid_sub(s, f)
        return s

    # Wechsel als u-Bereiche auf ihrer Seite, zwischen den Innenkanten der durchlaufenden Sparren
    trims = []
    for w in (rf["trimmers"] if rf else []):
        side = "N" if w["y"][0] >= ridge else "S"
        y_in = m.HOUSE_D - m.T_OUT
        ua, ub = (y_in - w["y"][1], y_in - w["y"][0]) if side == "N" else (w["y"][0] - m.T_OUT, w["y"][1] - m.T_OUT)
        trims.append(dict(side=side, i0=w["rafters"][0] - 1, i1=w["rafters"][1] - 1, ua=ua, ub=ub,
                          y0=w["y"][0], y1=w["y"][1], xa=sp_x[w["rafters"][0] - 1] + rb, xb=sp_x[w["rafters"][1] - 1]))

    def zd(d, u):
        """underside of the dormer rafters"""
        return d["z_w"] + d["tg"] * (u - d["front_t"])

    parts: list[dict] = []

    def add(layer, name, kind, tag, solid, tragend=False):
        if not solid or volume(solid) < 1e3:
            return
        v, t = triangulate(solid)
        xs, ys, zs = v[0::3], v[1::3], v[2::3]
        parts.append(dict(layer=layer, name=name, kind=kind, tag=tag, tragend=tragend, v=v, t=t,
                          bb=[round(min(xs)), round(min(ys)), round(min(zs)),
                              round(max(xs)), round(max(ys)), round(max(zs))]))

    def openings_of(w):
        return [o for o in m.OPENINGS if (o["floor"], o["wall"]) == (w["floor"], w["name"])]

    def wall_solid(w, z0, z1):
        s = box(w["x0"], w["y0"], z0, w["x1"], w["y1"], z1)
        along = (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"])
        for o in openings_of(w):
            h = o["height"] if o["kind"] != "loggia" else (z1 - z0 - o["sill"]) + 10
            a = o["a0"]
            if along:
                cut = box(w["x0"] + a, w["y0"] - 10, z0 + o["sill"],
                          w["x0"] + a + o["width"], w["y1"] + 10, z0 + o["sill"] + h)
            else:
                cut = box(w["x0"] - 10, w["y0"] + a, z0 + o["sill"],
                          w["x1"] + 10, w["y0"] + a + o["width"], z0 + o["sill"] + h)
            s = solid_sub(s, cut)
        return s

    def panels(w, z0):
        """Window and door leaves as thin sheets, for display."""
        along = (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"])
        out = []
        for o in openings_of(w):
            if o["kind"] == "loggia" or o.get("leaf") is False:
                continue
            kind = "glass" if o["kind"] == "window" else "door"
            name = f'{"Fenster" if kind == "glass" else "Tür"} {o["width"]}×{o["height"]}'
            a = o["a0"]
            if o.get("frame"):
                out += frame_box(w, o, z0, name)
                continue
            if o.get("slide"):
                out += slide_parts(w, o, z0)
                continue
            if o["kind"] == "window" or o.get("glass"):
                out += glazed(w, o, z0, name if o["kind"] == "window" else f'Glastür {o["width"]}×{o["height"]}')
                continue
            if along:
                ym = (w["y0"] + w["y1"]) / 2
                s = box(w["x0"] + a, ym - 20, z0 + o["sill"],
                        w["x0"] + a + o["width"], ym + 20, z0 + o["sill"] + o["height"])
            else:
                xm = (w["x0"] + w["x1"]) / 2
                s = box(xm - 20, w["y0"] + a, z0 + o["sill"],
                        xm + 20, w["y0"] + a + o["width"], z0 + o["sill"] + o["height"])
            out.append((name, kind, o["tag"], s))
        return out

    def frame_box(w, o, z0, name):
        """A deep window frame lining the hole: four boards from `in` beyond the inner face
        to `out` beyond the outer one (outer = away from the middle of the house), the pane
        near its outer end, reaching halfway into the boards."""
        f = o["frame"]
        t = f["t"]
        along = (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"])
        c0, c1 = (w["y0"], w["y1"]) if along else (w["x0"], w["x1"])
        if (c0 + c1) / 2 < (m.HOUSE_D if along else m.HOUSE_W) / 2:
            d0, d1 = c0 - f.get("out", 0), c1 + f.get("in", 0)
            g0 = d0 + 20
        else:
            d0, d1 = c0 - f.get("in", 0), c1 + f.get("out", 0)
            g0 = d1 - 60
        a0 = (w["x0"] if along else w["y0"]) + o["a0"]
        a1, zs, zh = a0 + o["width"], z0 + o["sill"], z0 + o["sill"] + o["height"]

        def piece(p0, p1, q0, q1, z_0, z_1):
            return box(p0, q0, z_0, p1, q1, z_1) if along else box(q0, p0, z_0, q1, p1, z_1)
        boards = solid_union(piece(a0, a1, d0, d1, zs, zs + t), piece(a0, a1, d0, d1, zh - t, zh))
        boards = solid_union(boards, piece(a0, a0 + t, d0, d1, zs + t, zh - t))
        boards = solid_union(boards, piece(a1 - t, a1, d0, d1, zs + t, zh - t))
        res = [(f"Fensterrahmen {o['width']}×{o['height']}", "frame", o["tag"], boards)]
        glass = piece(a0 + t / 2, a1 - t / 2, g0, g0 + 40, zs + t / 2, zh - t / 2)
        res.append((name, "glass", o["tag"], glass))
        return res

    def glazed(w, o, z0, name):
        """A window or glass door in the middle of its wall: frame, posts between the leaves, panes."""
        along = (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"])
        mid = (w["y0"] + w["y1"]) / 2 if along else (w["x0"] + w["x1"]) / 2
        a0 = (w["x0"] if along else w["y0"]) + o["a0"]

        def piece(p0, p1, q0, q1, z_0, z_1):
            return box(p0, q0, z_0, p1, q1, z_1) if along else box(q0, p0, z_0, q1, p1, z_1)
        frame, glass = glazed_parts(piece, a0, a0 + o["width"], z0 + o["sill"], z0 + o["sill"] + o["height"],
                                    mid, o.get("wings", 1))
        frame_name = f'{"Fensterrahmen" if o["kind"] == "window" else "Türrahmen"} {o["width"]}×{o["height"]}'
        return [(frame_name, "frame", o["tag"], frame), (name, "glass", o["tag"], glass)]

    def slide_leaves(w, o):
        """The leaves of a sliding door as (start, end, direction) along the wall: one leaf
        opening towards `open`, or with `split` two meeting there - the one before it opens
        towards the start of the wall, the one after it towards the end."""
        a0 = (w["x0"] if (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"]) else w["y0"]) + o["a0"]
        a1 = a0 + o["width"]
        sl = o["slide"]
        if sl.get("split") is not None:
            return [(a0, sl["split"], -1), (sl["split"], a1, 1)]
        return [(a0, a1, 1 if sl["open"] in ("E", "N") else -1)]

    def slide_parts(w, o, z0):
        """A sliding door: each leaf 40 thick on the `face` side of the wall, half open and 50
        wider than its part of the hole on the side it opens to, and its rail over the hole
        from the closed to the fully open leaf."""
        sl = o["slide"]
        along = (w["x1"] - w["x0"]) >= (w["y1"] - w["y0"])
        c0, c1 = (w["y0"], w["y1"]) if along else (w["x0"], w["x1"])
        if sl["face"] in ("N", "E"):
            q0, q1, r0, r1 = c1 + 10, c1 + 50, c1, c1 + 60
        else:
            q0, q1, r0, r1 = c0 - 50, c0 - 10, c0 - 60, c0
        zs, zh = z0 + o["sill"], z0 + o["sill"] + o["height"]

        def piece(p0, p1, q_0, q_1, z_0, z_1):
            return box(p0, q_0, z_0, p1, q_1, z_1) if along else box(q_0, p0, z_0, q_1, p1, z_1)
        out = []
        for a0, a1, d in slide_leaves(w, o):
            width = a1 - a0
            if d > 0:
                l0, l1, s0, s1 = a0, a1 + 50, a0, a1 + 50 + width
                half = width / 2
            else:
                l0, l1, s0, s1 = a0 - 50, a1, a0 - 50 - width, a1
                half = -width / 2
            out.append((f"Schiebetür {width}×{o['height']}", "door", o["tag"],
                        piece(l0 + half, l1 + half, q0, q1, zs, zh)))
            out.append(("Laufschiene", "door", o["tag"], piece(s0, s1, r0, r1, zh, zh + 50)))
        return out

    def wall_priority(w):
        """Order for overlap removal: outer walls first, then 240, then light walls."""
        th = min(w["x1"] - w["x0"], w["y1"] - w["y0"])
        return (0 if w["name"].startswith("Außenwand") else 1 if th >= 240 else 2, -th)

    def open_wall_top(w):
        """The part of an inner OG wall along a room open to the roof (roofFrame.openCeiling),
        as a column: it goes up to the rafters instead of ending under the Spitzboden floor."""
        out = []
        if w["floor"] != "OG" or w["name"].startswith("Außenwand"):
            return out
        t = min(w["x1"] - w["x0"], w["y1"] - w["y0"]) + 1
        for r in (rf["open_ceiling"] if rf else []):
            x0, x1 = max(w["x0"], r[0] - t), min(w["x1"], r[2] + t)
            y0, y1 = max(w["y0"], r[1] - t), min(w["y1"], r[3] + t)
            if x0 < x1 and y0 < y1:
                out = solid_union(out, box(x0, y0, m.Z_OG - 500, x1, y1, z_high))
        return out

    def build_floor_walls(floor, z0, z1, clip=None, clip_out=None):
        done = []
        for w in sorted([w for w in m.WALLS if w["floor"] == floor], key=wall_priority):
            s = wall_solid(w, z0, z1 if w.get("h") is None else min(z1, z0 + w["h"]))
            if clip is not None:
                c = clip_out if w["name"].startswith("Außenwand") else clip
                up = open_wall_top(w)
                if up:
                    c = solid_union(c, solid_sub(solid_inter(up, under_roof), purlin_cut))
                s = solid_inter(s, c)
            for d in done:
                s = solid_sub(s, d)                   # remove overlaps at crossings
            th = min(w["x1"] - w["x0"], w["y1"] - w["y0"])
            tragend = w.get("tragend")
            if tragend is None:
                tragend = th >= 240 and not w["name"].startswith("Kamin")
            add(floor, w["name"], "wall", w["tag"], s, tragend=tragend)
            done.append(s)
            for name, kind, tag, p in panels(w, z0):
                add(floor, name, kind, tag, p)

    def slab(z0, opening=None):
        s = box(0, 0, z0, m.HOUSE_W, m.HOUSE_D, z0 + m.SLAB)
        if opening:
            s = solid_sub(s, box(opening[0], opening[1], z0 - 10,
                                 opening[2], opening[3], z0 + m.SLAB + 10))
        return s

    def stair_solid(s, floor):
        dx, dy = {"+x": (1, 0), "-x": (-1, 0), "+y": (0, 1), "-y": (0, -1)}[s["direction"]]
        out = []
        for i in range(s["steps"]):
            zt = s["z0"] + (i + 1) * s["rise"]
            zb = m.Z_KG if floor == "KG" else s["z0"] + max(i - 1, 0) * s["rise"]
            if dx:
                x = s["x0"] + (i * s["run"] if dx > 0 else -(i + 1) * s["run"])
                b = box(x, s["y0"], zb, x + s["run"], s["y0"] + s["width"], zt)
            else:
                y = s["y0"] + (i * s["run"] if dy > 0 else -(i + 1) * s["run"])
                b = box(s["x0"], y, zb, s["x0"] + s["width"], y + s["run"], zt)
            out = solid_union(out, b)
        return out

    # ------------------------------------------------------------------ KG / EG
    add("KG", "Bodenplatte KG", "slab", "A", box(0, 0, m.Z_KG - 200, m.HOUSE_W, m.HOUSE_D, m.Z_KG))
    build_floor_walls("KG", m.Z_KG, -m.SLAB)
    add("EG", "Stahlbetondecke über KG (14 cm)", "slab", "A", slab(-m.SLAB, m.SLAB_OPENINGS["EG"]))
    build_floor_walls("EG", 0, m.Z_OG - m.SLAB)
    for lp in m.LOGGIA_PARAPETS:
        add("EG", "Loggia Brüstung", "wall", lp["tag"],
            box(lp["x0"], lp["y0"], 0, lp["x1"], lp["y1"], lp["h"]))
    # Deckenstücke außerhalb des Rechtecks 0..HOUSE_W / 0..HOUSE_D (Loggia-Vorsprung)
    for e in getattr(m, "SLAB_EXTRAS", []):
        add(e["floor"], e["name"], "slab", e["tag"],
            box(e["x0"], e["y0"], e["z0"], e["x1"], e["y1"], e["z0"] + m.SLAB))
    def open_stair(s, floor):
        """Offene Treppe: lose Trittbretter, je Stufe eine Stange, schräger Handlauf.
        u läuft die Treppe hinauf, v quer dazu ab ihrer linken Kante (hinaufgehend gesehen)."""
        o = s["open"]
        dx, dy = {"+x": (1, 0), "-x": (-1, 0), "+y": (0, 1), "-y": (0, -1)}[s["direction"]]

        def rect(u0, u1, v0, v1):
            if dx:
                xa, xb = (s["x0"] + u0, s["x0"] + u1) if dx > 0 else (s["x0"] - u1, s["x0"] - u0)
                ya, yb = ((s["y0"] + s["width"] - v1, s["y0"] + s["width"] - v0) if dx > 0
                          else (s["y0"] + v0, s["y0"] + v1))
                return xa, ya, xb, yb
            ya, yb = (s["y0"] + u0, s["y0"] + u1) if dy > 0 else (s["y0"] - u1, s["y0"] - u0)
            xa, xb = ((s["x0"] + v0, s["x0"] + v1) if dy > 0
                      else (s["x0"] + s["width"] - v1, s["x0"] + s["width"] - v0))
            return xa, ya, xb, yb

        def v_span(side, inset, size):
            return (inset, inset + size) if side == "left" else (s["width"] - inset - size, s["width"] - inset)

        out = []
        nosing = o.get("nosing", 0)
        treads = []
        for i in range(s["steps"]):
            zt = s["z0"] + (i + 1) * s["rise"]
            xa, ya, xb, yb = rect(i * s["run"] - nosing, (i + 1) * s["run"], 0, s["width"])
            treads = solid_union(treads, box(xa, ya, zt - o["tread"], xb, yb, zt))
        out.append((s["name"], "stair", treads))
        r = o.get("rods")
        if r:
            bottom = m.Z_KG if floor == "KG" else s["z0"]
            upper = m.SLAB_OPENINGS.get("EG" if floor == "KG" else "OG")
            ceiling = (0 if floor == "KG" else m.Z_OG) - m.SLAB
            rods = []
            v0, v1 = v_span(r["side"], r["inset"], r["size"])
            # Stange i steht, wo Brett i über Brett i-1 greift, und endet unter Brett i-1
            for i in range(s["steps"] + 1):
                um = i * s["run"] - nosing / 2
                xa, ya, xb, yb = rect(um - r["size"] / 2, um + r["size"] / 2, v0, v1)
                in_well = (upper is not None and xa >= upper[0] and xb <= upper[2]
                           and ya >= upper[1] and yb <= upper[3])
                zb = bottom if i == 0 else s["z0"] + i * s["rise"] - o["tread"]
                rods = solid_union(rods, box(xa, ya, zb, xb, yb, r["top"] if in_well else min(r["top"], ceiling)))
            out.append((s["name"] + " Stangen", "rail", rods))
        h = o.get("handrail")
        if h:
            v0, v1 = v_span(h["side"], h["gap"], h["b"])
            ua = h.get("from", 0) * s["run"]
            ub = min(h.get("to", s["steps"] - 1), s["steps"] - 1) * s["run"]

            def z_top(u):
                return s["z0"] + s["rise"] + u * s["rise"] / s["run"] + h["h"]
            rail = []
            if dy:
                xa, ya, xb, yb = rect(ua, ub, v0, v1)
                za, zb = (z_top(ua), z_top(ub)) if dy > 0 else (z_top(ub), z_top(ua))
                rail = prism(xa, xb, ya, yb, za - h["t"], zb - h["t"], za, zb)
            else:
                u = ua
                while u < ub - 1e-6:
                    u1 = min(u + s["run"], ub)
                    xa, ya, xb, yb = rect(u, u1, v0, v1)
                    zm = z_top((u + u1) / 2)
                    rail = solid_union(rail, box(xa, ya, zm - h["t"], xb, yb, zm))
                    u += s["run"]
            out.append((s["name"] + " Handlauf", "rail", rail))
        return out

    for s in m.STAIRS:
        floor = "KG" if s["z0"] < 0 else "EG"
        if s.get("open"):
            for name, kind, solid in open_stair(s, floor):
                add(floor, name, kind, s["tag"], solid)
        else:
            add(floor, s["name"], "stair", s["tag"], stair_solid(s, floor))
    for l in m.LANDINGS:
        add("KG", l["name"], "stair", l["tag"],
            box(l["x0"], l["y0"], l["z"] - 150, l["x1"], l["y1"], l["z"]))

    # ------------------------------------------------------------------ OG
    add("OG", "Stahlbetondecke über EG (14 cm)", "slab", "A", slab(m.Z_OG - m.SLAB, m.SLAB_OPENINGS["OG"]))
    build_floor_walls("OG", m.Z_OG, zu(ridge) + 100, clip=under_roof_g, clip_out=clip_outer)
    bk = m.BALKON
    add("OG", "Balkon Platte", "slab", bk["tag"],
        box(bk["x0"], bk["y0"], m.Z_OG - 160, bk["x1"], bk["y1"], m.Z_OG))
    rail = box(bk["x0"], bk["y0"], m.Z_OG, bk["x0"] + 60, bk["y1"], m.Z_OG + 1000)
    rail = solid_union(rail, box(bk["x0"], bk["y0"], m.Z_OG, bk["x1"], bk["y0"] + 60, m.Z_OG + 1000))
    rail = solid_union(rail, box(bk["x0"], bk["y1"] - 60, m.Z_OG, bk["x1"], bk["y1"], m.Z_OG + 1000))
    add("OG", "Balkon Geländer", "rail", bk["tag"], rail)

    # ------------------------------------------------------------------ Dach + Gaube
    old_cut = []
    if g:
        # Wangenstärken aus der Datenbasis, sonst wie bisher 120
        ch_w, ch_e = g.get("cheek", (120, 120))
        old_cut = box(g["x0"] + ch_w, -ov - 1, m.Z_OG, g["x1"] - ch_e, g["depth"] - 50, gtop)
    if not rf:
        roof = (prism(0, m.HOUSE_W, -ov, ridge, zu(-ov), zu(ridge), zu(-ov) + dz_t, zu(ridge) + dz_t)
                + prism(0, m.HOUSE_W, ridge, m.HOUSE_D + ov,
                        zu(ridge), zu(m.HOUSE_D + ov), zu(ridge) + dz_t, zu(m.HOUSE_D + ov) + dz_t))
        add("DACH", "Satteldach 36° (Kunstschiefer)", "roof", "A", without_flues(solid_sub(roof, old_cut)))
    else:
        z_top = zr(u_r) + dz_t + 1000
        skin, rafters = [], {"N": [], "S": []}
        for side in ("S", "N"):
            skin = solid_union(skin, band(side, 0, m.HOUSE_W, u_e, u_r, zr(u_e) + hr, zr(u_r) + hr,
                                          zr(u_e) + dz_t, zr(u_r) + dz_t))
            for i, x in enumerate(sp_x):
                x1 = x + rb
                inner = [d for d in dormers if d["side"] == side and d["i0"] < i < d["i1"]]
                sol = band(side, x, x1, u_e, u_eb, zr(u_e) + hr, zr(u_eb), zr(u_e) + hr, zr(u_eb) + hr)
                if inner:
                    # ausgewechselt: unten der Stummel durch die Wand, innen waagrecht auf OK
                    # Sparren abgeschnitten; oben ab 50 cm vor der Pfette bis zum First
                    u_s = hr / tr
                    sol = solid_union(sol, band(side, x, x1, u_eb, 0, zr(u_eb), zr(0), zr(u_eb) + hr, z_c))
                    sol = solid_union(sol, band(side, x, x1, 0, u_s, zr(0), zr(u_s), z_c, z_c))
                    u_lo = min(u_pn - 500, u_tb - 100) if rf["ties"] else u_pn - 500
                else:
                    u_lo = u_eb
                sol = solid_union(sol, band(side, x, x1, u_lo, u_pn, zr(u_lo), zr(u_pn), zr(u_lo) + hr, zr(u_pn) + hr))
                sol = solid_union(sol, band(side, x, x1, u_pn, u_seat, z_pt, z_pt, zr(u_pn) + hr, zr(u_seat) + hr))
                sol = solid_union(sol, band(side, x, x1, u_seat, u_r, zr(u_seat), zr(u_r), zr(u_seat) + hr, zr(u_r) + hr))
                for w in trims:
                    if w["side"] == side and w["i0"] < i < w["i1"]:
                        sol = solid_sub(sol, band(side, x - 1, x1 + 1, w["ua"] - rb, w["ub"] + rb, m.Z_OG, m.Z_OG, z_top, z_top))
                rafters[side] = solid_union(rafters[side], sol)
        for d in dormers:
            skin = solid_sub(skin, band(d["side"], d["x0"], d["x1"], 0, d["u_k"], m.Z_OG, m.Z_OG, z_top, z_top))
        skin = without_flues(solid_sub(skin, old_cut))
        add("DACH", "Dachhaut 36° (Lattung + Kunstschiefer)", "roof", "A", skin)
        purlins = []
        for side, name in (("S", "Süd"), ("N", "Nord")):
            add("STUHL", f"Sparren {name}", "roof", rf["tag"], solid_sub(rafters[side], old_cut), tragend=True)
            purlin = band(side, 50, m.HOUSE_W - 50, u_pn, u_pi, z_pt - rf["purlin_h"], z_pt - rf["purlin_h"], z_pt, z_pt)
            purlins += purlin
            add("STUHL", f"Mittelpfette {name}", "roof", rf["tag"], purlin, tragend=True)
            u_m, pb = (u_pn + u_pi) / 2, rf["post_b"] / 2
            for x in rf["posts"]:
                add("STUHL", "Stütze", "wall", rf["tag"],
                    band(side, x - pb, x + pb, u_m - pb, u_m + pb, m.Z_OG, m.Z_OG,
                         z_pt - rf["purlin_h"], z_pt - rf["purlin_h"]), tragend=True)
        for w in trims:
            hd = []
            for u0, u1 in ((w["ua"] - rb, w["ua"]), (w["ub"], w["ub"] + rb)):
                hd = solid_union(hd, band(w["side"], w["xa"], w["xb"], u0, u1, zr(u0), zr(u1), zr(u0) + hr, zr(u1) + hr))
            add("STUHL", "Wechsel Sparren", "roof", rf["tag"], hd, tragend=True)
        if ti:
            # beide Enden im Dachwinkel, `play` unter OK Sparren; an den Pfetten ausgeklinkt
            def z_end(u):
                return zr(u) + hr - ti["play"] / math.cos(math.radians(m.ROOF_PITCH))
            ties = []
            for i, x in enumerate(sp_x):
                boards = []
                if i > 0:
                    boards.append((x - ti["b"], x))   # die Giebelsparren haben ihre Außenseite in der Wand
                if i < len(sp_x) - 1:
                    boards.append((x + rb, x + rb + ti["b"]))
                for a, b in boards:
                    t = []
                    for side in ("S", "N"):
                        t = solid_union(t, band(side, a, b, u_tb, u_tt, z_tb, z_tb, z_end(u_tb), z_tt))
                        t = solid_union(t, band(side, a, b, u_tt, u_r, z_tb, z_tb, z_tt, z_tt))
                    for w in trims:
                        if w["i0"] < i < w["i1"]:
                            t = solid_sub(t, box(a - 1, w["y0"] - rb, z_tb - 1, b + 1, w["y1"] + rb, z_tt + 1))
                    ties = ties + solid_sub(t, purlins)
            add("STUHL", "Zangen", "roof", rf["tag"], ties, tragend=True)
            for w in trims:
                add("STUHL", "Wechsel Zangen", "roof", rf["tag"],
                    box(w["xa"] + ti["b"], w["y0"] - rb, z_tb, w["xb"] - ti["b"], w["y0"], z_tt)
                    + box(w["xa"] + ti["b"], w["y1"], z_tb, w["xb"] - ti["b"], w["y1"] + rb, z_tt), tragend=True)
        for d in dormers:
            side, x0, x1, tf = d["side"], d["x0"], d["x1"], d["front_t"]
            label = f'Gaube {"Nord" if side == "N" else "Süd"}'
            # the boundary rafters run on under the front
            front = solid_sub(band(side, x0, x1, 0, tf, z_c, z_c, d["z_w"], d["z_w"]), rafters[side])
            if d["windows"]:
                total = sum(wd for wd, _ in d["windows"]) + sum(gap for _, gap in d["windows"][:-1])
                cx = x0 + rb + (x1 - x0 - 2 * rb - total) / 2
                # Fachwerk: Schwelle auf den Sparrenstummeln, Rähm unter den Gaubensparren,
                # die Öffnungen dazwischen lassen die Pfosten stehen
                z_lo, z_hi = z_c + d["sill_h"], d["z_w"] - d["plate_h"]
                for wd, gap in d["windows"]:
                    front = solid_sub(front, band(side, cx, cx + wd, -10, tf + 10, z_lo, z_lo, z_hi, z_hi))
                    if d["glass"]:
                        def piece(p0, p1, q0, q1, z_0, z_1, side=side):
                            return band(side, p0, p1, q0, q1, z_0, z_0, z_1, z_1)
                        frame, glass = glazed_parts(piece, cx, cx + wd, z_lo, z_hi, tf / 2, 1)
                        add("DACH", f"Gaubenfensterrahmen {wd}", "frame", d["tag"], frame)
                        add("DACH", f"Gaubenfenster {wd}", "glass", d["tag"], glass)
                    cx += wd + gap
            add("DACH", f"{label} Front", "wall", d["tag"], front)
            for nm, x in (("West", x0), ("Ost", x1 - rb)):
                add("DACH", f"{label} Wange {nm}", "wall", d["tag"],
                    band(side, x, x + rb, tf, d["u_a"], zr(tf) + hr, zr(d["u_a"]) + hr, zd(d, tf), zd(d, d["u_a"])))
            ug, ua, ub = -d["overhang"], d["u_a"], d["u_b"]
            ds = []
            for i in range(d["i0"], d["i1"] + 1):
                x, xe = sp_x[i], sp_x[i] + rb
                sol = band(side, x, xe, ug, 0, zd(d, ug), zd(d, 0), zd(d, ug) + d["hrg"], zd(d, 0) + d["hrg"])
                sol = solid_union(sol, band(side, x, xe, 0, tf, d["z_w"], d["z_w"], zd(d, 0) + d["hrg"], zd(d, tf) + d["hrg"]))
                sol = solid_union(sol, band(side, x, xe, tf, ua, zd(d, tf), zd(d, ua), zd(d, tf) + d["hrg"], zd(d, ua) + d["hrg"]))
                sol = solid_union(sol, band(side, x, xe, ua, ub, zr(ua) + hr, zr(ub) + hr, zd(d, ua) + d["hrg"], zd(d, ub) + d["hrg"]))
                ds = solid_union(ds, sol)
            add("STUHL", f"{label} Sparren", "roof", d["tag"], ds, tragend=True)
            uk = d["u_k"]
            add("DACH", f"{label} Dachhaut", "roof", d["tag"],
                band(side, x0, x1, ug, uk, zd(d, ug) + d["hrg"], zd(d, uk) + d["hrg"],
                     zd(d, ug) + d["hrg"] + d["hsg"], zd(d, uk) + d["hrg"] + d["hsg"]))
    if g:
        front = box(g["x0"], 0, m.Z_OG, g["x1"], 365, gtop)
        cx = g["x0"] + ch_w
        for wd, gap in g["windows"]:
            front = solid_sub(front, box(cx, -10, m.Z_OG + 900, cx + wd, 400, m.Z_OG + 2000))
            frame, glass = glazed_parts(lambda p0, p1, q0, q1, z_0, z_1: box(p0, q0, z_0, p1, q1, z_1),
                                        cx, cx + wd, m.Z_OG + 900, m.Z_OG + 2000, 180, 1)
            add("DACH", f"Gaubenfensterrahmen {wd}", "frame", g["tag"], frame)
            add("DACH", f"Gaubenfenster {wd}", "glass", g["tag"], glass)
            cx += wd + gap
        add("DACH", "Gaube Frontwand", "wall", g["tag"], solid_sub(front, under_roof))
        for name, x, t in (("Gaube Wange West", g["x0"], ch_w), ("Gaube Wange Ost", g["x1"] - ch_e, ch_e)):
            add("DACH", name, "wall", g["tag"],
                prism(x, x + t, 0, g["depth"], m.Z_OG + m.KNIESTOCK, zu(g["depth"]), gtop + 50, gtop + 50))
        add("DACH", "Gaubendach", "roof", "C",
            box(g["x0"] - 200, -300, gtop + 50, g["x1"] + 200, g["depth"] + 200, gtop + 250))
    # der Spitzbodenboden fehlt über den Räumen, die bis unters Dach offen sind
    open_rects = rf["open_ceiling"] if rf else []

    def without_open(s, z0, z1):
        for r in open_rects:
            s = solid_sub(s, box(r[0], r[1], z0 - 1, r[2], r[3], z1 + 1))
        return s

    if rf and rf["ties"]:
        # Bretter auf den Zangen zwischen den Pfetten, Dämmung zwischen den Zangen, darunter
        # die Bekleidung von Schräge zu Schräge; die Wechsel lassen ihre Öffnung frei
        ti = rf["ties"]
        y0, y1 = m.T_OUT + u_pi, m.HOUSE_D - m.T_OUT - u_pi
        deck = box(m.T_OUT, y0, z_tt, m.HOUSE_W - m.T_OUT, y1, z_tt + ti["deck"])
        for w in trims:
            deck = solid_sub(deck, box(w["xa"] + ti["b"], w["y0"], z_tt - 1, w["xb"] - ti["b"], w["y1"], z_tt + ti["deck"] + 1))
        add("DG", "Spitzboden Bretter", "slab", rf["tag"], without_flues(without_open(deck, z_tt, z_tt + ti["deck"])))
        if ti["insulation"]:
            ins = box(m.T_OUT, y0, z_tb, m.HOUSE_W - m.T_OUT, y1, z_tt)
            for x in sp_x:
                ins = solid_sub(ins, box(x - ti["b"], y0 - 1, z_tb - 1, x + rb + ti["b"], y1 + 1, z_tt + 1))
            for w in trims:
                ins = solid_sub(ins, box(w["xa"] + ti["b"], w["y0"] - rb, z_tb - 1, w["xb"] - ti["b"], w["y1"] + rb, z_tt + 1))
            add("DG", "Dämmung zwischen den Zangen", "slab", rf["tag"], without_flues(without_open(ins, z_tb, z_tt)))
        if ti["lining"] > 0:
            u_f = (z_ceil - z_k) / tr   # wo die Decke auf die Unterkante der Sparren trifft
            lining = box(m.T_OUT, m.T_OUT + u_f, z_ceil, m.HOUSE_W - m.T_OUT, m.HOUSE_D - m.T_OUT - u_f, z_tb)
            for w in trims:
                lining = solid_sub(lining, box(w["xa"] + ti["b"], w["y0"], z_ceil - 1, w["xb"] - ti["b"], w["y1"], z_tb + 1))
            add("DG", "Gipskarton unter den Zangen", "slab", rf["tag"], without_flues(without_open(lining, z_ceil, z_tb)))
    elif rf:
        # zwischen den Mittelpfetten
        add("DG", "Holzbalkendecke Spitzboden", "slab", "B", without_flues(without_open(
            box(m.T_OUT, m.T_OUT + u_pi, m.OG_CEIL, m.HOUSE_W - m.T_OUT, m.HOUSE_D - m.T_OUT - u_pi, m.OG_CEIL + 200),
            m.OG_CEIL, m.OG_CEIL + 200)))
    else:
        ys_ = m.T_OUT + (m.OG_CEIL - (m.Z_OG + m.KNIESTOCK)) / m.tan_roof() + 100
        add("DG", "Holzbalkendecke Spitzboden", "slab", "B",
            without_flues(box(m.T_OUT, ys_, m.OG_CEIL, m.HOUSE_W - m.T_OUT, m.HOUSE_D - ys_, m.OG_CEIL + 200)))
    if rf and rf["cladding"] > 0:
        # Gipskarton unter den Sparren, Dämmung dazwischen: von der Traufwand bis zu den Pfetten,
        # über den offenen Räumen bis zum First - 200 mm über ihre Kanten, über die Wände um sie;
        # Gauben, Wechsel, Pfetten und Kamine bleiben frei
        ct = rf["cladding"]
        z_top = zr(u_r) + dz_t + 1000
        y_in = m.HOUSE_D - m.T_OUT

        def sheet(side, x0, x1, ua, ub):
            return band(side, x0, x1, ua, ub, zr(ua) - ct, zr(ub) - ct, zr(ua), zr(ub))
        clad = []
        for side in ("S", "N"):
            clad = solid_union(clad, sheet(side, m.T_OUT, m.HOUSE_W - m.T_OUT, 0, u_pn))
            for r in open_rects:
                ra, rz = (r[1] - m.T_OUT, r[3] - m.T_OUT) if side == "S" else (y_in - r[3], y_in - r[1])
                ua, ub = max(0, ra - 200), min(u_r, rz + 200)
                if ua < ub:
                    clad = solid_union(clad, sheet(side, max(m.T_OUT, r[0] - 200), min(m.HOUSE_W - m.T_OUT, r[2] + 200), ua, ub))
        # in einer Gaube: unter ihren Sparren von der Front bis dorthin, wo die ausgewechselten
        # Sparren wieder beginnen, dort lotrecht hinunter bis zur Bekleidung unter den Hauptsparren.
        # Die Sparrenstummel unter der Front (bei z_c abgeschnitten, enden, wo ihre Unterkante z_c
        # erreicht) bleiben eingekastet: Bekleidung darunter, Brett darauf; die Randsparren
        # bekommen ein Brett an der Innenseite.
        u_lo = min(u_pn - 500, u_tb - 100) if rf["ties"] else u_pn - 500
        u_s = hr / tr
        for d in dormers:
            xa, xb = d["x0"] + rb, d["x1"] - rb
            u1 = min(u_lo, d["u_a"])
            tf = d["front_t"]
            clad = solid_sub(clad, band(d["side"], xa, xb, u_s, u1, m.Z_OG, m.Z_OG, z_top, z_top))
            clad = solid_union(clad, band(d["side"], xa, xb, tf, u_s, z_c, z_c, z_c + ct, z_c + ct))
            clad = solid_union(clad, band(d["side"], xa, xb, tf, u1, zd(d, tf) - ct, zd(d, u1) - ct,
                                          zd(d, tf), zd(d, u1)))
            # senkrechtes Brett vor den Sparrenenden (bei u1), nicht in deren Ebene
            clad = solid_union(clad, band(d["side"], xa, xb, u1 - ct, u1, zr(u1 - ct) - ct, zr(u1) - ct,
                                          zd(d, u1) - ct, zd(d, u1) - ct))
            for s0, s1 in ((xa, xa + ct), (xb - ct, xb)):
                clad = solid_union(clad, band(d["side"], s0, s1, tf, u1, zr(tf) - ct, zr(u1) - ct,
                                              zr(tf) + hr, zr(u1) + hr))
        for w in trims:
            clad = solid_sub(clad, band(w["side"], w["xa"], w["xb"], w["ua"], w["ub"], m.Z_OG, m.Z_OG, z_top, z_top))
        add("DG", "Gipskarton unter den Sparren", "slab", rf["tag"], without_flues(solid_sub(clad, purlin_cut)))
    # die Köpfe beginnen, wo die OG-Wände enden - darunter ist der Kamin als Wände gezeichnet
    for c, f in zip(m.CHIMNEYS, flues):
        add("DACH", c["name"], "wall", c["tag"], solid_sub(f, under_roof_g))

    # ------------------------------------------------------------------ Garage
    done = []
    for w in sorted([w for w in m.WALLS if w["floor"] == "GAR"], key=wall_priority):
        s = wall_solid(w, m.GAR_Z0, m.garage_roof_z((w["y0"] + w["y1"]) / 2))
        for d in done:
            s = solid_sub(s, d)
        add("GAR", w["name"], "wall", w["tag"], s,
            tragend=True if w.get("tragend") is None else w["tragend"])
        done.append(s)
        for name, kind, tag, p in panels(w, m.GAR_Z0):
            add("GAR", name, kind, tag, p)
    gy0, gy1 = m.GAR_Y[0] - 300, m.GAR_Y[1] + 300
    add("GAR", "Garagendach (4 %, Lagenpappe)", "roof", "B",
        prism(m.GAR_X[0] - 300, 0, gy0, gy1, m.garage_roof_z(gy0), m.garage_roof_z(gy1),
              m.garage_roof_z(gy0) + 220, m.garage_roof_z(gy1) + 220))
    add("GAR", "Garagenboden", "slab", "B",
        box(m.GAR_X[0], m.GAR_Y[0], m.GAR_Z0 - 160, m.GAR_X[1], m.GAR_Y[1], m.GAR_Z0))
    add("GAR", "Vordach Garagen (8000×2500)", "roof", "A",
        box(m.GAR_X[0], m.GAR_Y[0] - 2500, m.GAR_Z0 + m.GAR_H_FRONT,
            m.GAR_X[0] + 8000, m.GAR_Y[0], m.GAR_Z0 + m.GAR_H_FRONT + 200))

    return dict(prims=parts, meta=dict(
        variant=variant, version=version, generatedAt=dt.date.today().isoformat(), note=note,
        house_w=m.HOUSE_W, house_d=m.HOUSE_D, ridge=zu(ridge), source="build_scene_lite.py"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--variant", choices=("ist", "aktuell", "soll"), default="ist")
    ap.add_argument("--version", help="model version, always increase it "
                    "(default: the version in the house file)")
    ap.add_argument("--note", help="short note shown in the app (default: from the house file)")
    ap.add_argument("--out", help=f"output file (default {MODELS}/<variant>.json)")
    args = ap.parse_args()

    import hausdatei
    m = hausdatei.module(args.variant)
    version = args.version or m.SOURCE["version"]
    note = m.SOURCE.get("note", "") if args.note is None else args.note
    scene = build(m, args.variant, version, note)
    out = pathlib.Path(args.out) if args.out else MODELS / f"{args.variant}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(scene, separators=(",", ":")))
    print(f"{out}: {len(scene['prims'])} Bauteile, "
          f"{sum(len(p['t']) // 3 for p in scene['prims'])} Dreiecke, "
          f"{out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
