"""Builds PixelifySans-Digits.ttf: the digits 0-9 of Pixelify Sans Regular, with a new 5 and 0 (issue #519).

In Pixelify Sans the 0 is the same glyph as the letter O, and the 5 differs from the S in one pixel. This keeps the
other digits and redraws those two on the font's 5 x 7 pixel grid: a 5 with a flat top and a square corner, and a
0 with a slash. ui-tokens.css loads the file for U+0030-0039 only, under the same family name, so the HTML and the
Phaser texts both get it.

Run from the repository root (needs fontTools: pip install fonttools):
    python3 scripts/make-digit-font.py
"""

from pathlib import Path

from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FONTS = Path(__file__).parent.parent / "apps/web/src/ui/kit/fonts"
SOURCE = FONTS / "PixelifySans-Regular.ttf"
TARGET = FONTS / "PixelifySans-Digits.ttf"

# The grid of the source digits: 5 columns from x 60 to 525, 7 rows from y -12 to 631
LEFT, RIGHT, BOTTOM, TOP = 60, 525, -12, 631
COLUMNS, ROWS = 5, 7

# Top row first, "#" is a pixel
GLYPHS = {
    "five": [
        "#####",
        "#....",
        "####.",
        "....#",
        "....#",
        "#...#",
        ".###.",
    ],
    "zero": [
        ".###.",
        "#...#",
        "#..##",
        "#.#.#",
        "##..#",
        "#...#",
        ".###.",
    ],
}


def x_at(column: int) -> int:
    return round(LEFT + column * (RIGHT - LEFT) / COLUMNS)


def y_at(row_from_bottom: int) -> int:
    return round(BOTTOM + row_from_bottom * (TOP - BOTTOM) / ROWS)


def draw(rows: list[str]):
    """One rectangle per run of pixels in a row. Runs overlap the row above by 1 unit, so no seam shows between them."""
    pen = TTGlyphPen(None)
    for index, row in enumerate(rows):
        bottom_row = ROWS - 1 - index
        y0 = y_at(bottom_row)
        y1 = y_at(bottom_row + 1) + (1 if index > 0 else 0)
        column = 0
        while column < COLUMNS:
            if row[column] != "#":
                column += 1
                continue
            start = column
            while column < COLUMNS and row[column] == "#":
                column += 1
            x0, x1 = x_at(start), x_at(column)
            # Clockwise, like the source glyphs
            pen.moveTo((x0, y0))
            pen.lineTo((x0, y1))
            pen.lineTo((x1, y1))
            pen.lineTo((x1, y0))
            pen.closePath()
    return pen.glyph()


def main():
    font = TTFont(SOURCE)
    options = subset.Options()
    options.name_IDs = ["*"]
    options.layout_features = []
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=range(0x30, 0x3A))
    subsetter.subset(font)

    glyf = font["glyf"]
    for name, rows in GLYPHS.items():
        glyf[name] = draw(rows)
        glyf[name].recalcBounds(glyf)
        advance, _ = font["hmtx"][name]
        font["hmtx"][name] = (advance, glyf[name].xMin)

    # A modified font gets its own name (SIL OFL 1.1)
    for record in font["name"].names:
        if record.nameID in (1, 4, 16):
            record.string = "Pixelify Sans Digits"
        elif record.nameID == 6:
            record.string = "PixelifySansDigits-Regular"

    font.save(TARGET)
    print(f"wrote {TARGET} ({TARGET.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
