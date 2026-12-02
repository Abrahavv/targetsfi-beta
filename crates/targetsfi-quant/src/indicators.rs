use crate::liquidity::OhlcvCandle;
use crate::orderflow_chart::TimedFill;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum IndicatorSpec {
    Ema {
        id: String,
        period: usize,
        color: String,
    },
    Sma {
        id: String,
        period: usize,
        color: String,
    },
    Vwap {
        id: String,
        show_bands: bool,
        color: String,
    },
    Bollinger {
        id: String,
        period: usize,
        mult: f64,
        color: String,
    },
    AtrBands {
        id: String,
        period: usize,
        mult: f64,
        color: String,
    },
    Rsi {
        id: String,
        period: usize,
        color: String,
    },
    Macd {
        id: String,
        fast: usize,
        slow: usize,
        signal: usize,
    },
    CandleCvd {
        id: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OverlaySeries {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub color: String,
    pub values: Vec<Option<f64>>,
    pub upper: Option<Vec<Option<f64>>>,
    pub lower: Option<Vec<Option<f64>>>,
    pub upper2: Option<Vec<Option<f64>>>,
    pub lower2: Option<Vec<Option<f64>>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubPaneSeries {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub is_real_fills: bool,
    pub primary: Vec<Option<f64>>,
    pub secondary: Option<Vec<Option<f64>>>,
    pub histogram: Option<Vec<Option<f64>>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndicatorBundle {
    pub overlays: Vec<OverlaySeries>,
    pub subpanes: Vec<SubPaneSeries>,
}

type OptSeries = Vec<Option<f64>>;
type BandTuple = (OptSeries, OptSeries, OptSeries);
type VwapTuple = (
    OptSeries,
    Option<OptSeries>,
    Option<OptSeries>,
    Option<OptSeries>,
    Option<OptSeries>,
);

fn calc_ema_vec(closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let p = period.clamp(2, 500);
    let n = closes.len();
    let mut out = vec![None; n];
    if n < p {
        return out;
    }
    let mut sum = 0.0;
    for &v in &closes[..p] {
        if !v.is_finite() {
            return out;
        }
        sum += v;
    }
    let mut prev = sum / p as f64;
    out[p - 1] = Some(prev);
    let k = 2.0 / (p as f64 + 1.0);
    for i in p..n {
        let c = closes[i];
        if !c.is_finite() {
            out[i] = Some(prev);
            continue;
        }
        prev = c * k + prev * (1.0 - k);
        out[i] = Some(prev);
    }
    out
}

fn calc_sma_vec(closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let p = period.clamp(2, 500);
    let n = closes.len();
    let mut out = vec![None; n];
    let mut win_sum = 0.0;
    for i in 0..n {
        let v = if closes[i].is_finite() { closes[i] } else { 0.0 };
        win_sum += v;
        if i >= p {
            let old = if closes[i - p].is_finite() { closes[i - p] } else { 0.0 };
            win_sum -= old;
        }
        if i + 1 >= p {
            out[i] = Some(win_sum / p as f64);
        }
    }
    out
}

fn calc_session_vwap(candles: &[OhlcvCandle], show_bands: bool) -> VwapTuple {
    let n = candles.len();
    let mut mid = vec![None; n];
    let mut u1 = vec![None; n];
    let mut l1 = vec![None; n];
    let mut u2 = vec![None; n];
    let mut l2 = vec![None; n];

    let mut cur_day = i64::MIN;
    let mut cum_pv = 0.0;
    let mut cum_v = 0.0;
    let mut cum_p2v = 0.0;

    for (i, c) in candles.iter().enumerate() {
        if !c.h.is_finite() || !c.l.is_finite() || !c.c.is_finite() || c.c <= 0.0 {
            continue;
        }
        let day = if c.t > 10_000_000_000 {
            c.t / 86_400_000
        } else {
            c.t / 86_400
        };
        if day != cur_day {
            cur_day = day;
            cum_pv = 0.0;
            cum_v = 0.0;
            cum_p2v = 0.0;
        }
        let tp = (c.h + c.l + c.c) / 3.0;
        let vol = if c.v.is_finite() && c.v > 0.0 { c.v } else { 1.0 };
        cum_pv += tp * vol;
        cum_v += vol;
        cum_p2v += tp * tp * vol;

        let vwap = cum_pv / cum_v.max(1e-9);
        mid[i] = Some(vwap);
        if show_bands {
            let var = ((cum_p2v / cum_v.max(1e-9)) - vwap * vwap).max(0.0);
            let std = var.sqrt();
            u1[i] = Some(vwap + std);
            l1[i] = Some(vwap - std);
            u2[i] = Some(vwap + 2.0 * std);
            l2[i] = Some(vwap - 2.0 * std);
        }
    }

    if show_bands {
        (mid, Some(u1), Some(l1), Some(u2), Some(l2))
    } else {
        (mid, None, None, None, None)
    }
}

fn calc_bollinger(closes: &[f64], period: usize, mult: f64) -> BandTuple {
    let p = period.clamp(2, 500);
    let m = if mult.is_finite() && mult > 0.0 { mult.clamp(0.5, 5.0) } else { 2.0 };
    let n = closes.len();
    let mut mid = vec![None; n];
    let mut upper = vec![None; n];
    let mut lower = vec![None; n];

    for i in 0..n {
        if i + 1 < p {
            continue;
        }
        let slice = &closes[(i + 1 - p)..=i];
        let mean = slice.iter().sum::<f64>() / p as f64;
        let var = slice.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / p as f64;
        let std = var.sqrt();
        if mean.is_finite() && std.is_finite() {
            mid[i] = Some(mean);
            upper[i] = Some(mean + m * std);
            lower[i] = Some(mean - m * std);
        }
    }
    (mid, upper, lower)
}

fn calc_atr_bands(candles: &[OhlcvCandle], period: usize, mult: f64) -> BandTuple {
    let p = period.clamp(2, 500);
    let m = if mult.is_finite() && mult > 0.0 { mult.clamp(0.5, 6.0) } else { 2.0 };
    let n = candles.len();
    let mut mid = vec![None; n];
    let mut upper = vec![None; n];
    let mut lower = vec![None; n];
    if n < p {
        return (mid, upper, lower);
    }

    let mut trs = Vec::with_capacity(n);
    for i in 0..n {
        let c = &candles[i];
        let tr = if i == 0 {
            (c.h - c.l).abs()
        } else {
            let prev_c = candles[i - 1].c;
            (c.h - c.l)
                .abs()
                .max((c.h - prev_c).abs())
                .max((c.l - prev_c).abs())
        };
        trs.push(if tr.is_finite() { tr } else { 0.0 });
    }

    let closes: Vec<f64> = candles.iter().map(|c| c.c).collect();
    let ema = calc_ema_vec(&closes, p);
    let mut atr = trs[..p].iter().sum::<f64>() / p as f64;

    for i in (p - 1)..n {
        if i >= p {
            atr = ((atr * (p as f64 - 1.0)) + trs[i]) / p as f64;
        }
        if let Some(base) = ema[i] {
            mid[i] = Some(base);
            upper[i] = Some(base + m * atr);
            lower[i] = Some((base - m * atr).max(0.0));
        }
    }
    (mid, upper, lower)
}

fn calc_rsi_wilder(closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let p = period.clamp(2, 200);
    let n = closes.len();
    let mut out = vec![None; n];
    if n <= p {
        return out;
    }

    let mut gain_sum = 0.0;
    let mut loss_sum = 0.0;
    for i in 1..=p {
        let diff = closes[i] - closes[i - 1];
        if diff >= 0.0 {
            gain_sum += diff;
        } else {
            loss_sum += -diff;
        }
    }
    let mut avg_gain = gain_sum / p as f64;
    let mut avg_loss = loss_sum / p as f64;

    let to_rsi = |g: f64, l: f64| -> f64 {
        if l <= 1e-12 {
            if g <= 1e-12 { 50.0 } else { 100.0 }
        } else {
            100.0 - (100.0 / (1.0 + g / l))
        }
    };
    out[p] = Some(to_rsi(avg_gain, avg_loss));

    for i in (p + 1)..n {
        let diff = closes[i] - closes[i - 1];
        let g = if diff > 0.0 { diff } else { 0.0 };
        let l = if diff < 0.0 { -diff } else { 0.0 };
        avg_gain = (avg_gain * (p as f64 - 1.0) + g) / p as f64;
        avg_loss = (avg_loss * (p as f64 - 1.0) + l) / p as f64;
        out[i] = Some(to_rsi(avg_gain, avg_loss));
    }
    out
}

fn calc_macd(closes: &[f64], fast: usize, slow: usize, signal: usize) -> BandTuple {
    let f_p = fast.clamp(2, 100);
    let s_p = slow.clamp(f_p + 1, 200);
    let sig_p = signal.clamp(2, 100);
    let n = closes.len();

    let ema_f = calc_ema_vec(closes, f_p);
    let ema_s = calc_ema_vec(closes, s_p);

    let mut macd_line = vec![None; n];
    let mut first_valid = None;
    for i in 0..n {
        if let (Some(f), Some(s)) = (ema_f[i], ema_s[i]) {
            macd_line[i] = Some(f - s);
            if first_valid.is_none() {
                first_valid = Some(i);
            }
        }
    }

    let mut sig_line = vec![None; n];
    let mut hist = vec![None; n];
    if let Some(start) = first_valid {
        let vals: Vec<f64> = macd_line[start..].iter().map(|v| v.unwrap_or(0.0)).collect();
        let sig_sub = calc_ema_vec(&vals, sig_p);
        for (offset, sv) in sig_sub.into_iter().enumerate() {
            let idx = start + offset;
            sig_line[idx] = sv;
            if let (Some(m), Some(s)) = (macd_line[idx], sv) {
                hist[idx] = Some(m - s);
            }
        }
    }

    (macd_line, sig_line, hist)
}

fn calc_candle_cvd(candles: &[OhlcvCandle], fills: &[TimedFill]) -> (Vec<Option<f64>>, Vec<Option<f64>>, bool) {
    let n = candles.len();
    let mut cum_cvd = vec![None; n];
    let mut bar_delta = vec![None; n];
    if n == 0 {
        return (cum_cvd, bar_delta, false);
    }

    let step_ms = if n >= 2 {
        let d = candles[n - 1].t.saturating_sub(candles[n - 2].t);
        if d > 0 { d } else { 300_000 }
    } else {
        300_000
    };
    let first_t = candles[0].t;
    let last_t = candles[n - 1].t;

    let mut per_bar = vec![0.0_f64; n];
    let mut has_real = vec![false; n];
    let mut any_real = false;

    for f in fills {
        if !f.price.is_finite() || !f.size.is_finite() || f.price <= 0.0 || f.size <= 0.0 {
            continue;
        }
        if f.ts_ms < first_t || f.ts_ms > last_t.saturating_add(step_ms * 2) {
            continue;
        }
        let pos = candles.partition_point(|c| c.t <= f.ts_ms);
        let idx = pos.saturating_sub(1).min(n - 1);
        let signed_usd = if f.is_buy { f.price * f.size } else { -(f.price * f.size) };
        per_bar[idx] += signed_usd;
        has_real[idx] = true;
        any_real = true;
    }

    let mut running = 0.0;
    for i in 0..n {
        let d = if has_real[i] {
            per_bar[i]
        } else {
            // Historical candle fallback before live fill window: close location value * quote volume
            let c = &candles[i];
            let range = (c.h - c.l).max(1e-9);
            let clv = ((c.c - c.l) - (c.h - c.c)) / range;
            let qv = if c.v.is_finite() && c.v > 0.0 { c.v * c.c } else { 0.0 };
            clv * qv
        };
        running += d;
        bar_delta[i] = Some(d);
        cum_cvd[i] = Some(running);
    }

    (cum_cvd, bar_delta, any_real)
}

/// Evaluates unlimited indicators (capped at 32 for DoS safety) in a strictly causal single pass.
pub fn compute_indicator_bundle(
    candles: &[OhlcvCandle],
    fills: &[TimedFill],
    specs: &[IndicatorSpec],
) -> IndicatorBundle {
    let closes: Vec<f64> = candles
        .iter()
        .map(|c| if c.c.is_finite() { c.c } else { 0.0 })
        .collect();
    let mut overlays = Vec::new();
    let mut subpanes = Vec::new();

    for spec in specs.iter().take(32) {
        match spec {
            IndicatorSpec::Ema { id, period, color } => {
                let p = (*period).clamp(2, 500);
                overlays.push(OverlaySeries {
                    id: id.clone(),
                    label: format!("EMA({p})"),
                    kind: "ema".into(),
                    color: color.clone(),
                    values: calc_ema_vec(&closes, p),
                    upper: None,
                    lower: None,
                    upper2: None,
                    lower2: None,
                });
            }
            IndicatorSpec::Sma { id, period, color } => {
                let p = (*period).clamp(2, 500);
                overlays.push(OverlaySeries {
                    id: id.clone(),
                    label: format!("SMA({p})"),
                    kind: "sma".into(),
                    color: color.clone(),
                    values: calc_sma_vec(&closes, p),
                    upper: None,
                    lower: None,
                    upper2: None,
                    lower2: None,
                });
            }
            IndicatorSpec::Vwap { id, show_bands, color } => {
                let (values, u1, l1, u2, l2) = calc_session_vwap(candles, *show_bands);
                overlays.push(OverlaySeries {
                    id: id.clone(),
                    label: "Session VWAP".into(),
                    kind: "vwap".into(),
                    color: color.clone(),
                    values,
                    upper: u1,
                    lower: l1,
                    upper2: u2,
                    lower2: l2,
                });
            }
            IndicatorSpec::Bollinger { id, period, mult, color } => {
                let p = (*period).clamp(2, 500);
                let (mid, u, l) = calc_bollinger(&closes, p, *mult);
                overlays.push(OverlaySeries {
                    id: id.clone(),
                    label: format!("BB({p}, {mult:.1})"),
                    kind: "bollinger".into(),
                    color: color.clone(),
                    values: mid,
                    upper: Some(u),
                    lower: Some(l),
                    upper2: None,
                    lower2: None,
                });
            }
            IndicatorSpec::AtrBands { id, period, mult, color } => {
                let p = (*period).clamp(2, 500);
                let (mid, u, l) = calc_atr_bands(candles, p, *mult);
                overlays.push(OverlaySeries {
                    id: id.clone(),
                    label: format!("ATR({p}, {mult:.1})"),
                    kind: "atr_bands".into(),
                    color: color.clone(),
                    values: mid,
                    upper: Some(u),
                    lower: Some(l),
                    upper2: None,
                    lower2: None,
                });
            }
            IndicatorSpec::Rsi { id, period, color } => {
                let p = (*period).clamp(2, 200);
                let _ = color;
                subpanes.push(SubPaneSeries {
                    id: id.clone(),
                    label: format!("RSI({p})"),
                    kind: "rsi".into(),
                    is_real_fills: true,
                    primary: calc_rsi_wilder(&closes, p),
                    secondary: None,
                    histogram: None,
                });
            }
            IndicatorSpec::Macd { id, fast, slow, signal } => {
                let (m, s, h) = calc_macd(&closes, *fast, *slow, *signal);
                subpanes.push(SubPaneSeries {
                    id: id.clone(),
                    label: format!("MACD({fast},{slow},{signal})"),
                    kind: "macd".into(),
                    is_real_fills: true,
                    primary: m,
                    secondary: Some(s),
                    histogram: Some(h),
                });
            }
            IndicatorSpec::CandleCvd { id } => {
                let (cum, delta, is_real) = calc_candle_cvd(candles, fills);
                subpanes.push(SubPaneSeries {
                    id: id.clone(),
                    label: if is_real { "CVD (Phoenix Fills)".into() } else { "CVD (Session Flow)".into() },
                    kind: "cvd".into(),
                    is_real_fills: is_real,
                    primary: cum,
                    secondary: None,
                    histogram: Some(delta),
                });
            }
        }
    }

    IndicatorBundle { overlays, subpanes }
}

