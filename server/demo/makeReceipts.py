"""Generate the sample receipt photos used for testing and the demo.

The restaurants are fictional. Each receipt is drawn as thermal paper, then
lightly rotated and shaded so it looks like a phone photo on a table.
The known lines of each receipt are written to samples.json so the demo mode
and the tests can check the extraction against the truth.
"""
import json, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = Path(__file__).parent
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"

def bd(f):
    return f"{f // 1000}.{f % 1000:03d}"

RECEIPTS = [
    {
        "file": "receiptMezzeHouse.jpg",
        "restaurant": "BEIT AL MEZZE",
        "address": ["Block 338, Adliya", "Manama, Kingdom of Bahrain", "VAT No. 220000000000002"],
        "meta": ["Table 12   Covers 4", "Server: Rami", "17/10/2026  20:41"],
        "items": [("Hummus Beiruti", 1, 1800), ("Moutabal", 1, 1800), ("Fattoush", 1, 2200),
                  ("Mixed Grill Platter", 1, 7900), ("Shish Tawook", 1, 4200),
                  ("Lamb Kofta", 1, 4500), ("Fresh Lemon Mint", 2, 1500), ("Pepsi", 2, 600)],
        "vat_rate": 10, "service_rate": 0, "seed": 4,
    },
    {
        "file": "receiptSeefGrill.jpg",
        "restaurant": "THE SEEF GRILL ROOM",
        "address": ["Seef District, Road 2825", "Kingdom of Bahrain", "VAT No. 220000000000010"],
        "meta": ["Table 7   Covers 3", "Server: Joy", "24/10/2026  21:15"],
        "items": [("Arabic Mezze Trio", 1, 4500), ("Ribeye Steak 300g", 1, 14500),
                  ("Grilled Hammour", 1, 9800), ("Chicken Caesar", 1, 5200),
                  ("Truffle Fries", 1, 3200), ("Sparkling Water", 3, 1300)],
        "vat_rate": 10, "service_rate": 10, "seed": 9,
    },
    {
        "file": "receiptKarakCorner.jpg",
        "restaurant": "KARAK CORNER CAFE",
        "address": ["Juffair, Road 4010", "Kingdom of Bahrain", "VAT No. 220000000000028"],
        "meta": ["Order 0457", "Cashier: Ali", "02/11/2026  17:08"],
        "items": [("Karak Tea", 3, 300), ("Chips Oman Paratha", 2, 650),
                  ("Halloumi Sandwich", 1, 1450), ("Saffron Cake", 1, 1200)],
        "vat_rate": 10, "service_rate": 0, "seed": 2,
    },
]

def draw_receipt(r):
    font = ImageFont.truetype(MONO, 26)
    bold = ImageFont.truetype(MONO_B, 30)
    W = 680
    lines = []
    def add(text, f=font, align="left"):
        lines.append((text, f, align))
    add(r["restaurant"], bold, "center")
    for a in r["address"]:
        add(a, font, "center")
    add("-" * 38)
    for m in r["meta"]:
        add(m)
    add("-" * 38)
    sub = 0
    for name, qty, unit in r["items"]:
        total = qty * unit
        sub += total
        left = f"{qty} {name}"
        add(f"{left:<28}{bd(total):>10}")
        if qty > 1:
            add(f"    @ {bd(unit)}")
    add("-" * 38)
    service = round(sub * r["service_rate"] / 100)
    vat = round((sub + service) * r["vat_rate"] / 100)
    add(f"{'SUBTOTAL':<28}{bd(sub):>10}")
    if service:
        add(f"{'SERVICE CHARGE ' + str(r['service_rate']) + '%':<28}{bd(service):>10}")
    add(f"{'VAT ' + str(r['vat_rate']) + '%':<28}{bd(vat):>10}")
    total = sub + service + vat
    add("=" * 38)
    add(("TOTAL BHD", bd(total)), bold, "split")
    add("=" * 38)
    add("Thank you for dining with us", font, "center")

    H = 60 + len(lines) * 38 + 40
    paper = Image.new("RGBA", (W, H), (250, 248, 242, 255))
    d = ImageDraw.Draw(paper)
    y = 40
    for text, f, align in lines:
        if align == "split":
            d.text((36, y), text[0], font=f, fill=(40, 38, 36))
            w = d.textlength(text[1], font=f)
            d.text((W - 36 - w, y), text[1], font=f, fill=(40, 38, 36))
        else:
            w = d.textlength(text, font=f)
            x = (W - w) / 2 if align == "center" else 36
            d.text((x, y), text, font=f, fill=(40, 38, 36))
        y += 38
    paper = paper.filter(ImageFilter.GaussianBlur(0.6))

    rnd = random.Random(r["seed"])
    angle = rnd.uniform(-3.5, 3.5)
    paper = paper.rotate(angle, expand=True, fillcolor=(0, 0, 0, 0), resample=Image.BICUBIC)
    alpha = paper.getchannel("A")
    bg = Image.new("RGB", (paper.width + 160, paper.height + 160), (92, 74, 58))
    # wood-like table stripes
    bd_draw = ImageDraw.Draw(bg)
    for i in range(0, bg.height, 14):
        shade = 80 + rnd.randint(0, 22)
        bd_draw.line([(0, i), (bg.width, i + rnd.randint(-6, 6))], fill=(shade + 20, shade, shade - 18), width=7)
    shadow = Image.new("RGB", paper.size, (30, 24, 20))
    bg.paste(shadow, (92, 94), alpha.filter(ImageFilter.GaussianBlur(8)))
    bg.paste(paper.convert("RGB"), (80, 80), alpha)
    # soft light gradient like a phone photo under a lamp
    grad = Image.new("L", bg.size)
    gd = ImageDraw.Draw(grad)
    for x in range(bg.width):
        gd.line([(x, 0), (x, bg.height)], fill=int(40 * x / bg.width))
    bg = Image.composite(Image.new("RGB", bg.size, (0, 0, 0)), bg, grad)
    bg.save(HERE / r["file"], quality=88)

    return {
        "file": r["file"],
        "extraction": {
            "restaurant": r["restaurant"].title(),
            "date": "-".join(reversed(r["meta"][2].split()[0].split("/"))),
            "currency": "BHD",
            "items": [{"name": n, "qty": q, "unit_price": bd(u), "line_total": bd(q * u)} for n, q, u in r["items"]],
            "vat": bd(vat),
            "service_charge": bd(service),
            "total": bd(total),
        },
    }

if __name__ == "__main__":
    out = [draw_receipt(r) for r in RECEIPTS]
    (HERE / "samples.json").write_text(json.dumps(out, indent=2))
    print("wrote", [o["file"] for o in out])
