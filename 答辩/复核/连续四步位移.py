"""用Tracker的原始横坐标复算报告第6.5节（PPT第6页）。

每个两秒区间包含四个半秒位移。起点每次平移一帧，不跨录像段。
保留全部帧。分别对每段、每一步去均值，再合并四段的协方差。
"""
from pathlib import Path

import numpy as np

from 录像与模拟 import tracks


DATA = Path(__file__).resolve().parents[2] / "数据与图"


def steps(x):
    """各行对应一个起点，每列是连续四步中的一步，单位为px。"""
    if len(x) < 22:
        raise ValueError("估计协方差至少需要两个完整的2s区间")
    points = np.lib.stride_tricks.sliding_window_view(x, 21)[:, ::5]
    parts = np.diff(points, axis=1)
    np.testing.assert_allclose(parts.sum(axis=1), x[20:] - x[:-20], atol=1e-10)
    return parts


def pooled_covariance(clips):
    matrices = []
    net = []
    for x in clips:
        parts = steps(x)
        matrices.append(parts - parts.mean(axis=0))
        displacement = x[20:] - x[:-20]
        net.append(displacement - displacement.mean())
    sample = np.vstack(matrices)
    direct = np.concatenate(net)
    # 每段分别估计了各列的均值。自由度用于计算合并样本协方差。
    df = len(sample) - len(clips)
    cov = sample.T @ sample / df
    variance = direct @ direct / df
    np.testing.assert_allclose(cov.sum(), variance, rtol=1e-10)
    return cov, variance, len(sample), df


def main():
    trajectories = tracks(DATA)
    clips = [trajectories[3, clip] for clip in range(1, 5)]
    example = steps(clips[0])[559]
    print("3号第1段，55.9–57.9s的四步位移(px)", np.round(example, 4))
    print(f"净位移{example.sum():+.4f}px")
    cov, var, n, df = pooled_covariance(clips)
    print(f"2s区间数{n}，合并自由度{df}")
    print("四步协方差矩阵(px²)")
    print(np.array2string(cov, precision=6))
    separate = np.trace(cov)
    pairs = 2 * np.triu(cov, k=1).sum()
    adjacent = 2 * np.diag(cov, k=1).sum()
    np.testing.assert_allclose(separate + pairs, var)
    print(f"各步方差之和{separate:.6f}px²，两秒位移方差{var:.6f}px²")
    print(f"全部协方差项{pairs:.6f}px²，相邻三对{adjacent:.6f}px²")
    if not np.isclose(pairs, 0):
        print(f"相邻三对的贡献占方差差额的{adjacent / pairs:.1%}")


if __name__ == "__main__":
    main()
