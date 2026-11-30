"""Generate the two-page, image-only OCR fixture using Pillow and PyMuPDF.

    python scanned-chinese.py [output.pdf]

The font is PyMuPDF's bundled Droid Sans Fallback. The PDF contains raster
images of the synthetic strings below. It has no embedded fonts or text.
"""
from io import BytesIO
from pathlib import Path
import sys

import fitz
from PIL import Image, ImageDraw, ImageFont

PAGES = (
    ('本地中文识别与全文搜索', '中文 OCR Book Test 2026'),
    ('繁體中文辨識與全文搜尋', '中文 OCR Book Test 2026'),
)
OUTPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_suffix('.pdf')
FONT = ImageFont.truetype(BytesIO(fitz.Font('cjk').buffer), 56)
WIDTH, HEIGHT = 1000, 320

with fitz.open() as pdf:
    for lines in PAGES:
        image = Image.new('L', (WIDTH, HEIGHT), 255)
        draw = ImageDraw.Draw(image)
        for row, line in enumerate(lines):
            draw.text((60, 50 + row * 135), line, font=FONT, fill=0)
        jpeg = BytesIO()
        image.save(jpeg, format='JPEG', quality=90, optimize=True)
        page = pdf.new_page(width=WIDTH * 0.48, height=HEIGHT * 0.48)
        page.insert_image(page.rect, stream=jpeg.getvalue())
    pdf.save(OUTPUT, no_new_id=True)
