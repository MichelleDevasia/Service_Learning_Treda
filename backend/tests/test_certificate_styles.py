from io import BytesIO
from uuid import uuid4

import pytest
from PIL import Image, ImageDraw
from pypdf import PdfReader

from app.services.certificate_design import Element, png, raster, display_date
from app.services.certificate_styles import catalog, process_image, safe_svg
from test_stage4_module_assessments import stage4

root = "/api/v1/admin/certificate-templates"


@pytest.mark.parametrize("size", [(600,400), (400,600)])
def test_signature_and_fonts(stage4, client, size):
    headers = stage4[0]
    art = Image.new("RGB", size, "white")
    ImageDraw.Draw(art).rectangle((size[0]//2,0,*size), fill="black")
    template = client.post(root, headers=headers, data={"name":"Contrast"},
                           files={"file":("art.png",png(art))}).json()
    base = root + "/versions/" + template["versionId"]
    styles = client.get(base + "/styles", headers=headers).json()
    assert styles["groups"] == catalog()
    assert styles["suggestions"]["fonts"]["student"] != styles["suggestions"]["fonts"]["date"]
    signature = Image.new("RGBA", (200,80), (0,0,0,0))
    ImageDraw.Draw(signature).line((0,40,200,40), fill=(0,0,255,255), width=10)
    asset = client.post(root + "/images", headers=headers, files={"file":("sign.png",png(signature))}).json()
    assert asset["aspect"] == 2.5
    fields = template["fields"]
    ink = dict(kind="signature",x=.05,y=.1,w=.4,h=.2,ink="auto",background="auto",lockAspect=True)
    layout = [fields[0],ink]
    assert client.post(base+"/preview",headers=headers,json={"fields":layout}).is_success
    assert client.post(base+"/layout",headers=headers,json={"fields":layout}).status_code == 422
    ink.update(asset=asset["id"], fieldId=str(uuid4()))
    layout.append(dict(ink,x=.55,fieldId=str(uuid4())))
    layout.append(dict(kind="qr",x=.7,y=.6,w=.2,h=.3,correction="H"))
    saved = client.post(base+"/layout",headers=headers,json={"fields":layout})
    assert saved.is_success, saved.text
    loaded = client.get(root).json()[0]["fields"]
    for key, value in ink.items():
        assert loaded[1][key] == value
    preview = client.post(base+"/preview",headers=headers,json={"fields":loaded})
    pdf = client.post(base+"/preview?pdf=true",headers=headers,json={"fields":loaded})
    image = Image.open(BytesIO(preview.content)).convert("RGB")
    rendered = raster(pdf.content,1400)[0].convert("RGB")
    assert image.tobytes() == rendered.tobytes()
    for x, expected in [(.25,0),(.75,255)]:
        pixel = image.getpixel((round(image.width*x),round(image.height*.2)))
        assert abs(pixel[0]-expected)<10
    for field in fields:
        removed = [f for f in fields if f != field]
        assert client.post(base+"/preview",headers=headers,json={"fields":removed}).is_success
        restored = [*removed,dict(field,fieldId=str(uuid4()))]
        data = client.post(base+"/preview?pdf=true",headers=headers,json={"fields":restored})
        text = PdfReader(BytesIO(data.content)).pages[0].extract_text()
        assert all(word in text for word in ("Anita Sharma","Clinical Addiction","17 December","CERT-TREDA","Sample instructor","TREDA"))
    if size[0] > size[1]:
        for font in sum(styles["groups"].values(), []):
            data = client.post(base+"/preview?pdf=true",headers=headers,json={"fields":[
                dict(fields[0],font=font,bold=True,italic=True),
                dict(kind="text",text="Custom wording",x=.1,y=.6,w=.6,h=.1)]})
            assert data.is_success, (font,data.text)
            page = PdfReader(BytesIO(data.content)).pages[0]
            assert "Custom wording" in page.extract_text()
            assert "Anita Sharma" in page.extract_text()
            if font not in ("Courier","Times","Helvetica"):
                assert any("/FontFile2" in ref.get_object().get("/FontDescriptor",{}).get_object()
                           for ref in page["/Resources"]["/Font"].values() if "/FontDescriptor" in ref.get_object())


def test_ink_and_svg():
    image = Image.new("RGBA",(20,20),(30,90,50,0))
    image.putpixel((10,10),(0,0,0,162))
    for mode, rgb in [("black",(0,0,0)),("white",(255,255,255)),("grey",(55,65,81)),("custom",(255,0,0))]:
        field = Element(kind="signature",x=.1,y=.2,w=.4,h=.4,ink=mode,color="#ff0000",background="auto")
        result = process_image(image,field,image)
        assert result.getpixel((10,10)) == (*rgb,162)
        assert result.getpixel((0,0))[3] == 0
    paper = Image.new("RGB",(80,50),"white")
    ImageDraw.Draw(paper).rectangle((20,15,60,25),fill="black")
    jpeg = BytesIO()
    paper.save(jpeg,format="JPEG")
    masked = process_image(Image.open(jpeg),field,paper)
    assert masked.getpixel((0,0))[3]==0 and masked.getpixel((40,20))[3]>245
    blank = process_image(Image.new("RGB",(40,40),"green"),field,paper)
    assert blank.getchannel("A").getbbox() is None
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 10"><path d="M0 1L30 5L30 8Z"/></svg>'
    assert safe_svg(svg).startswith(b"\x89PNG")
    with pytest.raises(ValueError):
        safe_svg(svg.replace(b"<path", b'<path onclick="bad()"'))


@pytest.mark.parametrize("extension", ["png","jpg","jpeg"])
def test_paper_removal(extension):
    paper = Image.new("RGB",(360,160))
    for x in range(360):
        shade = 145 + x//4
        ImageDraw.Draw(paper).line((x,0,x,159),fill=(shade+10,shade,shade-10))
    ImageDraw.Draw(paper).line([(25,84),(120,28),(200,110),(310,60)],fill=(10,25,85),width=5)
    data = BytesIO()
    paper.save(data, "PNG" if extension=="png" else "JPEG")
    photo = Image.open(data)
    field = Element(kind="signature",x=0,y=0,w=.2,h=.1,ink="auto",background="auto")
    signed = process_image(photo,field,paper)
    assert signed.getpixel((160,69))[3] > 160
    assert signed.getchannel("A").crop((0,0,360,16)).getextrema()[1] == 0
    field.background,field.ink = "keep","original"
    assert process_image(photo,field,paper).tobytes() == photo.convert("RGBA").tobytes()


def test_date_formats_and_element_removal(stage4,client):
    headers = stage4[0]
    art = png(Image.new("RGB",(600,400),"white"))
    template = client.post(root,headers=headers,data={"name":"Paper"},
                           files={"file":("paper.png",art)}).json()
    def path(item):
        return root+"/versions/"+item["versionId"]
    fields = template["fields"]
    date = next(f for f in fields if f["kind"]=="date")
    for fmt, expected in zip(["long","longUS","short","shortUS","dmy","mdy","dash","iso","ordinal"],
            ["17 December 2026","December 17, 2026","17 Dec 2026","Dec 17, 2026","17/12/2026",
             "12/17/2026","17-12-2026","2026-12-17","17th December 2026"]):
        date["dateFormat"]=fmt
        data = client.post(path(template)+"/preview?pdf=true",headers=headers,json={"fields":fields})
        assert expected in PdfReader(BytesIO(data.content)).pages[0].extract_text()
    for day,suffix in [(1,"st"),(2,"nd"),(3,"rd"),(11,"th"),(12,"th"),(13,"th"),(21,"st"),(31,"st")]:
        assert display_date(f"{day:02} January 2026","ordinal")==f"{day}{suffix} January 2026"
    paper = Image.new("RGB",(240,120),"ivory")
    ImageDraw.Draw(paper).line((20,60,220,60),fill="black",width=5)
    asset = client.post(root+"/images",headers=headers,files={"file":("paper.png",png(paper))}).json()["id"]
    signature = dict(kind="signature",x=.2,y=.2,w=.4,h=.3,asset=asset,cleanup=48,background="auto",ink="auto")
    compare = client.post(path(template)+"/signature-preview",headers=headers,json=signature)
    pair = Image.open(BytesIO(compare.content))
    assert pair.getpixel((200,70))[3]==255 and pair.getpixel((600,70))[3]==0
    assert pair.getpixel((600,100))[3]>240
    extra = [signature,dict(kind="logo",asset=asset),dict(kind="qr"),dict(kind="text",text="Remove me"),
             dict(kind="text",text="Keep me")]
    template = client.post(path(template)+"/layout",headers=headers,json={"fields":fields+[
        dict({"x":0,"y":0,"w":.2,"h":.1},**f) for f in extra]}).json()
    assert template["fields"][-5]["cleanup"]==48
    keep = template["fields"][-1]
    for kind in ["signature","logo","qr","text"]:
        layout = template["fields"]
        target = next(f for f in layout if f["kind"]==kind)
        remaining = [f for f in layout if f["fieldId"]!=target["fieldId"]]
        saved = client.post(path(template)+"/layout",headers=headers,json={"fields":remaining})
        assert saved.is_success, saved.text
        template = client.get(root,headers=headers).json()[0]
        assert template["fields"]==remaining
    assert template["fields"]==fields+[keep]
