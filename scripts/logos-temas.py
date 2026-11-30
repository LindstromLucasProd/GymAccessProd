"""Arma los logos de cada tema de color (public/temas) a partir de los originales (docs/diseño/logos-2b-colores).

Los originales traen mucho margen y la version para fondo oscuro viene con el fondo pintado: aca se recortan y se les saca.
Correr desde la raiz del proyecto:  python scripts/logos-temas.py   (necesita Pillow)
"""
from pathlib import Path

from PIL import Image

ORIGEN = Path('docs/diseño/logos-2b-colores')
DESTINO = Path('public/temas')
FONDO_OSCURO = (11, 11, 11)


def abrir(ruta):
    return Image.open(ruta).convert('RGBA')


def sin_fondo(sobre_oscuro, mascara):
    """Saca el fondo oscuro usando la transparencia de la version transparente (mismo dibujo)."""
    salida = []
    for (r, g, b, _), a in zip(sobre_oscuro.getdata(), mascara.getdata()):
        if a == 0:
            salida.append((0, 0, 0, 0))
            continue
        f = a / 255
        color = (min(255, max(0, round((c - fondo * (1 - f)) / f))) for c, fondo in zip((r, g, b), FONDO_OSCURO))
        salida.append((*color, a))
    img = Image.new('RGBA', sobre_oscuro.size)
    img.putdata(salida)
    return img


def guardar(img, caja, alto, ruta):
    recorte = img.crop(caja)
    ancho = round(recorte.width * alto / recorte.height)
    recorte.resize((ancho, alto), Image.LANCZOS).save(ruta, optimize=True)


for carpeta in sorted(p for p in ORIGEN.iterdir() if p.is_dir()):
    salida = DESTINO / carpeta.name
    salida.mkdir(parents=True, exist_ok=True)
    claro = abrir(carpeta / 'gymaccess-logo-fondo-transparente-tinta-negra.png')
    oscuro = sin_fondo(abrir(carpeta / 'gymaccess-logo-sobre-oscuro.png'), claro.getchannel('A'))
    caja = claro.getchannel('A').getbbox()
    guardar(claro, caja, 112, salida / 'logo-claro.png')
    guardar(oscuro, caja, 112, salida / 'logo-oscuro.png')
    simbolo = abrir(carpeta / 'gymaccess-simbolo.png')
    guardar(simbolo, simbolo.getchannel('A').getbbox(), 160, salida / 'simbolo.png')
    print(carpeta.name, 'listo')
