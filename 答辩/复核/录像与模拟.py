"""G5答辩补充分析。只读已发表的坐标和原片。
用法（在仓库根目录执行）
python 答辩/复核/录像与模拟.py
python 答辩/复核/录像与模拟.py --videos "布朗运动视频录制素材"  # 用原片重建近重复帧清单，需要PyAV
使用Python3.12、NumPy2.1.1；原片解码用PyAV19.0.2。模拟结果不写入实验数据表。
"""
from pathlib import Path
import argparse
import csv
import hashlib
import numpy as np

HERE=Path(__file__).resolve().parent
SEED=20261214

def rows(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))

def tracks(data):
    groups={(d,c):[] for d in range(1,4) for c in range(1,5)}
    for r in rows(data/'Tracker布朗轨迹.csv'):
        x=groups[int(r['drop']),int(r['clip'])]
        if int(r['frame'])!=len(x) or abs(float(r['t_s'])-len(x)/10)>1e-6:
            raise ValueError('轨迹帧号或时间戳不连续')
        x.append(float(r['x_px']))
    return {k:np.array(x) for k,x in groups.items()}

def decode(path,n):
    """在Tracker的分析时段内逐对比较解码亮度Y，去掉缓冲区行末的填充字节。"""
    import av
    prev=None
    changes=[]
    with av.open(str(path)) as video:
        for i,frame in enumerate(video.decode(video=0)):
            if i>=n:
                break
            if frame.format.name!='yuv420p':
                raise ValueError('请使用原始8位录像')
            p=frame.planes[0]
            y=np.frombuffer(p,dtype=np.uint8).reshape(-1,p.line_size)[:frame.height,:frame.width]
            if prev is not None:
                changes.append(np.mean(y!=prev))
            prev=y.copy()
    if len(changes)!=n-1:
        raise ValueError(f'录像过短 {path}')
    return np.array(changes)

def screen(data,movies,x,path):
    if movies:
        checks={Path(row['member'].replace(chr(92),'/')).name:row['sha256'] for row in rows(data/'原始录像校验.csv')}
        result={}
        for (d,c),series in x.items():
            f=movies/f'油滴{d}'/f'油滴{d}布朗运动{c}.mov'
            if hashlib.sha256(f.read_bytes()).hexdigest()!=checks[f.name].lower():
                raise ValueError(f'原片校验未通过 {f}')
            result[d,c]=decode(f,len(series))
        with path.open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.writer(f)
            w.writerow(['drop','clip','later_frame','changed_Y_fraction'])
            for (d,c),r in result.items():
                w.writerows((d,c,i,round(float(a),9)) for i,a in enumerate(r,1))
    buf={k:[] for k in x}
    for r in rows(path):
        a=buf[int(r['drop']),int(r['clip'])]
        if int(r['later_frame'])!=len(a)+1:
            raise ValueError('帧序列错误')
        a.append(float(r['changed_Y_fraction']))
    all_changes=np.concatenate(list(buf.values()))
    print('近重复对最大变化比例、其余对最小变化比例',max(all_changes[all_changes<.1]),min(all_changes[all_changes>=.1]))
    # True表示保留。近重复只剔除后一帧，不重编号。
    return {k:np.r_[True,np.asarray(v)>=.1] for k,v in buf.items()}

def pooled(clips,k,masks=None):
    """最后一维是帧。一组中每段独立去均值，合并离差平方和与自由度。"""
    ss=0
    df=0
    for j,a in enumerate(clips):
        v=a[...,k:]-a[...,:-k]
        if masks is not None:
            v=v[...,masks[j][k:]&masks[j][:-k]]
        ss+=v.var(axis=-1)*v.shape[-1]
        df+=v.shape[-1]-1
    return ss/df

def ratio(clips,masks=None):
    return np.sqrt(pooled(clips,20,masks)/pooled(clips,5,masks))

def simulation(keep,count,held):
    """每轮生成3颗独立油滴各4段，各段长度与原片一致。
    普通扩散模型的水平增量为独立正态，宽度比抵消整条轨迹的尺度。
    对照模型将近重复位置的位移设成0，其余每步取等方差独立正态。
    两种模型都在原始时间网格上取所有起点。循环次序和批大小固定。
    """
    rng=np.random.default_rng(SEED)
    samples=np.empty((count,3))
    for start in range(0,count,250):
        batch=min(250,count-start)
        for d in (1,2,3):
            clips=[]
            for c in (1,2,3,4):
                mask=keep[d,c]
                steps=rng.standard_normal((batch,len(mask)-1))
                if held:
                    steps[:,~mask[1:]]=0.
                clips.append(np.column_stack((np.zeros(batch),np.cumsum(steps,axis=1))))
            samples[start:start+batch,d-1]=ratio(clips)
    return samples

def main():
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--videos',type=Path)
    arg.add_argument('--data',type=Path,default=HERE.parent.parent/'数据与图')
    arg.add_argument('--count',type=int,default=50000)
    opt=arg.parse_args()
    x=tracks(opt.data)
    keep=screen(opt.data,opt.videos,x,HERE/'相邻帧亮度变化.csv')
    actual=[]
    for d in range(1,4):
        clips=[x[d,c] for c in range(1,5)]
        masks=[keep[d,c] for c in range(1,5)]
        assert all(len(v)==len(w) for v,w in zip(clips,masks))
        counts=[int((~v).sum()) for v in masks]
        gaps=np.concatenate([np.diff(np.flatnonzero(~v)) for v in masks])
        print(d,'号 近重复数',counts,sum(counts),'总对数',sum(len(v)-1 for v in masks),'间距5帧',sum(gaps==5),'/',len(gaps))
        actual.append(ratio(clips))
        print('R 原值、排除后',actual[-1],ratio(clips,masks))
        if d==3:
            for label,m in [('原始',None),('排除近重复端点',masks)]:
                v2,v5,v20=[pooled(clips,k,m) for k in (2,5,20)]
                # 无相关定位噪声模型 V(t)=2Dt+2s²。以0.5s和2s两点求参，预测0.2s。
                intercept=(4*v5-v20)/3
                prediction=v5-(v20-v5)*.3/1.5
                print(label,'V0.5,V2,截距,单帧s,预测V0.2,实测V0.2',v5,v20,intercept,np.sqrt(intercept/2),prediction,v2)
                print('V(0.1至0.5s)',[pooled(clips,k,m) for k in range(1,6)])
    for held in (False,True):
        sample=simulation(keep,opt.count,held)
        low=sample.min(axis=1)
        # 与三滴实测最小值比较，每次模拟也必须先挑三滴中最小者。
        print('保持近重复位置',held,'总轮数',len(low),'一开始只看3号',sum(sample[:,2]<=actual[2]),'三滴取最低',sum(low<=min(actual)),'最低值中位数',np.median(low))
        print('第8页各柱的频数（从左到右）',np.bincount(np.searchsorted([min(actual),1.85,1.9,1.95,2.],low,side='left'),minlength=6).tolist())
if __name__=='__main__':
    main()
