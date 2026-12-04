/* tslint:disable */
/* eslint-disable */

export function wasm_build_leverage_pools(candles_js: any, tf_key: string): any;

export function wasm_compute_cme_futures(account_usd: number, risk_pct: number, stop_ticks: number, tick_value_usd: number, margin_per_contract_usd: number): any;

export function wasm_compute_compound_interest(principal: number, rate_pct_per_period: number, periods: number, contribution_per_period: number): any;

export function wasm_compute_compounding_schedule(initial_capital_usd: number, monthly_goal_pct: number, sessions: number): any;

export function wasm_compute_ev_and_kelly(win_rate_pct: number, avg_win_r: number, avg_loss_r: number, trades_count: number): any;

export function wasm_compute_forex_lotaje(account_usd: number, risk_pct: number, stop_pips: number, pip_value_per_std_lot: number): any;

export function wasm_compute_indicator_bundle(candles_js: any, fills_js: any, specs_js: any): any;

export function wasm_compute_journal_metrics(trades_js: any, initial_equity_usd: number): any;

export function wasm_compute_liq_map_bins(pools_js: any, cur_price: number, range_pct: number, n_bins: number): any;

export function wasm_compute_loss_streak_probability(win_rate_pct: number, sample_trades: number, streak_len: number): number;

export function wasm_compute_microstructure(bids_js: any, asks_js: any, fills_js: any): any;

export function wasm_compute_option_plan(market_js: any, direction_js: any, collateral_usdc: number, leverage: number, tp_pct: number, entry_price_usd: number, bids_js: any, asks_js: any, max_vwap_impact_bps: number, funding_apr_pct?: number | null): any;

export function wasm_compute_orderflow_chart(candles_js: any, fills_js: any, snapshots_js: any, mbo_orders_js: any, usd_tick_size: number, min_px: number, max_px: number, min_whale_usd: number, min_wall_persistence: number): any;

export function wasm_compute_pair_analytics(candles_a_js: any, candles_b_js: any, live_px_a?: number | null, live_px_b?: number | null): any;

export function wasm_compute_perp_risk(account_usd: number, risk_pct: number, entry_px: number, stop_px: number, take_profit_px: number, leverage: number, fee_bps: number): any;

export function wasm_compute_real_orderflow_profile(bids_js: any, asks_js: any, fills_js: any, cur_price: number, range_pct: number, n_bins: number): any;

export function wasm_compute_synthetic_pair_plan(market_a_js: any, market_b_js: any, asks_a_js: any, bids_b_js: any, ols_beta: number, margin_usd: number, leverage: number, weighting_js: any, style_js: any, analytics_js: any, max_impact_bps: number, allow_override: boolean): any;

export function wasm_compute_target_perp_order_plan(market_js: any, side_js: any, bids_js: any, asks_js: any, style_js: any, account_equity_usd: number, daily_target_usd: number, daily_realized_pnl_usd: number, max_daily_loss_usd: number, trade_target_usd: number, trade_risk_usd: number, leverage_cap: number, tp_weights_js: any, flight_fee_bps: number, max_impact_bps: number, lock_on_daily_goal: boolean, limit_price_override?: number | null): any;

export function wasm_evaluate_targets_portfolio(assets_js: any): any;

export function wasm_savgol_1d(src: Float64Array | number[]): Float64Array;

export function wasm_walk_orderbook_vwap(bids_js: any, asks_js: any, side_js: any, target_units: number): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly wasm_build_leverage_pools: (a: any, b: number, c: number) => [number, number, number];
    readonly wasm_compute_cme_futures: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly wasm_compute_compound_interest: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasm_compute_compounding_schedule: (a: number, b: number, c: number) => [number, number, number];
    readonly wasm_compute_ev_and_kelly: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasm_compute_forex_lotaje: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasm_compute_indicator_bundle: (a: any, b: any, c: any) => [number, number, number];
    readonly wasm_compute_journal_metrics: (a: any, b: number) => [number, number, number];
    readonly wasm_compute_liq_map_bins: (a: any, b: number, c: number, d: number) => [number, number, number];
    readonly wasm_compute_loss_streak_probability: (a: number, b: number, c: number) => number;
    readonly wasm_compute_microstructure: (a: any, b: any, c: any) => [number, number, number];
    readonly wasm_compute_option_plan: (a: any, b: any, c: number, d: number, e: number, f: number, g: any, h: any, i: number, j: number, k: number) => [number, number, number];
    readonly wasm_compute_orderflow_chart: (a: any, b: any, c: any, d: any, e: number, f: number, g: number, h: number, i: number) => [number, number, number];
    readonly wasm_compute_pair_analytics: (a: any, b: any, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly wasm_compute_perp_risk: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly wasm_compute_real_orderflow_profile: (a: any, b: any, c: any, d: number, e: number, f: number) => [number, number, number];
    readonly wasm_compute_synthetic_pair_plan: (a: any, b: any, c: any, d: any, e: number, f: number, g: number, h: any, i: any, j: any, k: number, l: number) => [number, number, number];
    readonly wasm_compute_target_perp_order_plan: (a: any, b: any, c: any, d: any, e: any, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: any, n: number, o: number, p: number, q: number, r: number) => [number, number, number];
    readonly wasm_evaluate_targets_portfolio: (a: any) => [number, number, number];
    readonly wasm_savgol_1d: (a: number, b: number) => [number, number];
    readonly wasm_walk_orderbook_vwap: (a: any, b: any, c: any, d: number) => [number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
