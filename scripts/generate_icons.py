"""Generate crisp PNG icons for YouTube Gemini Recap."""

from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parent.parent / "extension" / "icons"
SIZES = (16, 48, 128)


def lerp(a: int, b: int, t: float) -> int:
    return int(round(a + (b - a) * t))


def make_icon(size: int) -> Image.Image:
    scale = 4
    w = h = size * scale
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    # Diagonal gradient from blue (#2563EB) to violet (#7C3AED)
    grad = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = grad.load()
    for y in range(h):
        for x in range(w):
            t = (x + y) / max(1, (w + h - 2))
            r = lerp(37, 124, t)
            g = lerp(99, 58, t)
            b = lerp(235, 237, t)
            px[x, y] = (r, g, b, 255)

    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    pad = int(w * 0.04)
    radius = int(w * 0.24)
    md.rounded_rectangle([pad, pad, w - pad - 1, h - pad - 1], radius=radius, fill=255)
    img.paste(grad, (0, 0), mask)

    draw = ImageDraw.Draw(img)

    # Play triangle in soft translucent white (bottom-left accent)
    play = [
        (w * 0.24, h * 0.36),
        (w * 0.24, h * 0.72),
        (w * 0.56, h * 0.54),
    ]
    draw.polygon(play, fill=(255, 255, 255, 235))

    # Gemini 4-point sparkle (upper-right)
    cx, cy = w * 0.68, h * 0.34
    outer = w * 0.22
    inner = w * 0.068
    sparkle = [
        (cx, cy - outer),
        (cx + inner, cy - inner),
        (cx + outer, cy),
        (cx + inner, cy + inner),
        (cx, cy + outer),
        (cx - inner, cy + inner),
        (cx - outer, cy),
        (cx - inner, cy - inner),
    ]
    draw.polygon(sparkle, fill=(255, 255, 255, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in SIZES:
        path = OUT_DIR / f"icon{size}.png"
        make_icon(size).save(path, format="PNG")
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
