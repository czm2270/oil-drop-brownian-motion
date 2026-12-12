"""用 numpy、pandas、scipy 和 matplotlib 从 Tracker 点位复算报告。重画图6还需原片和 PyAV。"""
from importlib.util import find_spec
from pathlib import Path
import numpy as np
import pandas as pd
from scipy import stats
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

DATA = Path(__file__).resolve().parent
LAGS = [5, 10, 20]
LAG_COLORS = ["#287987", "#CE7E37", "#704E8E"]
DROP_COLORS = ["#246E79", "#AC652F", "#74518E"]

def write(rows, name):
    df = pd.DataFrame(rows)
    df.to_csv(DATA / name, encoding="utf-8-sig", index=False, float_format="%.9g")
    return df

def check_and_load():
    raw = pd.read_csv(DATA / "Tracker布朗轨迹.csv").sort_values(["drop","clip","frame"])
    if raw.duplicated(["drop","clip","frame"]).any():
        raise ValueError("发现重复帧号")
    tracks = {}
    for (d,c),g in raw.groupby(["drop","clip"]):
        frame = g.frame.to_numpy()
        t = g.t_s.to_numpy()
        if not (np.array_equal(frame,np.arange(len(frame))) and np.allclose(t,frame/10) and np.isfinite(g.x_px).all()):
            raise ValueError(f"时间轴或坐标需要核查: {d}/{c}")
        tracks[(d,c)] = g.x_px.to_numpy()
    if len(tracks)!=12:
        raise ValueError("应有三颗油滴和十二段录像")
    return tracks

def separate_steps(x,k,p=0):
    return np.diff(x[p::k])

def pooled_width(sequences):
    df=sum(len(v)-1 for v in sequences)
    return np.sqrt(sum((len(v)-1)*np.var(v,ddof=1) for v in sequences)/df)

def all_start_ratios(tracks):
    """表5：每段取全部起点，各段分别减去均值，再按自由度合并。"""
    rows = []
    for d in range(1, 4):
        clips = [tracks[d, c] for c in range(1, 5)]

        def ratio(segments):
            widths = [pooled_width([x[k:] - x[:-k] for x in segments]) for k in (5, 20)]
            return widths[1] / widths[0]

        row = {"drop": d, "pooled_ratio_2_05": ratio(clips)}
        for i, x in enumerate(clips):
            row[f"only_clip_{i + 1}"] = ratio([x])
            row[f"omit_clip_{i + 1}"] = ratio(clips[:i] + clips[i + 1:])
        rows.append(row)
    return write(rows, "全部起点宽度比.csv")


def analyse():
    tracks=check_and_load()
    all_start_ratios(tracks)
    ms=[];fits=[];samples=[];summary=[]
    for (d,c),x in tracks.items():
        current=[]
        for k in range(1,41):
            dx=x[k:]-x[:-k]
            row=dict(drop=d,clip=c,lag_s=k/10,n=len(dx),mean_dx_px=dx.mean(),msd_px2=np.mean(dx**2),variance_px2=np.var(dx))
            ms.append(row);current.append(row)
        curve=pd.DataFrame(current)
        fit=dict(drop=d,clip=c,n_frames=len(x),net_x_px=x[-1]-x[0],msd_ratio_1_05=current[9]["msd_px2"]/current[4]["msd_px2"])
        for key,lo,hi in [("short",.2,1.),("main",.5,1.5),("long",1.,2.)]:
            part=curve[curve.lag_s.between(lo,hi)]
            for col,mode in [("msd_px2","raw"),("variance_px2","centered")]:
                reg=stats.linregress(part.lag_s,part[col])
                fit[f"D_{mode}_{key}"]=reg.slope/2
                if key=="main":
                    fit[f"R2_{mode}_main"]=reg.rvalue**2
                    fit[f"intercept_{mode}_main"]=reg.intercept
        fits.append(fit)
        for k in LAGS:
            dx=separate_steps(x,k)
            sd=np.std(dx,ddof=1);z=(dx-dx.mean())/sd
            test=stats.shapiro(dx)
            summary.append(dict(drop=d,clip=c,lag_s=k/10,n=len(dx),mean_dx_px=dx.mean(),sd_px=sd,positive=sum(dx>0),negative=sum(dx<0),zero=sum(dx==0),within_1sd=np.mean(abs(z)<=1),within_2sd=np.mean(abs(z)<=2),skew=stats.skew(dx,bias=False),W=test.statistic,p_raw=test.pvalue))
            for j,(v,zj) in enumerate(zip(dx,z)):
                samples.append(dict(drop=d,clip=c,lag_s=k/10,start_frame=j*k,end_frame=(j+1)*k,dx_px=v,z_within_clip=zj))
    ms=write(ms,"各段各间隔MSD.csv")
    fits=write(fits,"各段扩散拟合.csv")
    samples=write(samples,"三种间隔的非重叠位移.csv")
    ranks=np.argsort([r["p_raw"] for r in summary]);adj=0.
    for i,idx in enumerate(ranks):
        adj=min(1,max(adj,(len(ranks)-i)*summary[idx]["p_raw"]))
        summary[idx]["p_holm36"]=adj
    summary=write(summary,"每段分布统计.csv")
    phase=[];jack=[];widths=[]
    for d in range(1,4):
        clips=[tracks[(d,c)] for c in range(1,5)]
        for p in range(20):
            s=[pooled_width([separate_steps(x,k,p) for x in clips]) for k in LAGS]
            phase.append(dict(drop=d,start_offset_s=p/10,width_05=s[0],width_1=s[1],width_2=s[2],ratio_2_05=s[2]/s[0]))
        for removed in range(1,5):
            s=[pooled_width([separate_steps(x,k) for c,x in enumerate(clips,1) if c!=removed]) for k in LAGS]
            jack.append(dict(drop=d,omitted_clip=removed,width_05=s[0],width_1=s[1],width_2=s[2],ratio_2_05=s[2]/s[0]))
        for k in LAGS:
            v=samples[(samples['drop']==d)&(samples.lag_s==k/10)]
            s=pooled_width([separate_steps(x,k) for x in clips])
            widths.append(dict(drop=d,lag_s=k/10,n=len(v),width_px=s,raw_mean_dx_px=v.dx_px.mean(),positive=sum(v.dx_px>0),negative=sum(v.dx_px<0),zero=sum(v.dx_px==0),within_1sd=np.mean(abs(v.z_within_clip)<=1),within_2sd=np.mean(abs(v.z_within_clip)<=2)))
    phase=write(phase,"平移起点宽度复核.csv")
    jack=write(jack,"逐段剔除宽度复核.csv")
    widths=write(widths,"分油滴合并宽度.csv")
    return ms,fits,samples,summary,phase,jack,widths

def plot(data):
    ms,fits,samples,summary,phase,jack,widths=data
    f=Path("C:/Windows/Fonts/msyh.ttc")
    if f.exists():
        font_manager.fontManager.addfont(str(f))
        plt.rcParams["font.family"]=font_manager.FontProperties(fname=str(f)).get_name()
    plt.rcParams.update({"font.size":10,"axes.spines.top":False,"axes.spines.right":False,"axes.edgecolor":"#9BABAD","axes.unicode_minus":False,"text.color":"#172D36","axes.labelcolor":"#172D36","axes.axisbelow":True})
    fig,aa=plt.subplots(1,3,figsize=(8.9,2.9),sharex=True,sharey=True,layout="constrained")
    for ax,(d,grp),col in zip(aa,widths.groupby("drop"),DROP_COLORS):
        g=grp.sort_values("lag_s")
        xx=np.linspace(.45,2.05,100)
        ax.plot(xx,g.width_px.iloc[0]*np.sqrt(xx/.5),color="#707B80",ls="--",lw=1.25,label="半秒值给出的理论参考")
        ax.plot(g.lag_s,g.width_px,"o-",color=col,lw=1.8,ms=5,label="实测宽度")
        ax.set(xticks=[.5,1,2],xlabel="观察间隔 (s)",title=f"油滴 {d}",ylim=(1.4,4.25))
        ax.grid(axis="y",color="#dbe4e6",lw=.6)
    aa[0].set_ylabel("位移分布宽度 (px)")
    aa[0].legend(frameon=False,loc="upper left",fontsize=7)
    fig.savefig(DATA/"图1_分布宽度.png",dpi=210,bbox_inches="tight");plt.close(fig)
    fig,aa=plt.subplots(1,3,figsize=(8.9,2.8),sharex=True,sharey=True,layout="constrained")
    for ax,(d,grp),col in zip(aa,ms.groupby("drop"),DROP_COLORS):
        g=grp[grp.lag_s<=3]
        for _,a in g.groupby("clip"): ax.plot(a.lag_s,a.msd_px2,color=col,alpha=.46,lw=.9)
        mean=g.groupby("lag_s").msd_px2.mean();ax.plot(mean.index,mean,color=col,lw=2.5)
        ax.axvspan(.5,1.5,color="#797E80",alpha=.09,linewidth=0)
        ax.set(title=f"油滴 {d}",xlabel="时间间隔 (s)",xticks=[0,1,2,3],xlim=(0,3),ylim=(0,27))
        ax.grid(axis="y",color="#dbe4e6",lw=.6)
    aa[0].set_ylabel("水平均方位移 (px²)")
    fig.savefig(DATA/"图3_各段均方位移.png",dpi=210,bbox_inches="tight");plt.close(fig)
    fig,aa=plt.subplots(1,3,figsize=(8.9,3.0),sharex=True,sharey=True,layout="constrained")
    limit=np.ceil(max(abs(samples.dx_px)))
    edges=np.arange(-limit-.5,limit+1.5,1)
    for ax,(d,g) in zip(aa,samples.groupby("drop")):
        for (lag,group),color in zip(g.groupby("lag_s"),LAG_COLORS):
            ax.hist(group.dx_px,bins=edges,density=True,histtype="step",linewidth=1.6,color=color,label=f"{lag:g} 秒")
        ax.axvline(0,c="#9CA1A4",lw=.6,ls=":")
        ax.set(title=f"油滴 {d}",xlabel="水平位移 (px)",xlim=(edges[0],edges[-1]))
        ax.grid(axis="y",color="#dbe4e6",lw=.6)
    aa[0].set_ylabel("概率密度 (1/px)");aa[-1].legend(fontsize=8,frameon=False)
    fig.savefig(DATA/"图4_有符号位移直方图.png",dpi=210,bbox_inches="tight");plt.close(fig)
    fig,aa=plt.subplots(1,2,figsize=(8.9,2.9),layout="constrained")
    for d,color in enumerate(DROP_COLORS,1):
        p=phase[phase['drop']==d];aa[0].plot(p.start_offset_s,p.ratio_2_05,marker=".",lw=1.2,color=color,label=f"油滴 {d}")
        g=summary[summary['drop']==d].pivot(index='clip',columns='lag_s',values='sd_px')
        aa[1].plot(g.index,g[2]/g[.5],marker="o",ms=4,lw=1.25,color=color)
    for a in aa:
        a.axhline(2,color="#656B72",ls="--",lw=.9);a.grid(axis="y",color="#dbe4e6",lw=.6)
    aa[0].set(xlabel="各段共同起点偏移 (s)",ylabel="两秒宽度 / 半秒宽度");aa[0].legend(frameon=False,fontsize=8,ncol=2)
    aa[1].set(xlabel="单独分析的录像段号",xticks=[1,2,3,4],ylabel="两秒宽度 / 半秒宽度")
    fig.savefig(DATA/"图5_重复录像与起点敏感性.png",dpi=210,bbox_inches="tight");plt.close(fig)

def oil_drop_physics(fits=None, *, x_um_per_px=1600 / 672, y_um_per_px=1600 / 672,
                     temperature_K=296.45, oil_density=979.0, air_density=1.20,
                     viscosity=1.83e-5, gravity=9.794, pressure_Pa=101325,
                     slip_b_N_per_m=0.00823):
    """从逐段扩散拟合和下落轨迹计算物理量。横向沿用纵向标尺。

    实验温度为23.3°C，气压用仪器设定值760mmHg。

    主结果扣除浮力，并在终端下落和热扩散两处使用相同的滑移修正。
    函数可单独调用；默认读取各段扩散拟合.csv，并返回写入的三行数据。
    """
    if fits is None:
        fits = pd.read_csv(DATA / "各段扩散拟合.csv")
    falls = pd.read_csv(DATA / "Tracker下落轨迹.csv")
    delta_rho = oil_density - air_density
    if min(x_um_per_px, y_um_per_px, temperature_K, delta_rho,
           viscosity, gravity, pressure_Pa) <= 0 or slip_b_N_per_m < 0:
        raise ValueError("标尺、温度、密度差及输运参数须有物理意义")
    slip_length = slip_b_N_per_m / pressure_Pa
    rows = []
    for drop, group in fits.groupby("drop", sort=True):
        g = falls[falls["drop"] == drop]
        v_px_s = -stats.linregress(g.t_s, g.y_px).slope
        if v_px_s <= 0:
            raise ValueError(f"油滴{drop}未给出向下的终端速度")
        v_m_s = v_px_s * y_um_per_px * 1e-6
        d_px = group.D_centered_main.mean()
        d_sd_px = group.D_centered_main.std(ddof=1)
        d_um = d_px * x_um_per_px**2
        r_stokes = np.sqrt(9 * viscosity * v_m_s / (2 * delta_rho * gravity))
        r_corrected = np.hypot(r_stokes, slip_length / 2) - slip_length / 2
        slip_factor = 1 + slip_length / r_corrected
        kbt_stokes = 6 * np.pi * viscosity * r_stokes * d_um * 1e-12
        kbt_corrected = 6 * np.pi * viscosity * r_corrected * d_um * 1e-12 / slip_factor
        rows.append(dict(drop=drop, n_brownian_clips=len(group), n_fall_points=len(g),
                         x_um_per_px=x_um_per_px, y_um_per_px=y_um_per_px,
                         temperature_K=temperature_K, rho_oil_kg_m3=oil_density,
                         rho_air_kg_m3=air_density, eta_Pa_s=viscosity, g_m_s2=gravity,
                         p_Pa=pressure_Pa, b_N_m=slip_b_N_per_m,
                         D_px2_s=d_px, D_between_clips_sd_px2_s=d_sd_px,
                         D_um2_s=d_um, D_between_clips_sd_um2_s=d_sd_px * x_um_per_px**2,
                         D_short_px2_s=group.D_centered_short.mean(),
                         D_long_px2_s=group.D_centered_long.mean(),
                         fall_px_s=v_px_s, fall_um_s=v_m_s * 1e6,
                         r_stokes_um=r_stokes * 1e6, r_slip_um=r_corrected * 1e6,
                         slip_factor=slip_factor, kBT_stokes_J=kbt_stokes,
                         kBT_slip_J=kbt_corrected, kB_stokes_J_K=kbt_stokes/temperature_K,
                         kB_slip_J_K=kbt_corrected/temperature_K))
    return write(rows, "扩散系数与玻尔兹曼常量.csv")


def plot_scale_and_fall(physics):
    """从1号油滴0 V原片第100帧重建图6。解码原片需要 PyAV (pip install av)。"""
    import av

    video = next((DATA.parent / "Tracker工程").rglob("油滴1自由下落.mov"))
    with av.open(str(video)) as container:
        for n, frame in enumerate(container.decode(video=0)):
            if n == 100:
                gray = frame.to_ndarray(format="gray")
                break
        else:
            raise ValueError(f"未读取到第100帧：{video}")

    font = Path("C:/Windows/Fonts/msyh.ttc")
    if font.exists():
        font_manager.fontManager.addfont(str(font))
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=str(font)).get_name()
    falls = pd.read_csv(DATA / "Tracker下落轨迹.csv")
    fig, (left, right) = plt.subplots(1, 2, figsize=(7.55, 3.25),
                                     gridspec_kw={"width_ratios": [1.1, 1]}, layout="constrained")
    left.imshow(gray, cmap="gray", vmin=0, vmax=255, interpolation="nearest")
    left.set_xlim(125, 1230)
    left.set_ylim(850, 24)
    left.set_axis_off()
    left.set_title("原片上的纵向标尺", fontsize=12)
    left.annotate("", (210, 138), (210, 810),
                  arrowprops=dict(arrowstyle="<->", color="#FFDD71", lw=1.5, shrinkA=0, shrinkB=0))
    left.text(230, 465, "1.6 mm\n672 px", color="#FFDD71", va="center", fontsize=10,
              bbox=dict(facecolor="#25282B", edgecolor="none", pad=2))
    right.set_title("零电压下的油滴下落", fontsize=12)
    for (_, row), color in zip(physics.iterrows(), DROP_COLORS):
        drop = int(row["drop"])
        g = falls[falls["drop"] == drop].sort_values("t_s")
        elapsed = g.t_s - g.t_s.iloc[0]
        distance = (g.y_px.iloc[0] - g.y_px) * row.y_um_per_px
        right.scatter(elapsed, distance, s=5, color=color, alpha=.45, linewidths=0)
        intercept = distance.mean() - row.fall_um_s * elapsed.mean()
        endpoints = np.array([0, elapsed.max()])
        right.plot(endpoints, row.fall_um_s * endpoints + intercept, lw=1.2, color=color,
                   label=f"{drop} 号   {row.fall_um_s:.1f} µm/s")
    right.set(xlabel="距首个定位点的时间 (s)", ylabel="向下位移 (µm)", xlim=(-.5, 24))
    right.tick_params(labelsize=8)
    right.spines[["top", "right"]].set_visible(False)
    right.grid(axis="y", color="#D2DBDD", lw=.55)
    right.legend(loc="upper left", fontsize=7.6, frameon=False, handlelength=1.6)
    fig.savefig(DATA / "图6_标尺与零电压下落.png", dpi=240, bbox_inches="tight")
    plt.close(fig)


if __name__=="__main__":
    result = analyse()
    plot(result)
    physics = oil_drop_physics(result[1])
    kb = physics.kB_slip_J_K
    # 第9.1节：先求各滴四段录像的标准误，再合成三滴均值的重复性标准不确定度。
    se = kb * physics.D_between_clips_sd_um2_s / physics.D_um2_s / np.sqrt(physics.n_brownian_clips)
    u = np.linalg.norm(se) / len(kb)
    print(f"kB=({kb.mean()*1e23:.3f}±{u*1e23:.3f})×10⁻²³J/K（录像间重复性）")
    print(f"相对定义值偏差：{kb.mean()/1.380649e-23 - 1:.1%}")
    if find_spec("av") and any((DATA.parent / "Tracker工程").rglob("油滴1自由下落.mov")):
        plot_scale_and_fall(physics)
    else:
        print("数表已更新。重画图6需 PyAV 和 Tracker工程中的油滴1自由下落.mov。")
