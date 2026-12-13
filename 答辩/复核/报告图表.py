"""用原始坐标、逐帧亮度表和5万次模拟重画报告图4—6，并输出表3—5的数字。
在仓库根目录运行 python 答辩/复核/报告图表.py --output 图表复算
"""
from pathlib import Path
import argparse
import numpy as np
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
from matplotlib.ticker import FuncFormatter
from matplotlib import font_manager
from matplotlib.lines import Line2D
import 录像与模拟 as experiment

HERE=Path(__file__).resolve().parent
DATA=HERE.parent.parent/'数据与图'
INK='#192F39'
BLUE='#116A83'
ORANGE='#C55A13'
VIOLET='#7852A1'
SLATE='#586C7C'
GRID='#D4E0E4'

def style():
    families={item.name for item in font_manager.fontManager.ttflist}
    family=next((f for f in ('Microsoft YaHei','Noto Sans CJK SC','Noto Sans SC',
                              'Source Han Sans SC','PingFang SC','SimHei') if f in families),None)
    if family is None:
        raise RuntimeError('绘图需要中文字体，例如微软雅黑或思源黑体。')
    plt.rcParams.update({'font.family':family,'font.size':10.8,'axes.edgecolor':'#899CA5',
                         'text.color':INK,'axes.labelcolor':INK,'xtick.color':INK,'ytick.color':INK,
                         'xtick.labelsize':10,'ytick.labelsize':10,'axes.spines.top':False,
                         'axes.spines.right':False,'axes.axisbelow':True,'axes.unicode_minus':False,
                         'savefig.dpi':330,'savefig.facecolor':'white','axes.linewidth':.85})
def save(fig,path):
    fig.savefig(path)
    plt.close(fig)

def measure(x,keep):
    curves=[]
    ratios=[]
    lags=np.arange(5,21)
    for d in (1,2,3):
        clips=[x[d,c] for c in range(1,5)]
        keep_d=[keep[d,c] for c in range(1,5)]
        w=np.sqrt([experiment.pooled(clips,k) for k in lags])
        ratio=w[-1]/w[0]
        print('表3',d,*w[[0,5,-1]],ratio)
        print('表4',d,sum(len(a)-1 for a in clips),sum((~m).sum() for m in keep_d),
              ratio,experiment.ratio(clips,keep_d))
        curves.append(w)
        ratios.append(ratio)
    # 第3颗油滴。用半秒、两秒估计的直线预报更短时距的方差。
    clips=[x[3,c] for c in range(1,5)]
    keep_d=[keep[3,c] for c in range(1,5)]
    v5,v20=[experiment.pooled(clips,k,keep_d) for k in (5,20)]
    for k in (2,3,4):
        pairs=sum(np.count_nonzero(m[k:] & m[:-k]) for m in keep_d)
        pred=v5+(v20-v5)*(k-5)/15
        v=experiment.pooled(clips,k,keep_d)
        print('表5',k/10,pairs,pred,v,pred-v)
    return lags/10,curves,min(ratios)
def widths(folder,lag,curves):
    fig,axes=plt.subplots(1,3,figsize=(8.6,2.97),sharey=True)
    fig.subplots_adjust(left=.083,right=.985,top=.727,bottom=.264,wspace=.115)
    for d,(ax,w,col) in enumerate(zip(axes,curves,(BLUE,ORANGE,VIOLET)),1):
        ax.grid(axis='y',color=GRID,linewidth=.7)
        ax.plot(lag,w[0]*np.sqrt(lag/.5),color=SLATE,ls='--',lw=1.6)
        ax.plot(lag,w,'o-',markersize=3.5,color=col,lw=1.8)
        ax.set(xlim=(.435,2.07),ylim=(1.5,4.02),xticks=(.5,1,1.5,2),
               yticks=(1.5,2,2.5,3,3.5,4))
        ax.set_title(f'{d}号油滴',fontsize=11.3,pad=5,color=col)
        ax.tick_params(length=3,pad=3)
    axes[0].set_ylabel('标准差(px)',labelpad=3)
    fig.text(.53,.025,'观察间隔(s)',ha='center',va='bottom')
    fig.legend([Line2D([0],[0],marker='o',color=INK,lw=1.8,ms=4),
                Line2D([0],[0],color=SLATE,lw=1.6,ls='--')],
               ['实测标准差','按0.5s实测宽度推算的平方根关系'],
               ncol=2,loc='upper center',bbox_to_anchor=(.53,1.027),frameon=False,
               handlelength=2.0,columnspacing=1.8,handletextpad=.48)
    save(fig,folder/'图4_位移宽度.png')
def brightness(folder,rows):
    v=[r for r in rows if r['drop']=='3' and r['clip']=='4'][:30]
    later=np.array([int(r['later_frame']) for r in v])
    percent=100*np.array([float(r['changed_Y_fraction']) for r in v])
    near=percent<10
    fig,ax=plt.subplots(figsize=(8.6,2.55))
    fig.subplots_adjust(left=.098,right=.981,top=.92,bottom=.30)
    ax.set(ylim=(-4,102),xlim=(.45,30.55),xticks=[2,7,12,17,22,27,30],
           ylabel='变化像素占比',yticks=[0,25,50,75,100],xlabel='相邻两帧中后一帧的帧号')
    ax.yaxis.set_major_formatter(FuncFormatter(lambda y,i:f'{y:g}%'))
    ax.grid(axis='y',color=GRID,lw=.6)
    ax.plot(later,percent,color='#8098A3',linewidth=1.25,zorder=2)
    ax.axhline(10,ls='--',lw=1.35,color=ORANGE)
    ax.scatter(later[~near],percent[~near],s=20,marker='o',color=BLUE,zorder=3)
    ax.scatter(later[near],percent[near],s=38,marker='D',color=ORANGE,zorder=4)
    ax.text(29.95,16,'10%',color=ORANGE,ha='right',va='bottom',fontsize=10.3)
    ax.tick_params(axis='x',length=3,pad=3)
    save(fig,folder/'图5_相邻帧亮度.png')
def histogram(folder,low,cut):
    # 实测值作为分组边界，按(x-0.01,x]计数，实测值左侧的面积与模拟频率对应。
    step=.01
    k1=int(np.floor((low.min()-cut)/step))
    k2=int(np.ceil((low.max()-cut)/step))
    edges=cut+step*np.arange(k1,k2+1)
    counts=np.diff(np.searchsorted(np.sort(low),edges,side='right'))
    tail=edges[1:]<=cut
    assert counts.sum()==low.size and counts[tail].sum()==np.count_nonzero(low<=cut)
    percent=100*counts/len(low)
    med=np.median(low)
    print('图6',cut,'三滴最低值的中位数',med,'不高于实测',counts[tail].sum(),'总轮数',len(low))
    fig,ax=plt.subplots(figsize=(8.6,3.58))
    fig.subplots_adjust(left=.092,right=.973,top=.917,bottom=.215)
    ax.grid(axis='y',color=GRID,lw=.7)
    ax.bar(edges[:-1],percent,width=step,align='edge',color=np.where(tail,ORANGE,BLUE),
           edgecolor='white',linewidth=.35,zorder=2)
    ax.set_xlim(min(1.62,edges[0]-.005),max(2.12,edges[-1]+.005))
    ax.set_xticks(np.arange(1.65,2.111,.05))
    ax.xaxis.set_major_formatter(FuncFormatter(lambda a,i:f'{a:.2f}'))
    ax.set_ylim(0,8.)
    ax.set_yticks(range(0,9,2))
    ax.yaxis.set_major_formatter(FuncFormatter(lambda y,i:f'{y:g}%'))
    ax.set_xlabel('每轮三颗油滴中最低的宽度比',labelpad=5)
    ax.set_ylabel('模拟轮数占比',labelpad=5)
    ax.axvline(cut,color=ORANGE,lw=1.45,ls='--',ymax=.86)
    ax.text(cut-.008,6.92,f'实测值{cut:.3f}',color=ORANGE,ha='right',va='center')
    ax.text(cut-.008,5.99,f'左侧占{100*counts[tail].sum()/low.size:.2f}%',color=ORANGE,ha='right',va='center')
    ax.axvline(med,color=INK,lw=1.1,ls='--',ymax=.935)
    ax.text(med+.011,7.48,f'模拟中位数{med:.3f}',color=INK,ha='left',va='center')
    save(fig,folder/'图6_普通扩散模拟.png')
def main():
    arg=argparse.ArgumentParser()
    arg.add_argument('--output',type=Path,default=Path('图表复算'))
    opt=arg.parse_args()
    style()
    opt.output.mkdir(exist_ok=True,parents=True)
    changes=HERE/'相邻帧亮度变化.csv'
    x=experiment.tracks(DATA)
    keep=experiment.screen(DATA,None,x,changes)
    lag,curves,cut=measure(x,keep)
    widths(opt.output,lag,curves)
    brightness(opt.output,experiment.rows(changes))
    low=experiment.simulation(keep,50000,False).min(axis=1)
    histogram(opt.output,low,cut)
if __name__=='__main__':
    main()
