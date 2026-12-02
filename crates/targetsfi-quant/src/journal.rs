use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalTradeInput {
    pub id: String,
    pub pnl_usd: f64,
    pub risk_usd: f64,
    pub fees_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalMetrics {
    pub total_trades: usize,
    pub wins: usize,
    pub losses: usize,
    pub breakevens: usize,
    pub win_rate_pct: f64,
    pub net_pnl_usd: f64,
    pub gross_profit_usd: f64,
    pub gross_loss_usd: f64,
    pub profit_factor: f64,
    pub expectancy_usd: f64,
    pub avg_win_usd: f64,
    pub avg_loss_usd: f64,
    pub avg_r_multiple: f64,
    pub max_drawdown_usd: f64,
    pub max_drawdown_pct: f64,
    pub sharpe_like: f64,
    pub current_win_streak: u32,
    pub current_loss_streak: u32,
    pub max_win_streak: u32,
    pub max_loss_streak: u32,
    pub equity_curve: Vec<f64>,
}

pub fn compute_journal_metrics(
    trades: &[JournalTradeInput],
    initial_equity_usd: f64,
) -> JournalMetrics {
    let start_eq = if initial_equity_usd.is_finite() && initial_equity_usd > 0.0 {
        initial_equity_usd
    } else {
        0.0
    };
    let mut equity = start_eq;
    let mut peak = start_eq;
    let mut max_dd_usd = 0.0;
    let mut max_dd_pct = 0.0;

    let mut wins = 0usize;
    let mut losses = 0usize;
    let mut breakevens = 0usize;
    let mut gross_profit = 0.0;
    let mut gross_loss = 0.0;
    let mut total_net = 0.0;
    let mut r_sum = 0.0;
    let mut r_count = 0usize;

    let mut cur_w = 0u32;
    let mut cur_l = 0u32;
    let mut max_w = 0u32;
    let mut max_l = 0u32;

    let mut net_series = Vec::with_capacity(trades.len());
    let mut equity_curve = Vec::with_capacity(trades.len() + 1);
    equity_curve.push(start_eq);

    for t in trades {
        let pnl = if t.pnl_usd.is_finite() { t.pnl_usd } else { 0.0 };
        let fees = if t.fees_usd.is_finite() { t.fees_usd.abs() } else { 0.0 };
        let net = pnl - fees;
        total_net += net;
        net_series.push(net);
        equity += net;
        equity_curve.push(equity);

        if equity > peak {
            peak = equity;
        }
        let dd = (peak - equity).max(0.0);
        if dd > max_dd_usd {
            max_dd_usd = dd;
        }
        if peak > 0.0 {
            let dd_pct = (dd / peak) * 100.0;
            if dd_pct > max_dd_pct {
                max_dd_pct = dd_pct;
            }
        }

        if net > 0.0 {
            wins += 1;
            gross_profit += net;
            cur_w += 1;
            cur_l = 0;
            if cur_w > max_w {
                max_w = cur_w;
            }
        } else if net < 0.0 {
            losses += 1;
            gross_loss += net.abs();
            cur_l += 1;
            cur_w = 0;
            if cur_l > max_l {
                max_l = cur_l;
            }
        } else {
            breakevens += 1;
        }

        if t.risk_usd.is_finite() && t.risk_usd > 0.0 {
            r_sum += net / t.risk_usd;
            r_count += 1;
        }
    }

    let n = trades.len();
    let decided = wins + losses;
    let win_rate_pct = if decided > 0 {
        (wins as f64 / decided as f64) * 100.0
    } else {
        0.0
    };
    let profit_factor = if gross_loss > 0.0 {
        gross_profit / gross_loss
    } else if gross_profit > 0.0 {
        99.99
    } else {
        0.0
    };
    let expectancy_usd = if n > 0 { total_net / n as f64 } else { 0.0 };
    let avg_win_usd = if wins > 0 {
        gross_profit / wins as f64
    } else {
        0.0
    };
    let avg_loss_usd = if losses > 0 {
        gross_loss / losses as f64
    } else {
        0.0
    };
    let avg_r_multiple = if r_count > 0 {
        r_sum / r_count as f64
    } else {
        0.0
    };

    let sharpe_like = if net_series.len() >= 2 {
        let mean = total_net / net_series.len() as f64;
        let var = net_series
            .iter()
            .map(|x| (x - mean).powi(2))
            .sum::<f64>()
            / (net_series.len() - 1) as f64;
        let std = var.sqrt();
        if std > 1e-9 {
            (mean / std) * (net_series.len() as f64).sqrt()
        } else {
            0.0
        }
    } else {
        0.0
    };

    JournalMetrics {
        total_trades: n,
        wins,
        losses,
        breakevens,
        win_rate_pct,
        net_pnl_usd: total_net,
        gross_profit_usd: gross_profit,
        gross_loss_usd: gross_loss,
        profit_factor,
        expectancy_usd,
        avg_win_usd,
        avg_loss_usd,
        avg_r_multiple,
        max_drawdown_usd: max_dd_usd,
        max_drawdown_pct: max_dd_pct,
        sharpe_like,
        current_win_streak: cur_w,
        current_loss_streak: cur_l,
        max_win_streak: max_w,
        max_loss_streak: max_l,
        equity_curve,
    }
}
