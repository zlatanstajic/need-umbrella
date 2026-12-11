#!/usr/bin/env python3
"""Generate the 180x180 Apple touch icon with font-independent Pillow shapes.

This drawing recreates the composition of the previously committed raster icon;
it is not the recovered original source and does not reproduce its exact pixels.
Run from the repository root with: python3 -B scripts/gen-touch-icon.py
Identical Pillow/rendering environments produce byte-identical PNG output.
"""

from pathlib import Path

from PIL import Image, ImageDraw


SIZE = 180
SCALE = 4
BACKGROUND = (15, 23, 42)
CANOPY_TOP = (49, 187, 246)
CANOPY_BOTTOM = (27, 171, 233)
RIB = (28, 161, 218)
SHAFT = (226, 232, 240)
DROP = (40, 188, 243)
OUTPUT = Path(__file__).resolve().parents[1] / "assets/img/apple-touch-icon.png"


def curve(start, control_a, control_b, end):
    """Sample a cubic Bezier curve in the icon's logical 180x180 coordinates."""
    points = []
    for step in range(65):
        t = step / 64
        u = 1 - t
        points.append(tuple(
            u ** 3 * start[axis] + 3 * u ** 2 * t * control_a[axis]
            + 3 * u * t ** 2 * control_b[axis] + t ** 3 * end[axis]
            for axis in (0, 1)
        ))
    return points


def scaled(points):
    return [(round(x * SCALE), round(y * SCALE)) for x, y in points]


def main():
    image = Image.new("RGB", (SIZE * SCALE, SIZE * SCALE), BACKGROUND)
    mask = Image.new("L", image.size)
    canopy = curve((29, 82), (31, 49), (56, 22), (90, 22))
    canopy += curve((90, 22), (124, 22), (149, 49), (151, 82))
    # Six shallow scallops define the fabric's lower edge.
    for index in range(6):
        right = 151 - index * (122 / 6)
        left = right - 122 / 6
        canopy += curve((right, 82), (right - 4, 76.7),
                        (left + 4, 76.7), (left, 82))
    ImageDraw.Draw(mask).polygon(scaled(canopy), fill=255)

    gradient = Image.new("RGB", image.size)
    gradient_draw = ImageDraw.Draw(gradient)
    for y in range(image.height):
        amount = max(0, min(1, (y / SCALE - 22) / 60))
        color = tuple(round(top + amount * (bottom - top))
                      for top, bottom in zip(CANOPY_TOP, CANOPY_BOTTOM))
        gradient_draw.line((0, y, image.width, y), fill=color)
    image.paste(gradient, (0, 0), mask)

    draw = ImageDraw.Draw(image)
    for endpoint in (49.3, 69.7, 90, 110.3, 130.7):
        rib = curve((90, 22), (90 + (endpoint - 90) * 0.15, 33),
                    (endpoint, 69), (endpoint, 81))
        draw.line(scaled(rib), fill=RIB, width=1)

    draw.line(scaled([(90, 81), (90, 120)]), fill=SHAFT, width=SCALE)
    hook = curve((81, 118), (77, 133), (97, 136), (99, 121))
    draw.line(scaled(hook), fill=SHAFT, width=SCALE)
    drop = curve((150, 111), (149, 115), (144.5, 117), (144.5, 122))
    drop += curve((144.5, 122), (144.5, 129), (155.5, 129), (155.5, 122))
    drop += curve((155.5, 122), (155.5, 117), (151, 115), (150, 111))
    draw.polygon(scaled(drop), fill=DROP)

    image = image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    image.save(OUTPUT, "PNG", optimize=True)
    print("wrote", OUTPUT, image.size)


if __name__ == "__main__":
    main()
