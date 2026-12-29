"""Genera las texturas y trazos propios de assets/ (papel, tinta, marcos, pips). Uso: python3 tools/arte.py"""
import random, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
A = Path(__file__).resolve().parent.parent / "assets"
rng = np.random.default_rng(1951)
random.seed(1951)

def ruido(w, h, celda, oct=4):
    """Ruido suave de varias escalas, en 0..1, sin repetición."""
    t = np.zeros((h, w)); amp = 1; total = 0
    for _ in range(oct):
        gw, gh = max(2, w // celda + 2), max(2, h // celda + 2)
        im = Image.fromarray((rng.random((gh, gw)) * 255).astype("uint8")).resize((w, h), Image.BICUBIC)
        t += np.asarray(im) / 255 * amp; total += amp; amp *= .55; celda = max(2, celda // 2)
    t /= total
    return (t - t.min()) / (t.max() - t.min())

# Papel gris frío, con manchas y brochazos en diagonal
W, H = 1200, 1800
n = ruido(W, H, 320, 6)
L = 2400  # se gira un lienzo mayor y se recorta, para que no asomen las esquinas
fibra = Image.fromarray((rng.random((L, L)) * 255).astype("uint8")).resize((L * 2, L)).rotate(38, resample=Image.BICUBIC).crop((1800, 300, 1800 + W, 300 + H))
fibra = np.asarray(fibra.filter(ImageFilter.GaussianBlur(1))) / 255
v = 233 + (n - .5) * 17 + (fibra - .5) * 13
Image.fromarray(np.dstack([v, v - .5, v - 2]).clip(0, 255).astype("uint8")).save(A / "papel.webp", quality=72, method=6)

# Banda negra de tinta seca
n = ruido(1200, 700, 260, 6)
v = 27 + (n - .5) * 20 + (rng.random((700, 1200)) - .5) * 5
Image.fromarray(np.dstack([v, v, v + 1.5]).clip(0, 255).astype("uint8")).save(A / "negro.webp", quality=72, method=6)

# Tinta que avanza desde los bordes según cae la Conciencia. Son tiras: el CSS les da el ancho.
def tira(largo, ancho=96):
    grueso = ruido(ancho, largo, 110, 5)[:, :1] * .55 + ruido(ancho, largo, 34, 4)[:, :1] * .3
    fino = ruido(ancho, largo, 9, 3)
    campo = np.linspace(0, 1, ancho)[None, :] - (.12 + grueso) - (fino - .5) * .16
    im = np.zeros((largo, ancho, 4), "uint8"); im[..., :3] = (25, 25, 27); im[..., 3] = np.clip(.5 - campo * 14, 0, 1) * 255
    return Image.fromarray(im)
tira(1400).save(A / "tinta-izq.webp", quality=60, method=6)
tira(1400).transpose(Image.FLIP_LEFT_RIGHT).save(A / "tinta-der.webp", quality=60, method=6)
tira(1000).transpose(Image.ROTATE_90).save(A / "tinta-pie.webp", quality=60, method=6)

def borde_roto(x0, y0, x1, y1, amp, paso):
    n = max(2, int(max(abs(x1 - x0), abs(y1 - y0)) / paso)); r = []
    for i in range(n):
        f = i / n
        r.append((x0 + (x1 - x0) * f + (random.uniform(-amp, amp) if x0 == x1 else 0), y0 + (y1 - y0) * f + (random.uniform(-amp, amp) if y0 == y1 else 0)))
    return r
camino = lambda p: "M" + " ".join(f"{x:.1f} {y:.1f}" for x, y in p) + "Z"

# Línea a brocha bajo los títulos
arriba = borde_roto(0, 3, 600, 3, 1.2, 5); abajo = borde_roto(600, 7, 0, 7, 1.5, 5)
(A / "trazo.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 10" preserveAspectRatio="none"><path fill="#1c1c1d" d="{camino(arriba + abajo)}"/></svg>')

# Marco de viñeta para border-image (cortes de 12)
def cuadro(a, b, amp):
    return borde_roto(a, a, b, a, amp, 7) + borde_roto(b, a, b, b, amp, 7) + borde_roto(b, b, a, b, amp, 7) + borde_roto(a, b, a, a, amp, 7)
for nombre, color in (("marco", "#1c1c1d"), ("marco-rojo", "#a3161a")):
    (A / f"{nombre}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><path fill="{color}" fill-rule="evenodd" d="{camino(cuadro(2, 198, 1.1))}{camino(cuadro(8, 192, .9))}"/></svg>')

# Globo de texto para las puntuaciones
(A / "globo.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 58"><path fill="#fbfbf9" stroke="#1c1c1d" stroke-width="2.4" stroke-linejoin="round" d="M12 3C24 1.600 42 2 52 3c6 .6 9 3.500 9.400 9 .6 8 .5 14 0 21-.4 6-3.400 8.600-9 9L44 42.600C41 48 35 53 28 55.500c2.600-4 4-8 4.200-12.800L12 42.300C6 42 3 39 2.700 33 2.200 26 2.300 19 2.800 12.300 3.200 6.600 6 3.600 12 3Z"/></svg>')

# Puntos de los dados
P = {1: "c", 2: "ae", 3: "ace", 4: "abde", 5: "abcde", 6: "abdefg"}
XY = dict(a=(27, 27), b=(73, 27), c=(50, 50), d=(27, 73), e=(73, 73), f=(27, 50), g=(73, 50))
for k, s in P.items():
    (A / f"pips-{k}.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + "".join(f'<circle cx="{XY[c][0]}" cy="{XY[c][1]}" r="{15 if k == 1 else 10.5}"/>' for c in s) + "</svg>")
print({p.name: p.stat().st_size for p in sorted(A.glob("*.*"))})
