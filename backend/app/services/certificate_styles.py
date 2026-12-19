import os
from functools import lru_cache
from pathlib import Path
from threading import Lock
from xml.etree.ElementTree import tostring

import resvg_py
from defusedxml.ElementTree import fromstring
from fastapi import HTTPException
from PIL import Image, ImageChops, ImageFilter, ImageOps, ImageStat
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

groups = {
    "Classic serif": ["Times", "Times New Roman", "Georgia", "Garamond", "EB Garamond", "Libre Baskerville",
                      "Merriweather", "Cormorant Garamond", "Playfair Display"],
    "Sans serif": ["Arial", "Helvetica", "Roboto", "Open Sans", "Lato", "Poppins", "Montserrat", "Inter"],
    "Script": ["Great Vibes", "Allura", "Dancing Script", "Alex Brush", "Pacifico", "Sacramento"],
    "Monospace": ["Courier"],
}
standard = {"Helvetica": ("Helvetica", "Helvetica-Bold"), "Times": ("Times-Roman", "Times-Bold"),
            "Courier": ("Courier", "Courier-Bold")}
system = {"Arial":"arial.ttf", "Times New Roman":"times.ttf", "Georgia":"georgia.ttf", "Garamond":"GARA.TTF"}
root = Path(__file__).resolve().parents[2] / "fonts"
system_dir = Path(os.getenv("TREDA_FONT_DIR", str(Path(os.getenv("WINDIR", "/usr/share")) / "Fonts")))
files = {name: system_dir / filename for name, filename in system.items()}
for family in sum(groups.values(), []):
    if family not in standard and family not in system:
        folder = root / family.lower().replace(" ", "")
        files[family] = next(folder.glob("*.ttf"), folder / "Regular.ttf")
registration = Lock()


@lru_cache
def face(name, bold=False):
    if name in standard:
        return standard[name][int(bold)]
    if name not in files or not files[name].is_file():
        raise HTTPException(422, "This font is unavailable on the certificate server.")
    key = "Certificate-" + name.replace(" ", "")
    with registration:
        if key not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(key, str(files[name])))
    return key


def catalog():
    return {group: [name for name in names if name in standard or files[name].is_file()]
            for group, names in groups.items()}


def safe_svg(data):
    if len(data) > 512000:
        raise ValueError()
    tree = fromstring(data, forbid_dtd=True)
    allowed = {"svg", "g", "path", "rect", "ellipse", "circle", "polygon", "line", "polyline"}
    attrs = set("width height viewBox x y rx ry cx cy r x1 x2 y1 y2 d points fill stroke stroke-width "
                "stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity fill-rule transform".split())
    for i, node in enumerate(tree.iter()):
        tag = node.tag.removeprefix("{http://www.w3.org/2000/svg}")
        if i > 2000 or tag not in allowed or (tag == "svg") != (i == 0):
            raise ValueError()
        if any(k not in attrs or "url" in v.lower() or "\\" in v for k, v in node.attrib.items()):
            raise ValueError()
    view = tree.get("viewBox", "").replace(",", " ").split()
    if len(view) != 4:
        raise ValueError()
    w, h = map(float, view[2:])
    if not (w > 0 and h > 0 and 1/6 <= w/h <= 6):
        raise ValueError()
    tree.set("width", str(round(1600*w/max(w,h))))
    tree.set("height", str(round(1600*h/max(w,h))))
    return resvg_py.svg_to_bytes(svg_string=tostring(tree, encoding="unicode"), skip_system_fonts=True)


def brightness(image):
    gray = image.convert("L")
    return ImageStat.Stat(gray).median[0]


def region(background, field):
    w, h = background.size
    left, top = min(w-1, round(field.x*w)), min(h-1, round(field.y*h))
    return background.crop((left, top, max(left+1, round((field.x+field.w)*w)),
                            max(top+1, round((field.y+field.h)*h))))


def contrasting(background):
    rgb = ImageStat.Stat(background.convert("RGB")).median
    def linear(channel):
        v = channel / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055)**2.4
    luminance = sum(linear(c)*weight for c, weight in zip(rgb, (.2126,.7152,.0722)))
    return "#000000" if luminance >= .179 else "#FFFFFF"


def paper_mask(image, cleanup):
    """Estimate the paper under each stroke, retaining full-resolution ink edges."""
    gray = image.convert("L")
    if brightness(gray) < 90:
        gray = ImageOps.invert(gray)
    # Closing fills thin pen marks while following shadows and paper gradients.
    small = gray.copy()
    small.thumbnail((480, 480), Image.Resampling.BOX)
    paper = small.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(13))
    paper = paper.filter(ImageFilter.GaussianBlur(1.5)).resize(gray.size, Image.Resampling.BILINEAR)
    difference = ImageChops.subtract(paper, gray)
    # Include broad strokes that can fill the whole local window.
    floor = max(0, brightness(gray) - 80)
    difference = ImageChops.lighter(difference, gray.point(lambda v: max(0, floor-v)))
    # Scale the default cleanup down for pencil and low-contrast photos.
    histogram = difference.histogram()
    remaining = max(1, gray.width * gray.height // 1000)
    for peak in range(255, 0, -1):
        remaining -= histogram[peak]
        if remaining <= 0:
            break
    cutoff = min(round(cleanup * .32), round(peak * cleanup / 140))
    mask = difference.point(lambda v: max(0, v-cutoff))
    return mask.point(lambda v: min(255, round(v*255/max(18,peak-cutoff))))


def process_image(image, field, background):
    image = image.convert("RGBA")
    alpha = image.getchannel("A")
    has_alpha = alpha.getextrema()[0] < 255
    if field.background == "white":
        alpha = ImageChops.multiply(alpha, ImageOps.invert(image.convert("L")))
    elif field.background == "auto" and not has_alpha:
        alpha = paper_mask(image, field.cleanup)
    if field.ink != "original":
        if alpha.getextrema() == (255,255):
            raise HTTPException(422, "Choose background removal before recolouring an opaque image.")
        color = {"auto": contrasting(background), "black":"#000000", "white":"#ffffff",
                 "grey":"#374151", "custom": field.color}[field.ink]
        image = Image.new("RGBA", image.size, color)
    image.putalpha(alpha.point(lambda a: round(a*field.opacity)))
    return image


def suggestions(image):
    # Layout heuristics, not OCR. Compare border decoration and central text density.
    sample = image.convert("RGB").resize((320,220))
    middle = sample.crop((40,38,280,182))
    def density(area):
        edges = area.convert("L").filter(ImageFilter.FIND_EDGES)
        return sum(edges.histogram()[60:]) / (area.width*area.height)
    hue = sample.convert("HSV")
    gold = sum(14 <= h <= 40 and s > 75 and v > 85 for h,s,v in getattr(hue, "get_flattened_data", hue.getdata)()) / 70400
    lines = middle.convert("L").filter(ImageFilter.FIND_EDGES).resize((240,36))
    space = sum(brightness(lines.crop((0,y,240,y+1))) < 8 for y in range(36))
    if gold > .025 or density(sample) > density(middle)*1.55:
        style, names = "Decorative", ["Great Vibes","Playfair Display","Libre Baskerville","Lato","Cormorant Garamond","Allura"]
    elif density(middle) > .12 or space < 18:
        style, names = "Traditional", ["EB Garamond","Libre Baskerville","Merriweather","Roboto","Playfair Display","Cormorant Garamond"]
    else:
        style, names = "Modern", ["Montserrat","Poppins","Lato","Inter","Open Sans","Roboto"]
    return {"style":style, "fonts":dict(zip(("student","course","date","id","institution","instructor"), names))}
