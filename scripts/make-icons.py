"""Monta o ícone do app em assets/: um leque de cartas saindo do grimório.

    python scripts/make-icons.py

scripts/logo/grimoire.jpg   o livro (gerado por IA)
scripts/logo/card-back.png  o verso oficial das cartas de Magic, (c) Wizards of the Coast
"""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "assets"
SIZE = 1024
S = 2  # desenha maior e reduz, para bordas lisas
COLORS = ["#86BDE8", "#AC9DB5", "#F6ECC9", "#EA8468", "#7CC192"]
GOLD = (255, 196, 92)
STEP = 14  # graus entre uma carta e outra

BOOK = Image.open(ROOT / "logo" / "grimoire.jpg").convert("RGB")
BACK = Image.open(ROOT / "logo" / "card-back.png").convert("RGBA")


def clear(n):
    return Image.new("RGBA", (n, n), (0, 0, 0, 0))


def rounded(w, h, fill, radius=0.055):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, w - 1, h - 1), radius=int(w * radius), fill=fill)
    return img


def card_back(w, h, rim):
    """O verso oficial com um filete da cor daquela carta."""
    edge = max(2, int(w * 0.022))
    card = rounded(w, h, rim, 0.07)
    art = BACK.resize((w - 2 * edge, h - 2 * edge), Image.LANCZOS)
    card.alpha_composite(art, (edge, edge))
    return card


def mono_card(w, h, middle):
    card = rounded(w, h, "#FFFFFF", 0.09)
    if middle:  # o oval do verso, vazado
        d = ImageDraw.Draw(card)
        d.ellipse((w * 0.2, h * 0.16, w * 0.8, h * 0.84), fill=(0, 0, 0, 0))
        d.ellipse((w * 0.29, h * 0.23, w * 0.71, h * 0.77), fill="#FFFFFF")
    return card


def fan(height, center_y, mono=False):
    """Cinco cartas giradas em torno de um ponto abaixo delas. Medidas em fração do ícone."""
    n = SIZE * S
    canvas = clear(n)
    h = int(n * height)
    w = int(h * 745 / 1040)
    radius = h * 0.80
    cx, cy = n / 2, n * center_y + radius
    for i in (0, 4, 1, 3, 2):  # a do meio por cima
        angle = (i - 2) * STEP
        x, y = cx + radius * sin(radians(angle)), cy - radius * cos(radians(angle))

        def place(img):
            pad = Image.new("RGBA", (img.width + 40, img.height + 40), (0, 0, 0, 0))
            pad.paste(img, (20, 20))
            rot = pad.rotate(-angle, expand=True, resample=Image.BICUBIC)
            layer = clear(n)
            layer.paste(rot, (int(x - rot.width / 2), int(y - rot.height / 2)))
            return layer

        if mono:
            # Recorta o contorno da carta de cima nas de baixo.
            cut = place(rounded(int(w * 1.10), int(h * 1.12), "#FFFFFF", 0.09)).getchannel("A")
            canvas.putalpha(ImageChops.subtract(canvas.getchannel("A"), cut))
            canvas.alpha_composite(place(mono_card(w, h, i == 2)))
        else:
            shadow = place(rounded(w, h, (0, 0, 0, 190))).filter(ImageFilter.GaussianBlur(n * 0.012))
            canvas.alpha_composite(shadow)
            canvas.alpha_composite(place(card_back(w, h, COLORS[i])))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS)


def fade_bottom(img, start, end):
    """Some aos poucos entre as duas alturas: a carta se desfaz na luz do livro."""
    ramp = Image.new("L", (1, SIZE))
    for y in range(SIZE):
        t = min(1, max(0, (y / SIZE - start) / (end - start)))
        ramp.putpixel((0, y), int(255 * (1 - t)))
    out = img.copy()
    out.putalpha(ImageChops.multiply(img.getchannel("A"), ramp.resize((SIZE, SIZE))))
    return out


def glow(box, color, alpha, blur):
    img = clear(SIZE)
    ImageDraw.Draw(img).ellipse([v * SIZE for v in box], fill=(*color, alpha))
    return img.filter(ImageFilter.GaussianBlur(SIZE * blur))


def scene(scale, drop):
    """O livro sobre o verde do fundo, com as bordas da imagem dissolvidas nele."""
    base = Image.new("RGBA", (SIZE, SIZE), (*BOOK.resize((1, 1), Image.BOX, (0, 0, 60, 60)).getpixel((0, 0)), 255))
    side = int(SIZE * scale)
    mask = Image.new("L", (side, side), 0)
    m = int(side * 0.05)
    ImageDraw.Draw(mask).rectangle((m, m, side - m, side - m), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(side * 0.025))
    at = ((SIZE - side) // 2, int((SIZE - side) / 2 + SIZE * drop))
    base.paste(BOOK.resize((side, side), Image.LANCZOS), at, mask)
    return base


def cards(height, center_y, fade):
    """Leque com o brilho do livro por trás e na base."""
    return fade_bottom(fan(height, center_y), *fade)


# Ícone inteiro (lojas, web e Android antigo).
icon = scene(1.08, 0.02)
icon.alpha_composite(glow((0.12, 0.08, 0.88, 0.80), GOLD, 120, 0.09))
icon.alpha_composite(cards(0.52, 0.385, (0.53, 0.645)))
icon.alpha_composite(glow((0.28, 0.58, 0.72, 0.72), GOLD, 130, 0.045))
icon.convert("RGB").save(ASSETS / "icon.png")
icon.resize((96, 96), Image.LANCZOS).save(ASSETS / "favicon.png")

# Ícone adaptável: o Android mostra só os 66% do meio e move as duas camadas.
back = scene(0.70, 0.015)
back.alpha_composite(glow((0.24, 0.22, 0.76, 0.70), GOLD, 120, 0.07))
back.convert("RGB").save(ASSETS / "android-icon-background.png")
front = cards(0.335, 0.425, (0.515, 0.592))
front.alpha_composite(glow((0.36, 0.555, 0.64, 0.645), GOLD, 120, 0.03))
front.save(ASSETS / "android-icon-foreground.png")
fan(0.335, 0.47, mono=True).save(ASSETS / "android-icon-monochrome.png")

fan(0.50, 0.46).save(ASSETS / "splash-icon.png")
