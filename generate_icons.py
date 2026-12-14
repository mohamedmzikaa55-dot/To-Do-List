"""Generate PNG PWA icons with only the Python standard library.

Draws a rounded indigo square, a translucent bar, and a thick white check.
Run: python generate_icons.py
"""
import math, struct, zlib
from pathlib import Path

OUT = Path(__file__).parent / "icons"
INDIGO = (79, 70, 229)
WHITE = (255, 255, 255)

def dist_to_segment(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    if dx == dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))

def in_rounded(x, y, s, inset, radius):
    lo, hi = inset, s - inset
    if not (lo <= x <= hi and lo <= y <= hi):
        return False
    cx = min(max(x, lo + radius), hi - radius)
    cy = min(max(y, lo + radius), hi - radius)
    if lo + radius <= x <= hi - radius or lo + radius <= y <= hi - radius:
        return True
    return math.hypot(x - cx, y - cy) <= radius

def render(size, path, maskable=False):
    # Maskable: fill whole canvas, keep glyph inside the 80% safe zone.
    inset = 0 if maskable else size * 0.0
    radius = size * (0.0 if maskable else 0.22)
    scale = 0.78 if maskable else 1.0
    off = (size - size * scale) / 2
    def pt(fx, fy): return off + fx * size * scale, off + fy * size * scale
    p1, p2, p3 = pt(0.20, 0.51), pt(0.40, 0.71), pt(0.80, 0.29)
    thick = size * 0.125 * (1 if not maskable else scale)
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            r = g = b = a_alpha = 0
            if in_rounded(x, y, size, inset, radius):
                r, g, b = INDIGO; a_alpha = 255
                d = min(dist_to_segment(x, y, p1[0], p1[1], p2[0], p2[1]),
                        dist_to_segment(x, y, p2[0], p2[1], p3[0], p3[1]))
                if d <= thick / 2:
                    r, g, b = WHITE
            raw += bytes((r, g, b, a_alpha))
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
           + chunk(b"IEND", b""))
    path.write_bytes(png)
    print("wrote", path, size)

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    render(192, OUT / "icon-192.png")
    render(512, OUT / "icon-512.png")
    render(512, OUT / "icon-maskable-512.png", maskable=True)
    render(180, OUT / "apple-touch-icon.png")
    render(64, OUT / "favicon-64.png")
