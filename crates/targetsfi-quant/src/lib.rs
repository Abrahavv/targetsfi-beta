pub mod calculators;
pub mod indicators;
pub mod journal;
pub mod liquidity;
pub mod orderbook;
pub mod orderflow_chart;
pub mod sizing;
pub mod stat_arb;
pub mod targets;
pub mod types;

pub use calculators::{
    compute_cme_futures, compute_compound_interest, compute_ev_and_kelly, compute_forex_lotaje,
    compute_loss_streak_probability, compute_perp_risk, CmeFuturesResult, CompoundInterestResult,
    CompoundPeriodRow, EvKellyResult, ForexLotResult, PerpRiskResult,
};
pub use indicators::{
    compute_indicator_bundle, IndicatorBundle, IndicatorSpec, OverlaySeries, SubPaneSeries,
};
pub use journal::{compute_journal_metrics, JournalMetrics, JournalTradeInput};
pub use liquidity::{
    build_leverage_pools, compute_liq_map_bins, compute_real_orderflow_profile, savgol_1d,
    LiqMapBinResult, LiqPool, OhlcvCandle,
};
pub use orderbook::{
    compute_microstructure, walk_orderbook_vwap, DomLadderRow, HvnBin, MicrostructureSnapshot,
};
pub use orderflow_chart::{
    compute_aligned_dom_and_vp, compute_hvn_structural_profile, compute_mbo_dom_ladder,
    compute_orderflow_chart_bundle, compute_session_liquidity_walls, detect_big_trades,
    detect_candle_absorption, detect_heavy_absorption, AbsorptionMarker, AlignedDomLevel,
    BigTradeBubble, HvnWallZone, L2BookSnapshot, MboDomRow, MboOrderInput, MboQueueBlock,
    OrderflowChartBundle, SessionLiquidityWall, SessionVolumeProfile, TimedFill, VpBin,
};
pub use sizing::{
    compute_compounding_schedule, compute_option_plan, compute_synthetic_pair_plan,
    compute_target_perp_order_plan, CompoundingRow, CompoundingSchedule, OptionPlanResult,
    PairLegPlan, PairPlanResult, TargetPerpOrderPlan, TargetTpLevel,
};
pub use stat_arb::{compute_pair_analytics, PairAnalytics};
pub use targets::{
    evaluate_targets_portfolio, TargetAssetEval, TargetAssetInput, TargetsPortfolioSummary,
};
pub use types::*;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn targets_portfolio_progress_and_hit() {
        let res = evaluate_targets_portfolio(&[
            TargetAssetInput {
                id: "1".into(),
                symbol: "SOL".into(),
                current_price_usd: 150.0,
                qty: 10.0,
                target_price_usd: 120.0,
                cost_basis_usd: 1000.0,
            },
            TargetAssetInput {
                id: "2".into(),
                symbol: "BTC".into(),
                current_price_usd: 50_000.0,
                qty: 0.1,
                target_price_usd: 100_000.0,
                cost_basis_usd: 4000.0,
            },
        ]);
        assert_eq!(res.targets_hit_count, 1);
        assert!((res.total_current_usd - 6500.0).abs() < 1e-6);
        assert!((res.total_unrealized_pnl_usd - 1500.0).abs() < 1e-6);
    }

    #[test]
    fn journal_metrics_drawdown_and_pf() {
        let res = compute_journal_metrics(
            &[
                JournalTradeInput { id: "1".into(), pnl_usd: 200.0, risk_usd: 100.0, fees_usd: 0.0 },
                JournalTradeInput { id: "2".into(), pnl_usd: -100.0, risk_usd: 100.0, fees_usd: 0.0 },
                JournalTradeInput { id: "3".into(), pnl_usd: 300.0, risk_usd: 100.0, fees_usd: 0.0 },
            ],
            1000.0,
        );
        assert_eq!(res.wins, 2);
        assert_eq!(res.losses, 1);
        assert!((res.net_pnl_usd - 400.0).abs() < 1e-6);
        assert!((res.profit_factor - 5.0).abs() < 1e-6);
        assert!((res.max_drawdown_usd - 100.0).abs() < 1e-6);
    }

    #[test]
    fn liquidity_pools_and_bins_p98() {
        let candles = vec![
            OhlcvCandle { t: 1_000, o: 100.0, h: 105.0, l: 95.0, c: 102.0, v: 2_000_000.0 },
            OhlcvCandle { t: 2_000, o: 102.0, h: 104.0, l: 98.0, c: 101.0, v: 1_500_000.0 },
        ];
        let pools = build_leverage_pools(&candles, "1H");
        assert!(!pools.is_empty());
        let bins = compute_liq_map_bins(&pools, 101.0, 0.12, 50);
        assert_eq!(bins.bins_longs.len(), 50);
        assert!(bins.p98_norm >= 1.0);
    }

    #[test]
    fn calculators_perp_forex_ev_compound() {
        let perp = compute_perp_risk(1000.0, 2.0, 100.0, 95.0, 115.0, 10.0, 5.0);
        assert!(perp.valid);
        assert!((perp.risk_usd - 20.0).abs() < 1e-6);
        assert!((perp.position_size_units - 4.0).abs() < 1e-6);
        assert!((perp.rr_ratio - 3.0).abs() < 1e-6);

        let fx = compute_forex_lotaje(10_000.0, 1.0, 20.0, 10.0);
        assert!((fx.standard_lots - 0.5).abs() < 1e-6);

        let ev = compute_ev_and_kelly(60.0, 2.0, 1.0, 100);
        assert!((ev.ev_per_trade_r - 0.8).abs() < 1e-6);
        assert!((ev.kelly_pct - 40.0).abs() < 1e-6);

        let ci = compute_compound_interest(1000.0, 10.0, 2, 0.0);
        assert!((ci.final_balance - 1210.0).abs() < 1e-6);
    }

    #[test]
    fn hostile_nan_inf_and_dos_bounds_fail_closed() {
        // Unbounded n_bins clamped to <= 2000
        let bins = compute_liq_map_bins(&[], 100.0, 0.12, 1_000_000);
        assert_eq!(bins.bins_longs.len(), 2_000);

        // NaN/Inf in calculators never propagate non-finite floats
        let perp = compute_perp_risk(f64::INFINITY, 2.0, 100.0, 95.0, 115.0, 10.0, 5.0);
        assert!(!perp.valid);
        assert!(perp.risk_usd.is_finite());

        let fx = compute_forex_lotaje(f64::NAN, f64::INFINITY, 20.0, 10.0);
        assert!(fx.standard_lots.is_finite() && fx.standard_lots == 0.0);

        let cme = compute_cme_futures(f64::INFINITY, 1.0, 10.0, 12.5, 500.0);
        assert_eq!(cme.contracts, 0);

        let ev = compute_ev_and_kelly(f64::NAN, f64::INFINITY, -5.0, 100);
        assert!(ev.ev_per_trade_r.is_finite() && ev.kelly_pct.is_finite());

        let ci = compute_compound_interest(f64::INFINITY, f64::NAN, 999_999, f64::INFINITY);
        assert_eq!(ci.rows.len(), 600);
        assert!(ci.final_balance.is_finite());

        // Zero / NaN entry price in option plan fails closed cleanly
        let btc = MarketSpec {
            symbol: "BTC".into(),
            usd_tick_size: 0.1,
            base_lots_decimals: 4,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 50,
        };
        let opt = compute_option_plan(&btc, OptionDirection::Call, 100.0, 3, 0.05, 0.0, &[], &[], 45.0, 0.0);
        assert!(!opt.valid);
        assert!(opt.rr_ratio.is_finite() && opt.sl_price_usd.is_finite());

        // Poisoned journal trade does not corrupt equity/sharpe
        let jm = compute_journal_metrics(
            &[
                JournalTradeInput { id: "1".into(), pnl_usd: f64::NAN, risk_usd: 100.0, fees_usd: f64::INFINITY },
                JournalTradeInput { id: "2".into(), pnl_usd: 50.0, risk_usd: f64::NAN, fees_usd: 0.0 },
            ],
            f64::INFINITY,
        );
        assert!(jm.net_pnl_usd.is_finite() && jm.sharpe_like.is_finite());

        // Negative/NaN orderbook levels ignored safely
        let vwap = walk_orderbook_vwap(
            &[],
            &[L2Level { price: f64::NAN, qty: 10.0 }, L2Level { price: 100.0, qty: -5.0 }],
            Side::Buy,
            1.0,
        );
        assert!(vwap.vwap_px.is_finite() && vwap.coverage_pct == 0.0);
    }

    #[test]
    fn stat_arb_pair_plan_fail_closed_and_honest_pnl() {
        let sol = MarketSpec {
            symbol: "SOL".into(),
            usd_tick_size: 0.01,
            base_lots_decimals: 2,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 20,
        };
        let eth = MarketSpec {
            symbol: "ETH".into(),
            usd_tick_size: 0.1,
            base_lots_decimals: 3,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 20,
        };
        let asks_sol = vec![L2Level { price: 100.0, qty: 500.0 }];
        let bids_eth = vec![L2Level { price: 2500.0, qty: 50.0 }];

        // 1) Neutral spread (|Z| = 0.3 < 1.5) -> fails closed in default mode
        let neutral_st = PairAnalytics {
            alpha: 0.0,
            ols_beta: 1.0,
            correlation: 0.85,
            std_eps: 0.015,
            std_spread_pct: 1.5,
            live_residual_pct: -0.45,
            z_score: -0.30,
            hurst: 0.42,
            half_life_hours: 10.0,
            is_mean_reverting: true,
            regime_label: "Reversión Activa".into(),
            rel_change_pct: 0.0,
            signal_state: "WAIT_NEUTRAL".into(),
            recommended_invert: None,
            expected_reversion_bps: 0.0,
            stop_divergence_bps: 300.0,
            confidence: 0.2,
        };
        let blocked = compute_synthetic_pair_plan(
            &sol, &eth, &asks_sol, &bids_eth, 1.0, 1000.0, 3, WeightingMode::Beta,
            ExecutionStyle::Fok, Some(&neutral_st), 45.0, false,
        );
        assert!(!blocked.valid);
        assert!(!blocked.tradeable_signal);
        // Honest PnL: tiny reversion minus taker fees is negative (no artificial floor!)
        assert!(blocked.net_tp_pnl_usd < 10.0);

        // 2) Strong mean-reverting Z = -2.2σ (SOL cheap vs ETH) -> passes gate with real RR
        let active_st = PairAnalytics {
            z_score: -2.20,
            signal_state: "ACTIONABLE_LONG_A".into(),
            recommended_invert: Some(false),
            expected_reversion_bps: 292.5,
            stop_divergence_bps: 150.0,
            confidence: 0.82,
            ..neutral_st
        };
        let passed = compute_synthetic_pair_plan(
            &sol, &eth, &asks_sol, &bids_eth, 1.0, 1000.0, 3, WeightingMode::Beta,
            ExecutionStyle::Fok, Some(&active_st), 45.0, false,
        );
        assert!(passed.valid);
        assert!(passed.tradeable_signal);
        assert!(passed.net_tp_pnl_usd > 0.0);
        assert!(passed.rr_ratio > 1.0);

        // 3) $1.00 USDC micro-margin passes with >= 1 lot per leg and exact IM <= $1.00
        let micro_ok = compute_synthetic_pair_plan(
            &sol, &eth, &asks_sol, &bids_eth, 1.0, 1.0, 3, WeightingMode::Beta,
            ExecutionStyle::Fok, Some(&active_st), 45.0, false,
        );
        assert!(micro_ok.valid);
        assert!(micro_ok.leg_a.as_ref().unwrap().base_lots >= 1);
        assert!(micro_ok.leg_b.as_ref().unwrap().base_lots >= 1);

        // 4) Sub-IM allocation ($0.05 USDC) fails closed even with allow_override = true
        let micro_blocked = compute_synthetic_pair_plan(
            &sol, &eth, &asks_sol, &bids_eth, 1.0, 0.10, 3, WeightingMode::Beta,
            ExecutionStyle::Fok, Some(&active_st), 45.0, true,
        );
        assert!(!micro_blocked.valid);
        assert!(micro_blocked.error.unwrap_or_default().starts_with("Min 1-lot"));
    }

    #[test]
    fn target_perp_daily_loss_lock_and_tp_ladder_conservation() {
        let sol = MarketSpec {
            symbol: "SOL".into(),
            usd_tick_size: 0.01,
            base_lots_decimals: 2,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 20,
        };
        let bids = vec![L2Level { price: 99.95, qty: 1000.0 }];
        let asks = vec![L2Level { price: 100.0, qty: 1000.0 }];

        // 1) Daily Drawdown Lock rejects new opens when realized PnL <= -max_daily_loss
        let locked = compute_target_perp_order_plan(
            &sol, Side::Buy, &bids, &asks, ExecutionStyle::Fok,
            1000.0, 50.0, -50.0, 50.0, 25.0, 15.0, 5, [40, 40, 20], 2.0, 45.0, false, None,
        );
        assert!(!locked.valid);
        assert!(!locked.risk_gate_passed);

        // 2) Valid TP ladder conserves base_lots and places SL strictly before liquidation
        let ok = compute_target_perp_order_plan(
            &sol, Side::Buy, &bids, &asks, ExecutionStyle::Fok,
            1000.0, 100.0, 10.0, 50.0, 35.0, 15.0, 5, [40, 40, 20], 2.0, 45.0, true, None,
        );
        assert!(ok.valid);
        assert!(ok.risk_gate_passed);
        assert_eq!(ok.tp_levels.len(), 3);
        let sum_lots: u64 = ok.tp_levels.iter().map(|t| t.base_lots).sum();
        assert_eq!(sum_lots, ok.total_base_lots);
        assert!(ok.sl_px > ok.est_liq_px);

        // 3) Percentage-of-capital small-account Maker order with DOM limit_price_override
        let dom_maker = compute_target_perp_order_plan(
            &sol, Side::Buy, &bids, &asks, ExecutionStyle::Maker,
            100.0, 0.48, 0.0, 1.50, 0.48, 0.32, 5, [100, 0, 0], 2.0, 45.0, true, Some(98.50),
        );
        assert!(dom_maker.valid);
        assert!((dom_maker.entry_px - 98.50).abs() <= 0.01);
    }

    #[test]
    fn isolated_knockout_sl_before_liquidation() {
        let sol = MarketSpec {
            symbol: "SOL".into(),
            usd_tick_size: 0.01,
            base_lots_decimals: 2,
            taker_fee_bps: 3.5,
            maker_fee_bps: 0.5,
            max_leverage: 20,
        };
        let asks = vec![L2Level { price: 100.0, qty: 500.0 }];
        let plan = compute_option_plan(&sol, OptionDirection::Call, 100.0, 3, 0.12, 100.0, &[], &asks, 45.0, 15.0);
        assert!(plan.valid);
        assert!(plan.sl_price_usd > plan.est_liq_price_usd);
        assert!(plan.max_loss_usdc <= plan.collateral_usdc);
    }

    #[test]
    fn indicators_zero_lookahead_and_unlimited_stack() {
        let mut candles = Vec::new();
        for i in 0..80 {
            let base = 100.0 + (i as f64) * 0.35 + ((i % 5) as f64 - 2.0) * 0.4;
            candles.push(OhlcvCandle {
                t: 1_700_000_000_000 + (i as i64) * 300_000,
                o: base - 0.3,
                h: base + 0.8,
                l: base - 0.7,
                c: base,
                v: 1_000.0 + (i as f64) * 25.0,
            });
        }
        let specs = vec![
            IndicatorSpec::Ema { id: "ema9".into(), period: 9, color: "#38bdf8".into() },
            IndicatorSpec::Ema { id: "ema21".into(), period: 21, color: "#f59e0b".into() },
            IndicatorSpec::Ema { id: "ema50".into(), period: 50, color: "#a855f7".into() },
            IndicatorSpec::Sma { id: "sma20".into(), period: 20, color: "#e2e8f0".into() },
            IndicatorSpec::Vwap { id: "vwap".into(), show_bands: true, color: "#eab308".into() },
            IndicatorSpec::Bollinger { id: "bb".into(), period: 20, mult: 2.0, color: "#60a5fa".into() },
            IndicatorSpec::AtrBands { id: "atr".into(), period: 14, mult: 2.0, color: "#2dd4bf".into() },
            IndicatorSpec::Rsi { id: "rsi14".into(), period: 14, color: "#c084fc".into() },
            IndicatorSpec::Macd { id: "macd".into(), fast: 12, slow: 26, signal: 9 },
            IndicatorSpec::CandleCvd { id: "cvd".into() },
        ];

        let full = compute_indicator_bundle(&candles, &[], &specs);
        let trunc = compute_indicator_bundle(&candles[..55], &[], &specs);
        assert_eq!(full.overlays.len(), 7);
        assert_eq!(full.subpanes.len(), 3);

        // Strictly causal invariant: value at idx 54 is identical with or without future candles 55..80
        for ov_idx in 0..full.overlays.len() {
            let v_full = full.overlays[ov_idx].values[54].unwrap();
            let v_trunc = trunc.overlays[ov_idx].values[54].unwrap();
            assert!((v_full - v_trunc).abs() < 1e-12);
        }
        for sp_idx in 0..full.subpanes.len() {
            let v_full = full.subpanes[sp_idx].primary[54].unwrap();
            let v_trunc = trunc.subpanes[sp_idx].primary[54].unwrap();
            assert!((v_full - v_trunc).abs() < 1e-12);
        }
    }

    #[test]
    fn orderflow_big_trades_absorption_and_walls() {
        let t0 = 1_700_000_000_000_i64;
        let candles = vec![
            OhlcvCandle { t: t0, o: 100.0, h: 101.0, l: 98.0, c: 100.2, v: 500.0 },
            OhlcvCandle { t: t0 + 300_000, o: 100.2, h: 102.0, l: 99.9, c: 101.5, v: 700.0 },
            OhlcvCandle { t: t0 + 600_000, o: 101.5, h: 101.6, l: 97.2, c: 97.5, v: 900.0 },
        ];

        let mut fills = Vec::new();
        for i in 0..15 {
            fills.push(TimedFill {
                ts_ms: t0 + 10_000 + i * 1_000,
                price: 100.0,
                size: 5.0,
                is_buy: i % 2 == 0,
                sig: format!("small_{i}"),
            });
        }
        // Whale buy fill & strong sell absorption cluster on candle 0 (lower wick rejection)
        fills.push(TimedFill {
            ts_ms: t0 + 40_000,
            price: 98.2,
            size: 400.0,
            is_buy: false,
            sig: "whale_sell_absorb".into(),
        });
        fills.push(TimedFill {
            ts_ms: t0 + 350_000,
            price: 101.2,
            size: 650.0,
            is_buy: true,
            sig: "whale_buy".into(),
        });

        let bids = vec![
            L2Level { price: 98.1, qty: 2_000.0 },
            L2Level { price: 97.8, qty: 100.0 },
        ];
        let asks = vec![
            L2Level { price: 101.8, qty: 150.0 },
            L2Level { price: 102.5, qty: 1_500.0 },
        ];
        let snaps = vec![
            L2BookSnapshot { ts_ms: t0, bids: bids.clone(), asks: asks.clone() },
            L2BookSnapshot { ts_ms: t0 + 5_000, bids, asks },
        ];

        let mbo_orders = vec![
            MboOrderInput {
                price: 98.10,
                size_units: 1200.0,
                initial_units: 1500.0,
                is_bid: true,
                fifo_rank: 0,
                trader_id: 193,
                is_jit: false,
                reduce_only: false,
            },
            MboOrderInput {
                price: 98.10,
                size_units: 350.0,
                initial_units: 350.0,
                is_bid: true,
                fifo_rank: 1,
                trader_id: 88,
                is_jit: true,
                reduce_only: false,
            },
            MboOrderInput {
                price: 102.50,
                size_units: 900.0,
                initial_units: 900.0,
                is_bid: false,
                fifo_rank: 0,
                trader_id: 42,
                is_jit: false,
                reduce_only: false,
            },
        ];

        let bundle = compute_orderflow_chart_bundle(
            &candles, &fills, &snaps, &mbo_orders, 0.01, 96.0, 103.0, 10_000.0, 2,
        );
        assert!(bundle.big_trades.len() >= 2);
        assert!(bundle.absorptions.iter().any(|a| a.is_buy_absorption && a.candle_idx == 0 && a.z_score >= 1.65));
        assert!(bundle.session_walls.iter().any(|w| w.is_bid && w.t_broken_ms.is_some()));
        assert!(!bundle.volume_profile.hvn_zones.is_empty());
        assert!(bundle.volume_profile.hvn_zones[0].is_poc);
        assert_eq!(bundle.mbo_bids[0].order_count, 2);
        assert_eq!(bundle.mbo_bids[0].blocks.len(), 2);
        assert!(bundle.mbo_bids[0].absorbed_usd > 0.0);
        assert!(bundle.volume_profile.val_price <= bundle.volume_profile.poc_price);
        assert!(bundle.volume_profile.poc_price <= bundle.volume_profile.vah_price);
    }
}
