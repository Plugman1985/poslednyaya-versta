"""Значок приложения: серый кот с тёплыми глазами под снегом. Рисуется по клеткам."""
import os, random
from PIL import Image, ImageDraw
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'res')
NIGHT, FUR, DARK, LIGHT, EYE, PUPIL, NOSE, SNOW = (20,22,26,255), (112,114,118,255), (64,66,70,255), (160,161,164,255), (232,176,84,255), (30,24,18,255), (150,112,108,255), (205,210,216,255)
def cat():
    I = Image.new('RGBA', (32, 32), (0,0,0,0)); g = ImageDraw.Draw(I)
    g.polygon([(4,3),(12,10),(4,15)], fill=FUR); g.polygon([(27,3),(19,10),(27,15)], fill=FUR)
    g.polygon([(6,7),(10,10),(6,12)], fill=DARK); g.polygon([(25,7),(21,10),(25,12)], fill=DARK)
    g.polygon([(8,9),(23,9),(27,14),(27,23),(22,28),(9,28),(4,23),(4,14)], fill=FUR)
    for x in (13,15,18): g.line([(x,9),(x,12 if x != 15 else 13)], fill=DARK)
    g.line([(16,9),(16,13)], fill=DARK)
    g.polygon([(12,21),(19,21),(21,25),(18,28),(13,28),(10,25)], fill=LIGHT)
    for x in (8, 19):
        g.rectangle([x,16,x+4,19], fill=EYE); g.rectangle([x+2,16,x+2,19], fill=PUPIL)
        g.line([(x,15),(x+4,15)], fill=DARK)
    g.rectangle([15,21,16,22], fill=NOSE); g.line([(14,24),(15,23)], fill=DARK); g.line([(16,23),(17,24)], fill=DARK)
    for y, d in ((22,0),(25,1)):
        g.line([(1,y+d),(9,23+d)], fill=LIGHT); g.line([(30,y+d),(22,23+d)], fill=LIGHT)
    return I
def snow(size, n, seed):
    I = Image.new('RGBA', (size, size), (0,0,0,0)); r = random.Random(seed)
    for _ in range(n): I.putpixel((r.randrange(size), r.randrange(size)), SNOW)
    return I
if __name__ == '__main__':
    for name, px in (('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
        d = os.path.join(root, 'mipmap-' + name); os.makedirs(d, exist_ok=True)
        flat = Image.new('RGBA', (36, 36), NIGHT); flat.alpha_composite(snow(36, 22, 7)); flat.alpha_composite(cat(), (2, 3))
        flat.resize((px, px), Image.NEAREST).save(os.path.join(d, 'icon.png'))
        fg = Image.new('RGBA', (54, 54), (0,0,0,0)); fg.alpha_composite(snow(54, 40, 3)); fg.alpha_composite(cat(), (11, 11))
        fg.resize((px * 9 // 4, px * 9 // 4), Image.NEAREST).save(os.path.join(d, 'icon_fg.png'))
