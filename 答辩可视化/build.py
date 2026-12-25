"""打包独立网页，支持断网打开。先运行prepare.py。"""
import base64,json
from pathlib import Path
here=Path(__file__).resolve().parent
assets=here/'assets'
def read(path): return (here/path).read_text(encoding='utf-8-sig').strip()
def b64(path): return base64.b64encode((here/path).read_bytes()).decode('ascii')
data=dict(clips=json.loads(read('assets/recordings.json')),simulation=json.loads(read('assets/simulation.json')))
sprites='\n'.join(f'<script type="text/plain" id="{p.stem}">{b64(p)}</script>' for p in sorted(assets.glob("clip*.webp")))
assert len(data['clips'])==12 and sprites.count("id=")==12
out=read('page.html').replace('/*STYLE*/',read('site.css')+'\n'+read('tour.css')).replace('/*APP*/',read('app.js')+'\n'+read('tour.js')).replace('__LOGO__',b64('logo.png')).replace('__MC__',b64('assets/ratios.bin')).replace('__DATA__',json.dumps(data,ensure_ascii=False,separators=(',',':'))).replace('<!--FRAMES-->',sprites)
(here.parent/'docs').mkdir(exist_ok=True)
(here.parent/'docs'/'index.html').write_text(out,encoding='utf-8',newline='\n')
print('包大小',len(out.encode('utf-8')))
