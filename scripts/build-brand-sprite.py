"""Gera public/brand-sprite.webp (sprite único de logos das marcas) + src/lib/brand-sprite.json.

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
    "hyundai": "hyundai.com.br", "chrysler": "chrysler.com", "jaguar": "jaguar.com",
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


def _open_remote(url: str) -> Image.Image | None:
    req = urllib.request.Request(url, headers={"User-Agent": "consulta.dev.br/brand-sprite"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = resp.read()
        img = Image.open(io.BytesIO(data))
        img.load()
        return img.convert("RGBA")
    except Exception:
        return None


def _usable(img: Image.Image | None, min_px: int = 40) -> Image.Image | None:
    if img is None or img.width < min_px or img.height < min_px:
        return None
    return img


def fetch_commons_logo(brand_name: str) -> Image.Image | None:
    """Wikimedia Commons: busca '... logo' e usa o thumbnail de 256px."""
    import urllib.parse

    query = urllib.parse.urlencode({
        "action": "query", "format": "json", "generator": "search",
        "gsrsearch": f"{brand_name} logo", "gsrnamespace": "6", "gsrlimit": "3",
        "prop": "imageinfo", "iiprop": "url|size", "iiurlwidth": "256",
    })
    try:
        req = urllib.request.Request(
            f"https://commons.wikimedia.org/w/api.php?{query}",
            headers={"User-Agent": "consulta.dev.br/brand-sprite"},
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None
    pages = (payload.get("query") or {}).get("pages") or {}
    # Prefere arquivos com "logo" no título; fotos de veículo/aviao não servem de logo.
    ordered = sorted(pages.values(), key=lambda pg: 0 if "logo" in (pg.get("title") or "").lower() else 1)
    for page in ordered:
        title_l = (page.get("title") or "").lower()
        if any(bad in title_l for bad in ("helicopter", "aircraft", "avião", "aviao")):
            continue
        for info in page.get("imageinfo") or []:
            thumb = info.get("thumburl")
            if thumb:
                img = _usable(_open_remote(thumb), 40)
                if img:
                    return img
    return None


DIRECT_LOGOS = {
    # URLs fornecidas para logos especificos (asset local em scripts/assets/ tem prioridade)
    "lifan-motors": ("https://www.carlogos.org/car-logos/lifan-logo.png", "raw"),
    "fiat": ("https://gkpb.com.br/wp-content/uploads/2020/07/novo-logo-flag-fiat-2020-1024x744.png", "raw"),
    "jac": ("https://images.seeklogo.com/logo-png/61/2/nuevo-jac-logo-png_seeklogo-610869.png", "raw"),
    "chery": ("https://logos-world.net/wp-content/uploads/2021/08/Chery-Logo.png", "raw"),
    "hyundai": ("https://logos-world.net/wp-content/uploads/2021/03/Hyundai-Logo-700x394.png", "raw"),
    "mercedes-benz": ("https://logos-world.net/wp-content/uploads/2020/05/Mercedes-Benz-Logo.png", "raw"),
    "bentley": ("https://logos-world.net/wp-content/uploads/2021/09/Bentley-Logo-500x281.png", "raw"),
    "amg": ("https://logos-world.net/wp-content/uploads/2021/03/AMG-Logo-700x394.png", "raw"),

    "jaguar": (
        "https://s2-g1.glbimg.com/kdvi7nc3C8RSRvboLIi5djNhfjY=/984x0/smart/filters:strip_icc()/i.s3.glbimg.com/v1/AUTH_59edd422c0c84a879bd37670ae4f538a/internal_photos/bs/2024/3/o/rulqrTSf61hd1ooDvKhA/jaguar-logo-1024x576.webp",
        "raw",
    ),
    "aston-martin": (
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTYwwVwOxMmHuS7-xi3FBR0UG2ex0ng5SmotY3GMSO5LA&s=10",
        "raw",
    ),
    "troller": (
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS9jF42ZuFDvEGedVxGN9fDpLdem3iXpTeWJP9egyI5vg&s=10",
        "raw",
    ),
    "changhe": (
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQQomPaUQCg2FYIHO6SLvHkbF9j8I34p5el_kXA51kD9A&s=10",
        "raw",
    ),

    "galzerano": ("https://www.galzerano.com.br/wp-content/uploads/Logotipo.webp", "raw"),
    "burigotto": (
        "https://www.burigotto.com/static/version1796200806/frontend/PegPerego/burigotto/pt_BR/images/logo.svg",
        "svg",
    ),
}


def fetch_local_asset(slug: str) -> Image.Image | None:
    """Asset local curado em scripts/assets/<slug>.png (prioridade máxima)."""
    local = ROOT / "scripts" / "assets" / f"{slug}.png"
    if not local.exists():
        return None
    try:
        img = Image.open(local)
        img.load()
        return _usable(img.convert("RGBA"), 40)
    except Exception:
        return None


def fetch_direct_logo(slug: str) -> Image.Image | None:
    """Logo oficial em URL direta conhecida (site/Wikipedia), por slug."""
    if slug == "stihl":
        try:
            req = urllib.request.Request(
                "https://pt.wikipedia.org/api/rest_v1/page/summary/Stihl",
                headers={"User-Agent": "consulta.dev.br/brand-sprite/1.0 (contato@consulta.dev.br)"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            thumb = (payload.get("thumbnail") or {}).get("source")
            return _usable(_open_remote(thumb), 40) if thumb else None
        except Exception:
            return None
    entry = DIRECT_LOGOS.get(slug)
    if not entry:
        return None
    url, kind = entry
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36",
            "Accept": "image/avif,image/webp,image/png,*/*",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = resp.read()
    except Exception:
        return None
    if kind == "svg":
        import subprocess
        import tempfile

        with tempfile.NamedTemporaryFile(suffix=".svg", delete=False) as tmp:
            tmp.write(data)
            svg_path = tmp.name
        png_path = svg_path + ".png"
        try:
            subprocess.run(
                ["magick", "-background", "white", "-density", "200", svg_path, "-resize", "256x256", png_path],
                check=True, timeout=30, capture_output=True,
            )
            img = Image.open(png_path)
            img.load()
            return _usable(img.convert("RGBA"), 40)
        except Exception:
            return None
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
        return _usable(img.convert("RGBA"), 40)
    except Exception:
        return None


def _open_browser(url: str):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36",
            "Accept": "image/avif,image/webp,image/png,*/*",
        },
    )
    return urllib.request.urlopen(req, timeout=15)


def fetch_listcarbrands(slug: str, brand_name: str) -> Image.Image | None:
    """Logo em alta da galeria listcarbrands.com (página '<marca>-logo')."""
    base = re.sub(r"-(automoveis|motocicletas)$", "", slug)
    if base == "mercedes-bens":
        base = "mercedes-benz"
    variants = []
    for v in [base, slug, slugify(brand_name), slugify(brand_name).split("-")[0], slugify(brand_name).split("-")[-1]]:
        if v and v not in variants:
            variants.append(v)
    for variant in variants:
        try:
            with _open_browser(f"https://listcarbrands.com/{variant}-logo/") as resp:
                html = resp.read().decode("utf-8", "ignore")
        except Exception:
            continue
        urls = re.findall(r'src="(https://listcarbrands\.com/wp-content/uploads/[^"]+)"', html)
        scored = []
        for url in urls:
            fname = url.rsplit("/", 1)[-1].lower()
            if "logo" not in fname or "history" in fname or "listcar" in fname:
                continue
            m = re.search(r"-(\d+)x\d+\.(png|jpe?g|webp)$", fname)
            width = int(m.group(1)) if m else 600
            token = variant.split("-")[0]
            score = width + (500 if fname.startswith(token) else 0) + (200 if fname.endswith(".png") else 0)
            scored.append((score, url))
        scored.sort(reverse=True)
        for _score, url in scored[:2]:
            try:
                with _open_browser(url) as resp:
                    data = resp.read()
                img = Image.open(io.BytesIO(data))
                img.load()
                usable = _usable(img.convert("RGBA"), 120)
                if usable:
                    return usable
            except Exception:
                continue
    return None


def fetch_logo(domain: str, brand_name: str = "") -> Image.Image | None:
    hosts = [domain] if domain.startswith("www.") else [domain, f"www.{domain}"]
    for host in hosts:
        for url in (
            f"https://www.google.com/s2/favicons?domain={host}&sz=128",
            f"https://logo.clearbit.com/{host}?size=128",
            f"https://{host}/favicon.ico",
            f"https://{host}/apple-touch-icon.png",
        ):
            img = _usable(_open_remote(url))
            if img:
                return img
    if brand_name:
        return fetch_commons_logo(brand_name)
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
    missing_slugs: list[str] = []
    for index, (slug, name, _campaigns) in enumerate(groups):
        col, row = index % COLS, index // COLS
        positions[slug] = [col, row]
        domain = DOMAINS.get(slug)
        logo = None if slug in {"hdsp-comercio-de-veiculos"} else (fetch_local_asset(slug) or fetch_listcarbrands(slug, name) or fetch_direct_logo(slug) or (fetch_logo(domain, name) if domain else fetch_commons_logo(name)))
        tile = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
        if logo is not None:
            with_logo += 1
            fitted = contain(logo, LOGO_BOX)
            tile.alpha_composite(fitted, ((CELL - fitted.width) // 2, (CELL - fitted.height) // 2))
        else:
            missing_slugs.append(slug)
            tile = monogram_tile(name, slug)
        sprite.alpha_composite(tile, (col * CELL, row * CELL))

    out_png = ROOT / "public/brand-sprite.webp"
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sprite.convert("RGB").save(out_png, "WEBP", quality=85, method=6)
    (ROOT / "src/lib/brand-sprite.json").write_text(
        json.dumps({"cell": CELL, "cols": COLS, "rows": rows, "total": len(groups), "positions": positions}, indent=2) + "\n"
    )
    missing = [slug for slug, _n, _c in groups if slug not in __import__("pathlib").Path("/dev/null").read_text("")] if False else []
    print(f"Sprite: {len(groups)} marcas ({with_logo} com logo real, {len(groups) - with_logo} monogramas) -> {out_png} ({COLS * CELL}x{rows * CELL})")
    if missing_slugs:
        print("Sem logo ainda:", ", ".join(missing_slugs))


if __name__ == "__main__":
    main()
