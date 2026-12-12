"""Gera public/brand-sprite.png (sprite único de logos das marcas) + src/lib/brand-sprite.json.

Cada marca da base importada do Procon-SP vira um tile de 112x112 num grid de
8 colunas. A logo real vem do favicon em alta resolução do site oficial da
marca (serviço público de favicons do Google); sem logo acessível, usa-se um
monograma gerado localmente. Resultado: a página faz UM único GET de imagem
e recorta cada marca via CSS (background-position).

Uso: python3 scripts/build-brand-sprite.py
"""
import hashlib
import io
import json
import re
import unicodedata
import urllib.request
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
COLS = 8
CELL = 112
LOGO_BOX = 84

DOMAINS = {
    "bmw-automoveis": "bmw.com.br", "bmw": "bmw.com.br", "bmw-motocicletas": "bmw-motorrad.com.br",
    "fiat": "fiat.com.br", "mercedes-benz": "mercedes-benz.com", "mercedes-bens": "mercedes-benz.com",
    "volkswagen": "volkswagen.com.br", "ford": "ford.com", "chevrolet": "chevrolet.com.br",
    "audi": "audi.com.br", "volvo": "volvo.com.br", "jeep": "jeep.com",
    "honda-automoveis": "honda.com.br", "porsche": "porsche.com", "land-rover": "landrover.com.br",
    "citroen": "citroen.com.br", "toyota": "toyota.com.br", "peugeot": "peugeot.com.br",
    "subaru": "subaru.com.br", "ram": "ram.com.br", "nissan": "nissan.com.br",
    "renault": "renault.com.br", "mitsubishi": "mitsubishi-motors.com.br",
    "hyundai": "hyundai.com.br", "chrysler": "chrysler.com", "jaguar": "jaguar.com.br",
    "dodge": "dodge.com", "lexus": "lexus.com.br", "kia": "kia.com.br",
    "ducati": "ducati.com", "aston-martin": "astonmartin.com", "agrale": "agrale.com.br",
    "caoa-chery": "caoachery.com.br", "chery": "chery.com.br", "maserati": "maserati.com",
    "mini": "mini.com.br", "suzuki-automoveis": "suzuki.com.br", "suzuki": "suzuki.com.br",
    "amg": "mercedes-amg.com", "bentley": "bentleymotors.com", "smart": "smart.com",
    "troller": "troller.com.br", "ferrari": "ferrari.com", "mclaren": "mclaren.com",
    "makita": "makita.com.br", "ktm": "ktm.com", "burigotto": "burigotto.com.br",
    "lifan-motors": "lifanmotors.com.br", "galzerano": "galzerano.com.br",
    "chicco": "chicco.com.br", "volare": "volare.com.br", "stihl": "stihl.com.br",
    "daewoo": "daewoo.com.br", "jac": "jacmotors.com.br",
}


def slugify(raw: str) -> str:
    ascii_text = unicodedata.normalize("NFD", raw).encode("ascii", "ignore").decode()
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()))[:80]


def brand_groups():
    data = json.loads((ROOT / "src/lib/recall-campaigns.json").read_text())
    counts: dict[str, list] = {}
    names: dict[str, str] = {}
    for campaign in data["campaigns"]:
        brand = (campaign.get("brand") or "").strip()
        if not brand:
            continue
        slug = slugify(brand)
        counts.setdefault(slug, []).append(campaign)
        names.setdefault(slug, brand.title() if brand.isupper() else brand)
    groups = [(slug, names[slug], campaigns) for slug, campaigns in counts.items()]
    groups.sort(key=lambda g: (-len(g[2]), g[1].lower()))
    return groups


def fetch_logo(domain: str) -> Image.Image | None:
    url = f"https://www.google.com/s2/favicons?domain={domain}&sz=128"
    req = urllib.request.Request(url, headers={"User-Agent": "consulta.dev.br/brand-sprite"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = resp.read()
        img = Image.open(io.BytesIO(data))
        img.load()
        if img.width < 32:  # favicon genérico/minúsculo do serviço = sem logo útil
            return None
        return img.convert("RGBA")
    except Exception:
        return None


def contain(img: Image.Image, box: int) -> Image.Image:
    scale = min(box / img.width, box / img.height)
    size = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
    return img.resize(size, Image.LANCZOS)


def monogram_tile(name: str, slug: str) -> Image.Image:
    tile = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
    digest = hashlib.sha256(slug.encode()).digest()
    bg = (200 + digest[0] % 40, 205 + digest[1] % 40, 215 + digest[2] % 30)
    draw = ImageDraw.Draw(tile)
    draw.rounded_rectangle([18, 28, CELL - 18, CELL - 28], radius=18, fill=bg + (255,))
    initials = "".join(word[0] for word in re.findall(r"[A-Za-zÀ-ÿ]+", name)[:2]).upper() or "?"
    try:
        font = ImageFont.load_default(size=34)
    except TypeError:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), initials, font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((CELL - w) / 2 - bbox[0], (CELL - h) / 2 - bbox[1]), initials, font=font, fill=(45, 60, 80, 255))
    return tile


def main() -> None:
    groups = brand_groups()
    rows = (len(groups) + COLS - 1) // COLS
    sprite = Image.new("RGBA", (COLS * CELL, rows * CELL), (255, 255, 255, 255))
    positions: dict[str, list[int]] = {}
    with_logo = 0
    for index, (slug, name, _campaigns) in enumerate(groups):
        col, row = index % COLS, index // COLS
        positions[slug] = [col, row]
        domain = DOMAINS.get(slug)
        logo = fetch_logo(domain) if domain else None
        tile = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
        if logo is not None:
            with_logo += 1
            fitted = contain(logo, LOGO_BOX)
            tile.alpha_composite(fitted, ((CELL - fitted.width) // 2, (CELL - fitted.height) // 2))
        else:
            tile = monogram_tile(name, slug)
        sprite.alpha_composite(tile, (col * CELL, row * CELL))

    out_png = ROOT / "public/brand-sprite.png"
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sprite.convert("RGB").save(out_png, optimize=True)
    (ROOT / "src/lib/brand-sprite.json").write_text(
        json.dumps({"cell": CELL, "cols": COLS, "rows": rows, "total": len(groups), "positions": positions}, indent=2) + "\n"
    )
    print(f"Sprite: {len(groups)} marcas ({with_logo} com logo real, {len(groups) - with_logo} monogramas) -> {out_png} ({COLS * CELL}x{rows * CELL})")


if __name__ == "__main__":
    main()
