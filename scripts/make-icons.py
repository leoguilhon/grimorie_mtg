"""Desenha o ícone do app (um leque de cinco cartas, uma por cor) em assets/.

    python scripts/make-icons.py
"""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "assets"
COLORS = ["#86BDE8", "#AC9DB5", "#F6ECC9", "#EA8468", "#7CC192"]
BG_TOP, BG_BOTTOM = (34, 56, 47), (12, 20, 17)
S = 2  # desenha maior e reduz, para bordas lisas


def card(w, h, fill, outline):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=int(w * 0.12), fill=outline)
    m = int(w * 0.055)
    d.rounded_rectangle((m, m, w - 1 - m, h - 1 - m), radius=int(w * 0.08), fill=fill)
    return img


def fan(size, scale, mono=False, gap=(12, 20, 17, 255)):
    """Cinco cartas giradas em torno de um ponto abaixo delas."""
    n = size * S
    canvas = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    w, h = int(n * 0.30 * scale), int(n * 0.42 * scale)
    radius = h * 0.66
    cx, cy = n / 2, n / 2 + radius - h * 0.10
    order = [0, 4, 1, 3, 2]  # a do meio por cima
    for i in order:
        a = radians((i - 2) * 16)
        fill = "#FFFFFF" if mono else COLORS[i]
        c = card(w, h, fill, (0, 0, 0, 0) if mono else gap)
        d = ImageDraw.Draw(c)
        r = w * 0.17
        hole = (0, 0, 0, 0) if mono else (22, 33, 28, 255)
        x, y = w / 2, h * 0.40
        if i == 2:
            d.polygon([(x, y - r * 1.5), (x + r, y), (x, y + r * 1.5), (x - r, y)], fill=hole)
        # Margem transparente, para o giro não serrilhar a borda.
        pad = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0))
        pad.paste(c, (20, 20))
        rot = pad.rotate(-(i - 2) * 16, expand=True, resample=Image.BICUBIC)
        px = cx + radius * sin(a) - rot.width / 2
        py = cy - radius * cos(a) - rot.height / 2
        if mono:
            # Recorta o contorno da carta de cima nas de baixo.
            cut = card(w, h, "#FFFFFF", "#FFFFFF").resize((int(w * 1.07), int(h * 1.05)))
            cut = cut.rotate(-(i - 2) * 16, expand=True, resample=Image.BICUBIC)
            mask = Image.new("L", (n, n), 0)
            mask.paste(cut.getchannel("A"), (int(cx + radius * sin(a) - cut.width / 2), int(cy - radius * cos(a) - cut.height / 2)))
            canvas = Image.composite(Image.new("RGBA", (n, n), (0, 0, 0, 0)), canvas, mask)
        layer = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        layer.paste(rot, (int(px), int(py)))
        canvas = Image.alpha_composite(canvas, layer)
    return canvas.resize((size, size), Image.LANCZOS)


def background(size):
    img = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / size
        d.line((0, y, size, y), fill=tuple(int(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)))
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((size * 0.2, size * 0.12, size * 0.8, size * 0.72), fill=(240, 169, 59, 60))
    img.paste(glow.filter(ImageFilter.GaussianBlur(size * 0.12)), (0, 0), glow.filter(ImageFilter.GaussianBlur(size * 0.12)))
    return img.convert("RGBA")


icon = Image.alpha_composite(background(1024), fan(1024, 1.22))
icon.convert("RGB").save(ASSETS / "icon.png")
icon.resize((96, 96), Image.LANCZOS).save(ASSETS / "favicon.png")
background(1024).convert("RGB").save(ASSETS / "android-icon-background.png")
fan(1024, 0.92).save(ASSETS / "android-icon-foreground.png")
fan(1024, 0.92, mono=True).save(ASSETS / "android-icon-monochrome.png")
fan(1024, 1.4, gap=(14, 22, 19, 255)).save(ASSETS / "splash-icon.png")
