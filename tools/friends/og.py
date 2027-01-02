#!/usr/bin/env python3
"""캐릭터 공유 이미지(1200x630) 만들기 — python3 tools/friends/og.py
data/friends.js · data/arcade.js 를 읽어 public/assets/img/og/friends/<주소>.jpg 를 만들어요.
필요한 것: Pillow, Noto Sans CJK 글꼴. 캐릭터를 더하거나 이름을 바꾼 뒤 한 번 돌려 주세요."""
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'public')
JS = "const vm=require('vm'),fs=require('fs');const c={window:{}};vm.createContext(c);for(const f of ['arcade','friends'])vm.runInContext(fs.readFileSync('%s/data/'+f+'.js','utf8'),c);const A=c.window.PLT_ARCADE,F=c.window.PLT_FRIENDS;console.log(JSON.stringify(F.list.map(f=>{const a=A.friends.find(x=>x.id===f.id)||{};return{slug:f.slug,img:f.img,color:f.color,name:a.name||f.id,en:a.en||'',trait:f.trait}})))" % PUB
L = json.loads(subprocess.check_output(['node', '-e', JS]))
FONT = next((p for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'] if os.path.exists(p)), None)
if not FONT: sys.exit('Noto Sans CJK 글꼴이 없어요')
font = lambda size: ImageFont.truetype(FONT, size, index=1)
TINT = {'red': '#FFE9E8', 'blue': '#E6EDFF', 'yellow': '#FFF6CC', 'ink': '#EFEDEA'}
INK, RED = '#111111', '#F2242B'

def char(name, box):
    im = Image.open(os.path.join(PUB, 'assets/img/chars', name + '.webp')).convert('RGBA')
    im.thumbnail((box, box), Image.LANCZOS)
    return im

def base(tint):
    im = Image.new('RGB', (1200, 630), '#FFFFFF'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 1200, 14], fill=RED)
    d.rounded_rectangle([684, 74, 1140, 556], radius=44, fill=tint, outline=INK, width=6)
    return im, d

def one(f):
    im, d = base(TINT.get(f['color'], '#EFEDEA'))
    c = char(f['img'], 400); im.paste(c, (912 - c.width // 2, 315 - c.height // 2), c)
    d.text((70, 96), 'PLAYTION FRIENDS', font=font(30), fill=RED)
    size = 150 if len(f['name']) <= 2 else 124
    d.text((64, 150), f['name'], font=font(size), fill=INK)
    d.text((70, 150 + size + 40), f['en'], font=font(30), fill='#6B6762')
    t, fs = f['trait'], 44
    while d.textlength(t, font=font(fs)) > 560 and fs > 30: fs -= 2
    d.text((70, 150 + size + 96), t, font=font(fs), fill=INK)
    d.text((70, 520), 'playtion.kr/friends', font=font(28), fill='#6B6762')
    im.save(os.path.join(PUB, 'assets/img/og/friends', f['slug'] + '.jpg'), quality=88)

def hub():
    im = Image.new('RGB', (1200, 630), '#FFFFFF'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 1200, 14], fill=RED)
    d.text((70, 70), 'PLAYTION FRIENDS', font=font(30), fill=RED)
    d.text((64, 116), '캡슐 타운 친구들', font=font(96), fill=INK)
    d.text((70, 240), '나와 닮은 캡슐 친구는 누구일까요?', font=font(38), fill=INK)
    pick = [x for x in L if x['slug'] in ('pli', 'star', 'horang', 'boknyang', 'toto', 'gachabot')]
    x = 60
    for f in pick:
        d.rounded_rectangle([x, 340, x + 170, 510], radius=28, fill=TINT.get(f['color'], '#EFEDEA'), outline=INK, width=5)
        c = char(f['img'], 140); im.paste(c, (x + 85 - c.width // 2, 425 - c.height // 2), c)
        x += 182
    d.text((70, 548), 'playtion.kr/friends', font=font(28), fill='#6B6762')
    im.save(os.path.join(PUB, 'assets/img/og/friends', 'friends.jpg'), quality=88)

for f in L: one(f)
hub()
print('공유 이미지', len(L) + 1, '장')
