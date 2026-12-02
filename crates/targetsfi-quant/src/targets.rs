use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetAssetInput {
    pub id: String,
    pub symbol: String,
    pub current_price_usd: f64,
    pub qty: f64,
    pub target_price_usd: f64,
    pub cost_basis_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetAssetEval {
    pub id: String,
    pub symbol: String,
    pub current_value_usd: f64,
    pub target_value_usd: f64,
    pub cost_basis_usd: f64,
    pub unrealized_pnl_usd: f64,
    pub unrealized_pnl_pct: f64,
    pub distance_to_target_pct: f64,
    pub progress_pct: f64,
    pub target_hit: bool,
    pub required_move_mult: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetsPortfolioSummary {
    pub total_current_usd: f64,
    pub total_target_usd: f64,
    pub total_cost_usd: f64,
    pub total_unrealized_pnl_usd: f64,
    pub overall_progress_pct: f64,
    pub targets_hit_count: usize,
    pub assets: Vec<TargetAssetEval>,
}

pub fn evaluate_targets_portfolio(inputs: &[TargetAssetInput]) -> TargetsPortfolioSummary {
    let mut total_current = 0.0;
    let mut total_target = 0.0;
    let mut total_cost = 0.0;
    let mut hit_count = 0usize;
    let mut assets = Vec::with_capacity(inputs.len());

    for a in inputs {
        let px = if a.current_price_usd.is_finite() && a.current_price_usd > 0.0 { a.current_price_usd } else { 0.0 };
        let qty = if a.qty.is_finite() && a.qty > 0.0 { a.qty } else { 0.0 };
        let target_px = if a.target_price_usd.is_finite() && a.target_price_usd > 0.0 { a.target_price_usd } else { 0.0 };
        let cost = if a.cost_basis_usd.is_finite() && a.cost_basis_usd > 0.0 { a.cost_basis_usd } else { 0.0 };

        let cur_val = px * qty;
        let tgt_val = target_px * qty;
        let pnl = cur_val - cost;
        let pnl_pct = if cost > 0.0 { (pnl / cost) * 100.0 } else { 0.0 };
        let dist_pct = if px > 0.0 && target_px > 0.0 {
            ((target_px - px) / px) * 100.0
        } else {
            0.0
        };
        let progress = if tgt_val > 0.0 {
            ((cur_val / tgt_val) * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };
        let hit = px > 0.0 && target_px > 0.0 && px >= target_px;
        if hit {
            hit_count += 1;
        }
        let mult = if px > 0.0 && target_px > 0.0 {
            target_px / px
        } else {
            0.0
        };

        total_current += cur_val;
        total_target += tgt_val;
        total_cost += cost;

        assets.push(TargetAssetEval {
            id: a.id.clone(),
            symbol: a.symbol.clone(),
            current_value_usd: cur_val,
            target_value_usd: tgt_val,
            cost_basis_usd: cost,
            unrealized_pnl_usd: pnl,
            unrealized_pnl_pct: pnl_pct,
            distance_to_target_pct: dist_pct,
            progress_pct: progress,
            target_hit: hit,
            required_move_mult: mult,
        });
    }

    let overall_progress = if total_target > 0.0 {
        ((total_current / total_target) * 100.0).clamp(0.0, 100.0)
    } else {
        0.0
    };

    TargetsPortfolioSummary {
        total_current_usd: total_current,
        total_target_usd: total_target,
        total_cost_usd: total_cost,
        total_unrealized_pnl_usd: total_current - total_cost,
        overall_progress_pct: overall_progress,
        targets_hit_count: hit_count,
        assets,
    }
}
