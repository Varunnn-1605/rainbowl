"""Sets the price for a month, using only the weather before it. Same model as the notebook."""
from collections import namedtuple
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit, gammaln
from scipy.stats import betabinom

RAIN_MM, STORM_MM, HOT_Q, HOT_WINDOW = 10, 20, .70, 36
MAX_SHARE, TARGET, WARM = .15, .90, 24
N, QS = np.arange(32), (.1, .5, .9)
STEPS = np.linspace(1 / MAX_SHARE, 31, 600)
Panel = namedtuple("Panel", "X moy dim per")


def thresholds(w, first_scored="2020-01"):
    """A hot day is hotter than 70% of the last 36 months. The line moves once a month."""
    out, first = np.empty(len(w)), pd.Period(first_scored, "M").ordinal
    for _, g in w.groupby("city"):
        x, idx = g.tmax_c.to_numpy(), g.date.dt.to_period("M").map(lambda p: p.ordinal).to_numpy()
        th = np.full(len(g), np.quantile(x[idx < first], HOT_Q))
        for k in np.unique(idx[idx >= first]):
            th[idx == k] = np.quantile(x[(idx >= k - HOT_WINDOW) & (idx < k)], HOT_Q)
        out[g.index] = th
    return out


def month_counts(w):
    """Weather days per city and complete month, for both kinds of pledge."""
    w = w.sort_values(["city", "date"], ignore_index=True)
    rain = w.rain_mm >= RAIN_MM; hot = ~rain & (w.tmax_c >= thresholds(w))
    d = pd.DataFrame({"city": w.city, "month": w.date.dt.to_period("M"), "rain": rain.astype(int), "both": (rain | hot).astype(int)})
    g = d.groupby(["city", "month"]); m, n = g[["rain", "both"]].sum(), g.size()
    return m[n.to_numpy() == n.index.get_level_values("month").days_in_month].reset_index()


def features(P, i, oni):
    usual = np.stack([P.X[:, :i][:, P.moy[:i] == k].mean(1) for k in range(12)], 1)
    an = P.X[:, :i] - usual[:, P.moy[:i]]; a = 2 * np.pi * P.moy[i] / 12; k = len(P.X)
    return np.column_stack([usual[:, P.moy[i]], an[:, -1], an[:, -12:].mean(1), np.full(k, oni[P.per[i].ordinal - 3]), np.full(k, np.cos(a)), np.full(k, np.sin(a))])


class BetaBinomial:
    def design(s, F, dim):
        p = np.clip(F[:, 0] / dim, .03, .97); per_day = 1 / (dim * p * (1 - p)); e = F[:, 3].clip(s.lo, s.hi)
        return np.column_stack([np.ones(len(F)), np.log(p / (1 - p)), F[:, 1] * per_day, F[:, 2] * per_day, e, e * F[:, 4], e * F[:, 5]])

    def loss(s, w, A, y, n):
        mu, k = expit(np.clip(A @ w[:-1], -6, 6)), np.exp(np.clip(w[-1], -1, 6)); a, b = mu * k, (1 - mu) * k
        ll = gammaln(n + 1) - gammaln(y + 1) - gammaln(n - y + 1) + gammaln(y + a) + gammaln(n - y + b) - gammaln(n + k) + gammaln(k) - gammaln(a) - gammaln(b)
        return -ll.sum() + 5 * ((w - s.prior)[:-1] ** 2).sum()

    def fit(s, F, y, dim):
        s.lo, s.hi = F[:, 3].min(), F[:, 3].max(); A = s.design(F, dim); s.prior = np.r_[0, 1, np.zeros(A.shape[1] - 2), 2.5]
        s.w = minimize(s.loss, s.prior, args=(A, y, dim), method="L-BFGS-B").x; return s

    def pmf(s, F, dim):
        mu, k = expit(s.design(F, dim) @ s.w[:-1])[:, None], np.exp(s.w[-1])
        return betabinom.pmf(N[None], dim[:, None], mu * k, (1 - mu) * k)


def card(pmf):
    paid = np.stack([(pmf * np.minimum(1, N / g)).sum(-1) for g in STEPS], -1)
    n0 = float(STEPS[np.clip((paid >= TARGET).sum(-1) - 1, 0, len(STEPS) - 1)]); q = [int((pmf.cumsum() < p - 1e-9).sum()) for p in QS]
    return {"days_to_limit": round(n0, 4), "p10": q[0], "p50": q[1], "p90": q[2], "expected": round(float((pmf * np.minimum(1, N / n0)).sum()), 4)}


def price_month(weather, oni, month):
    """`weather`: city, date, rain_mm, tmax_c. Anything from `month` onwards is thrown away before we start."""
    month = pd.Period(month, "M"); w = weather[weather.date < month.start_time].copy(); counts = month_counts(w); out = {}
    if counts.month.max() != month - 1 or counts.groupby("city").month.max().nunique() != 1:
        raise ValueError(f"can't price {month}: {month - 1} isn't complete")
    if month.ordinal - 3 not in oni:
        raise ValueError(f"can't price {month}: the El Nino index for {month - 3} isn't out yet")
    recent = w[w.date >= (month - HOT_WINDOW).start_time]
    for kind in ("both", "rain"):
        B = counts.pivot(index="city", columns="month", values=kind).sort_index(); per = B.columns.append(pd.PeriodIndex([month]))
        P = Panel(np.column_stack([B.to_numpy(float), np.zeros(len(B))]), per.month.to_numpy() - 1, per.days_in_month.to_numpy(), per)
        i, k = len(per) - 1, len(B); F = np.concatenate([features(P, j, oni) for j in range(WARM, i)])
        pmf = BetaBinomial().fit(F, P.X[:, WARM:i].T.ravel(), np.repeat(P.dim[WARM:i], k)).pmf(features(P, i, oni), np.full(k, P.dim[i]))
        for c, p in zip(B.index, pmf): out.setdefault(c, {})[kind] = card(p)
    return {c: {"hot_c": round(float(np.quantile(recent[recent.city == c].tmax_c, HOT_Q)), 1), **v} for c, v in out.items()}


def read_oni(table):
    season = {s: i + 1 for i, s in enumerate("DJF JFM FMA MAM AMJ MJJ JJA JAS ASO SON OND NDJ".split())}
    return {pd.Period(year=int(y), month=season[s], freq="M").ordinal: float(a) for s, y, a in zip(table.SEAS, table.YR, table.ANOM)}
