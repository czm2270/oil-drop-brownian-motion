# -*- coding:utf-8 -*-
"""在本目录用python -B prepare.py重新提取演示数据。需要ffmpeg和仓库中锁定的NumPy。"""
import csv, sys, math, hashlib, json, subprocess
from pathlib import Path
import numpy as np
here=Path(__file__).resolve().parent
repo=here.parent
source=repo/'Tracker工程'/'布朗运动视频录制素材'
data=repo/'数据与图'
tools=repo/'答辩'/'复核'
sys.path.insert(0,str(tools))
import 录像与模拟 as experiment
OUT=here/'assets'
OUT.mkdir(exist_ok=True)
def save(name,obj):
    (OUT/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf8')
def read(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))
def prepare():
    tr=read(data/'Tracker布朗轨迹.csv')
    changes=read(tools/'相邻帧亮度变化.csv')
    origins=read(data/'图像坐标原点.csv')
    sha={Path(r['member']).name:r['sha256'].lower() for r in read(data/'原始录像校验.csv')}
    recordings=[]
    for row in origins:
        i=row['drop']; c=row['clip']
        extract=lambda r:r['drop']==i and r['clip']==c
        pts=[r for r in tr if extract(r)]
        assert all(int(r['frame'])==j and abs(float(r['t_s'])-j*.1)<1e-6 for j,r in enumerate(pts))
        n=len(pts)
        x=np.array([float(r['x_px']) for r in pts])
        y=np.array([float(r['y_px']) for r in pts])
        bad=[int(r['later_frame']) for r in changes if extract(r) and float(r['changed_Y_fraction'])<.10]
        ox=float(row['origin_x_image_px']);oy=float(row['origin_y_image_px'])
        left=round((ox+(x.min()+x.max())/2-56)/2)*2
        top=round((oy-(y.min()+y.max())/2-42)/2)*2
        assert min(ox+x-left)>13 and max(ox+x-left)<99 and min(oy-y-top)>13 and max(oy-y-top)<71
        clip=source/f'油滴{i}'/f'油滴{i}布朗运动{c}.mov'
        assert hashlib.sha256(clip.read_bytes()).hexdigest()==sha[clip.name]
        webp=OUT/f'clip{i}{c}.webp'
        # 一帧对应一个112×84固定矩形，列数32。原始采样时间不变。
        if not webp.exists():
            vf=f'trim=end_frame={n},crop=112:84:{left}:{top},hue=s=0,tile=32x{math.ceil(n/32)}'
            subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','5','-i',str(clip),'-an','-vf',vf,'-frames:v','1','-c:v','libwebp','-quality','78','-compression_level','3','-y',str(webp)],check=True)
        recordings.append(dict(d=int(i),c=int(c),ox=ox,oy=oy,dx=round(ox-left,6),dy=round(oy-top,6),x=x.tolist(),y=y.tolist(),bad=bad))
        print(i,c,n,webp.stat().st_size)
    save('recordings',recordings)
def simulate():
    x=experiment.tracks(data)
    valid=experiment.screen(data,None,x,tools/'相邻帧亮度变化.csv')
    cut=experiment.ratio([x[3,k] for k in range(1,5)])
    rng=np.random.default_rng(experiment.SEED)
    results=[]
    # 记录预先指定、事后选择、均未命中三类中的示例轨迹，次序和原始计算脚本一致。
    examples={0:[],1:[],2:[]}
    for start in range(0,50000,250):
        clips=[]
        for d in [1,2,3]:
            rows=[]
            for c in [1,2,3,4]:
                steps=rng.standard_normal((250,len(valid[d,c])-1))
                rows.append(np.column_stack((np.zeros(250),np.cumsum(steps,axis=1))))
            clips.append(rows)
        batch=np.column_stack([experiment.ratio(rows) for rows in clips])
        results.append(batch)
        which=np.where(batch[:,2]<=cut,2,np.where(batch.min(axis=1)<=cut,1,0))
        for group in range(3):
            choices=np.flatnonzero(which==group)
            if len(examples[group])>=12 or not len(choices):continue
            j=choices[0]
            # 仅微型轨迹预览每隔4帧绘制一次；比值来自全分辨率模拟轨迹。
            demo=[[[round(float(q),2) for q in arr[j,::4]] for arr in rows] for rows in clips]
            examples[group].append([int(start+j),demo])
    a=np.vstack(results)
    assert (np.count_nonzero(a[:,2]<=cut),np.count_nonzero(a.min(axis=1)<=cut))==(588,2055)
    print('模拟',cut,a[:1],list(examples[1][0][0:1]))
    save('simulation',dict(cut=cut,examples=examples,seed=experiment.SEED))
    a.astype('<f8').tofile(OUT/'ratios.bin')
if __name__=='__main__':
    if 'mc' not in sys.argv: prepare()
    if 'video' not in sys.argv: simulate()
