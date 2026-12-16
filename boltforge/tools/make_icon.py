#!/usr/bin/env python3
"""Draws the BoltForge app icon (a colorful hex nut around a bolt end) and writes AppIcon-1024.png + AppIcon.icns.
Usage: python3 make_icon.py [output_dir]      (needs Pillow + numpy)"""
import math, struct, sys, io, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 2048                      # supersampled canvas; downscaled to 1024 at the end
OUT = sys.argv[1] if len(sys.argv) > 1 else "."

def lerp(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def hexcol(h): h = h.lstrip("#"); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def gradient(size, stops, angle_deg):
    """Linear gradient image. stops = [(pos, (r,g,b)), ...]; angle 90 = top->bottom."""
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a = math.radians(angle_deg)
    d = (xx - w / 2) * math.cos(a) + (yy - h / 2) * math.sin(a)
    t = (d - d.min()) / (d.max() - d.min())
    out = np.zeros((h, w, 3), np.float32)
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        m = (t >= p0) & (t <= p1)
        f = ((t - p0) / (p1 - p0))[m][:, None]
        out[m] = np.array(c0) + (np.array(c1) - np.array(c0)) * f
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGB")

def radial(size, center, radius, c_in, c_out):
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = np.clip(np.hypot(xx - center[0], yy - center[1]) / radius, 0, 1)[..., None]
    out = np.array(c_in) + (np.array(c_out) - np.array(c_in)) * t
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGB")

def paste_masked(base, fill, mask): base.paste(fill, (0, 0), mask)

def poly_mask(points):
    m = Image.new("L", (S, S), 0); ImageDraw.Draw(m).polygon(points, fill=255); return m
def circle_mask(cx, cy, r):
    m = Image.new("L", (S, S), 0); ImageDraw.Draw(m).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255); return m
def shift(img, dx, dy): return img.transform(img.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy))

canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))

# ---- tile: macOS-style rounded square (artwork 824/1024 of the canvas) with a cyan -> blue -> violet gradient
m = int(S * 100 / 1024); tile = (m, m, S - m, S - m); rad = int((S - 2 * m) * 0.2237)
tile_mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(tile_mask).rounded_rectangle(tile, radius=rad, fill=255)
# soft drop shadow under the tile
sh = shift(tile_mask, 0, int(S * 0.012)).filter(ImageFilter.GaussianBlur(S * 0.012))
canvas.paste(Image.new("RGBA", (S, S), (0, 0, 40, 150)), (0, 0), sh.point(lambda v: int(v * 0.55)))
bg = gradient((S, S), [(0, hexcol("#22D3EE")), (0.5, hexcol("#3B82F6")), (1, hexcol("#7C3AED"))], 60)
paste_masked(canvas, bg, tile_mask)
# glossy highlight on the upper half of the tile
gloss = Image.new("L", (S, S), 0)
ImageDraw.Draw(gloss).ellipse([m - S * 0.25, m - S * 0.62, S - m + S * 0.25, S * 0.46], fill=70)
gloss = gloss.filter(ImageFilter.GaussianBlur(S * 0.01))
g = Image.composite(gloss, Image.new("L", (S, S), 0), tile_mask)
canvas.paste(Image.new("RGBA", (S, S), (255, 255, 255, 255)), (0, 0), g)

# ---- hex nut
cx = cy = S / 2
R = S * 0.315                      # outer circumradius
Rin = R * 0.84                     # inner face circumradius (the chamfer ring sits between)
def hexpts(r, rot=math.pi / 6):    # pointy-top hexagon
    return [(cx + r * math.cos(rot + k * math.pi / 3), cy + r * math.sin(rot + k * math.pi / 3)) for k in range(6)]
outer, inner = hexpts(R), hexpts(Rin)

# nut shadow
nut_all = poly_mask(outer)
nsh = shift(nut_all, 0, S * 0.022).filter(ImageFilter.GaussianBlur(S * 0.02))
canvas.paste(Image.new("RGBA", (S, S), (10, 10, 60, 255)), (0, 0), nsh.point(lambda v: int(v * 0.6)))

base_dark, base_light = hexcol("#C2410C"), hexcol("#FDBA74")
light_dir = math.radians(-120)      # light from the upper left
for k in range(6):
    quad = [outer[k], outer[(k + 1) % 6], inner[(k + 1) % 6], inner[k]]
    mid = math.atan2((quad[0][1] + quad[1][1]) / 2 - cy, (quad[0][0] + quad[1][0]) / 2 - cx)
    f = 0.5 + 0.5 * math.cos(mid - light_dir)          # 1 facing the light, 0 facing away
    col = lerp(base_dark, base_light, f ** 0.9)
    paste_masked(canvas, Image.new("RGB", (S, S), tuple(int(c) for c in col)), poly_mask(quad))
# flat top face with a warm radial gradient
face = radial((S, S), (cx - R * 0.25, cy - R * 0.3), R * 1.35, hexcol("#FFE08A"), hexcol("#F97316"))
paste_masked(canvas, face, poly_mask(inner))
# crisp edge lines
d = ImageDraw.Draw(canvas)
d.polygon(outer, outline=(124, 45, 18, 255), width=int(S * 0.004))
d.polygon(inner, outline=(255, 237, 190, 200), width=int(S * 0.003))

# ---- bore with the bolt end inside
rb = R * 0.60
bore = radial((S, S), (cx, cy), rb, hexcol("#0B1030"), hexcol("#1E3A8A"))
paste_masked(canvas, bore, circle_mask(cx, cy, rb))
# thread ticks around the bolt
rt0, rt1 = R * 0.43, R * 0.53
for k in range(60):
    a = 2 * math.pi * k / 60
    shade = 0.5 + 0.5 * math.cos(a - light_dir)
    col = tuple(int(c) for c in lerp(hexcol("#475569"), hexcol("#E2E8F0"), shade)) + (255,)
    d.line([(cx + rt0 * math.cos(a), cy + rt0 * math.sin(a)), (cx + rt1 * math.cos(a), cy + rt1 * math.sin(a))],
           fill=col, width=int(S * 0.0075))
# bolt end disc (silver) with a hex-key socket
rd = R * 0.45
disc = radial((S, S), (cx - rd * 0.35, cy - rd * 0.4), rd * 1.5, hexcol("#F8FAFC"), hexcol("#94A3B8"))
paste_masked(canvas, disc, circle_mask(cx, cy, rd))
d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], outline=(71, 85, 105, 255), width=int(S * 0.004))
sock = [(cx + R * 0.2 * math.cos(k * math.pi / 3), cy + R * 0.2 * math.sin(k * math.pi / 3)) for k in range(6)]
paste_masked(canvas, gradient((S, S), [(0, hexcol("#0F172A")), (1, hexcol("#334155"))], 60), poly_mask(sock))
d.polygon(sock, outline=(203, 213, 225, 220), width=int(S * 0.003))

# ---- export
final = canvas.resize((1024, 1024), Image.LANCZOS)
final.save(os.path.join(OUT, "AppIcon-1024.png"))

def png_bytes(px):
    b = io.BytesIO(); final.resize((px, px), Image.LANCZOS).save(b, "PNG"); return b.getvalue()

# .icns: PNG-compressed entries (readable by macOS 10.7+)
entries = [(b"icp4", 16), (b"icp5", 32), (b"icp6", 64), (b"ic07", 128), (b"ic08", 256), (b"ic09", 512),
           (b"ic10", 1024), (b"ic11", 32), (b"ic12", 64), (b"ic13", 256), (b"ic14", 512)]
body = b"".join(t + struct.pack(">I", 8 + len(p)) + p for t, p in ((t, png_bytes(px)) for t, px in entries))
with open(os.path.join(OUT, "AppIcon.icns"), "wb") as f:
    f.write(b"icns" + struct.pack(">I", 8 + len(body)) + body)
print("wrote", os.path.join(OUT, "AppIcon-1024.png"), "and AppIcon.icns")
