from pathlib import Path
import os
import shutil
import zipfile
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
RESOURCES = HERE / 'resources'
RESOURCES.mkdir(exist_ok=True)
FONT_ROOT = Path(os.environ['WINDIR']) / 'Fonts'

def font(size, bold=False):
    return ImageFont.truetype(str(FONT_ROOT / ('msyhbd.ttc' if bold else 'msyh.ttc')), size)

canvas = Image.new('RGB', (1200, 675), '#edf5f1')
draw = ImageDraw.Draw(canvas)
draw.rounded_rectangle((44, 44, 1156, 631), radius=24, fill='#ffffff')
draw.rounded_rectangle((78, 82, 146, 150), radius=18, fill='#173f37')
draw.text((97, 92), '练', font=font(36, True), fill='#ffffff')
draw.text((168, 93), 'PRACTICE NOTEBOOK', font=font(20, True), fill='#648478')
draw.text((78, 188), '实践小账本', font=font(64, True), fill='#183b32')
draw.text((82, 284), '把费用、时限和证据分别记清楚', font=font(24), fill='#48685d')
for y, label, value in [(375, '费用核对', '未知项保留待核实'), (442, '环境时限', '绝对截止时间倒计时'), (509, '证据分账', '构建结果与积分分别记录')]:
    draw.rounded_rectangle((82, y, 541, y + 48), radius=12, fill='#edf5f1')
    draw.text((99, y + 11), label, font=font(17, True), fill='#245c49')
    draw.text((213, y + 11), value, font=font(17), fill='#4f6d60')
shot = Image.open(RESOURCES / 'app-desktop.jpg').convert('RGB')
shot.thumbnail((520, 510))
sx, sy = 596 + (520-shot.width)//2, 84 + (510-shot.height)//2
canvas.paste(shot, (sx, sy))
draw.rounded_rectangle((sx-1, sy-1, sx+shot.width+1, sy+shot.height+1), radius=4, outline='#d7e6dd', width=2)
canvas.save(HERE / 'cover.png', optimize=True)
shutil.copy2(PROJECT / 'publication' / 'resources' / 'architecture.svg', RESOURCES / 'architecture.svg')
text = (PROJECT / 'publication' / 'README.md').read_text(encoding='utf-8-sig')
text = text.replace('真实界面截图与封面尚待补充。', '本文包含实际浏览器验收截图；封面根据真实界面制作。')
text += '\n## 实际运行界面\n\n下图来自本项目在本地浏览器运行并验收后的实际画面，记录均为虚构演示。\n\n![实践小账本实际界面](resources/app-desktop.jpg)\n'
(HERE / 'README.md').write_text(text, encoding='utf-8')
with zipfile.ZipFile(HERE / 'detail.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    archive.write(HERE / 'README.md', 'README.md')
    for resource in sorted(RESOURCES.iterdir()):
        if resource.is_file():
            archive.write(resource, 'resources/' + resource.name)
with zipfile.ZipFile(HERE / 'detail.zip') as archive:
    assert 'README.md' in archive.namelist()
    assert archive.testzip() is None
assert (HERE / 'detail.zip').stat().st_size < 20 * 1024 * 1024
print({'cover': str(HERE / 'cover.png'), 'detail': str(HERE / 'detail.zip'), 'detail_bytes': (HERE / 'detail.zip').stat().st_size})
