#![no_std]

pub const BPS_SCALE: u128 = 10_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProtocolError {
    InvalidRateBps,
    ArithmeticOverflow,
    ForbiddenInstruction,
    SessionRevoked,
    SessionExpired,
    SpendLimitExceeded,
    CircuitBreakerTriggered,
    PoolLiquidityExhausted,
    NegativeNetCarry,
}

pub mod blackbox {
    use super::{ProtocolError, BPS_SCALE};

    /// Deterministic burn rate from finalized SlotHashes byte (`slot_hash_byte % 3`).
    pub const fn entropy_rate_bps_from_slot_hash(slot_hash_byte: u8) -> u16 {
        match slot_hash_byte % 3 {
            0 => 300, // 3% Target Money
            1 => 600, // 6% Target Compute
            _ => 900, // 9% Target Energy
        }
    }

    /// Asymptotic burn equation: S_t = (S_{t-1} + T_t) * (1 - r).
    /// Returns `(burn_amount, remaining_balance)` in exact integer base units.
    pub fn compute_asymptotic_burn(
        vault_balance: u64,
        tribute: u64,
        rate_bps: u16,
    ) -> Result<(u64, u64), ProtocolError> {
        if rate_bps != 300 && rate_bps != 600 && rate_bps != 900 {
            return Err(ProtocolError::InvalidRateBps);
        }

        let total_pool = (vault_balance as u128)
            .checked_add(tribute as u128)
            .ok_or(ProtocolError::ArithmeticOverflow)?;

        let burn_u128 = total_pool
            .checked_mul(rate_bps as u128)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / BPS_SCALE;

        let remaining_u128 = total_pool
            .checked_sub(burn_u128)
            .ok_or(ProtocolError::ArithmeticOverflow)?;

        let burn_amount = u64::try_from(burn_u128).map_err(|_| ProtocolError::ArithmeticOverflow)?;
        let remaining_balance =
            u64::try_from(remaining_u128).map_err(|_| ProtocolError::ArithmeticOverflow)?;

        Ok((burn_amount, remaining_balance))
    }

    /// Strictly linear 5-year developer timelock (20% per completed year, capped at 100%).
    pub fn dev_timelock_unlocked(total_alloc: u64, elapsed_years: u8) -> u64 {
        let clamped_years = if elapsed_years > 5 { 5 } else { elapsed_years };
        let pct_bps = (clamped_years as u128) * 2_000;
        let unlocked = (total_alloc as u128 * pct_bps) / BPS_SCALE;
        unlocked as u64
    }
}

pub mod session_dca {
    use super::ProtocolError;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum InstructionKind {
        Swap,
        PlaceOrder,
        Transfer,
        Withdraw,
        SetAuthority,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct SessionKeyPolicy {
        pub max_spend_per_interval: u64,
        pub interval_secs: u64,
        pub expires_at_ts: i64,
        pub revoked: bool,
    }

    /// Fail-closed gate: strictly permits Swap/PlaceOrder within limits; forbids Transfer/Withdraw/SetAuthority.
    pub fn validate_session_execution(
        policy: &SessionKeyPolicy,
        ix_kind: InstructionKind,
        amount: u64,
        now_ts: i64,
    ) -> Result<(), ProtocolError> {
        match ix_kind {
            InstructionKind::Swap | InstructionKind::PlaceOrder => {}
            InstructionKind::Transfer | InstructionKind::Withdraw | InstructionKind::SetAuthority => {
                return Err(ProtocolError::ForbiddenInstruction);
            }
        }

        if policy.revoked {
            return Err(ProtocolError::SessionRevoked);
        }
        if now_ts >= policy.expires_at_ts {
            return Err(ProtocolError::SessionExpired);
        }
        if amount == 0 || amount > policy.max_spend_per_interval {
            return Err(ProtocolError::SpendLimitExceeded);
        }

        Ok(())
    }
}

pub mod agent_vault {
    use super::BPS_SCALE;

    /// Returns true if observed drawdown exceeds `max_dd_bps` (freezes trading, keeps Withdraw open).
    pub fn check_circuit_breaker(peak_nav: u64, current_nav: u64, max_dd_bps: u16) -> bool {
        if peak_nav == 0 || current_nav >= peak_nav {
            return false;
        }
        let loss = (peak_nav - current_nav) as u128;
        let dd_bps = (loss * BPS_SCALE) / (peak_nav as u128);
        dd_bps > (max_dd_bps as u128)
    }

    /// Unified 50 / 35 / 15 protocol revenue split with zero rounding loss (`burn + sov + ops == net_fee`).
    pub fn split_protocol_revenue(net_fee: u64) -> (u64, u64, u64) {
        let total = net_fee as u128;
        let burn_50 = ((total * 5_000) / BPS_SCALE) as u64;
        let sov_reserve_35 = ((total * 3_500) / BPS_SCALE) as u64;
        let ops_15 = net_fee.saturating_sub(burn_50).saturating_sub(sov_reserve_35);
        (burn_50, sov_reserve_35, ops_15)
    }

    /// Zero-Lock fee tier: 5 bps (0.05%) for >= 10,000 $TFX holders, else 15 bps (0.15%).
    pub const fn resolve_flow_fee_bps(tfx_balance_units: u64) -> u16 {
        if tfx_balance_units >= 10_000 {
            5
        } else {
            15
        }
    }
}

pub mod sov_basket {
    use super::{ProtocolError, BPS_SCALE};

    /// Ray Dalio All-Weather 7-asset weights (bps) summing to exact 10,000.
    /// Order: [GOLD, SP500, BTC, SOL, NVIDIA, GOOGLE, SPACEX]
    /// Fail-closed: if `spacex_gate_open` is false, SPACEX (600 bps) splits +300 to GOLD and +300 to SP500.
    pub const fn resolve_itfx_weights(spacex_gate_open: bool) -> [u16; 7] {
        if spacex_gate_open {
            [2_500, 2_200, 1_600, 1_300, 900, 900, 600]
        } else {
            [2_800, 2_500, 1_600, 1_300, 900, 900, 0]
        }
    }

    /// Liquid 4-asset SOV Money weights (bps) summing to exact 10,000: [GOLD, SP500, BTC, SOL].
    pub const SOV_4_WEIGHTS_BPS: [u16; 4] = [3_500, 3_000, 2_000, 1_500];
    /// 0.25% (25 bps) protocol routing fee routed to $TFX Stonk.fun Flywheel.
    pub const SOV_ROUTING_FEE_BPS: u128 = 25;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct Sov4Allocation {
        pub gross_micro_usdc: u128,
        pub fee_micro_usdc: u128,
        pub net_invested_micro_usdc: u128,
        pub gold_micro_usdc: u128,
        pub sp500_micro_usdc: u128,
        pub btc_micro_usdc: u128,
        pub sol_micro_usdc: u128,
    }

    /// Allocates USDC across GOLD/SP500/BTC/SOL with 0.25% routing fee & exact conservation.
    pub fn allocate_sov_4(gross_micro_usdc: u128) -> Result<Sov4Allocation, ProtocolError> {
        if gross_micro_usdc == 0 {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        let fee = (gross_micro_usdc
            .checked_mul(SOV_ROUTING_FEE_BPS)
            .ok_or(ProtocolError::ArithmeticOverflow)?)
            / BPS_SCALE;
        let net = gross_micro_usdc - fee;

        let gold = (net * (SOV_4_WEIGHTS_BPS[0] as u128)) / BPS_SCALE;
        let sp500 = (net * (SOV_4_WEIGHTS_BPS[1] as u128)) / BPS_SCALE;
        let btc = (net * (SOV_4_WEIGHTS_BPS[2] as u128)) / BPS_SCALE;
        let sol = net - gold - sp500 - btc;

        Ok(Sov4Allocation {
            gross_micro_usdc,
            fee_micro_usdc: fee,
            net_invested_micro_usdc: net,
            gold_micro_usdc: gold,
            sp500_micro_usdc: sp500,
            btc_micro_usdc: btc,
            sol_micro_usdc: sol,
        })
    }

    /// Internal Netting: offsets inflows vs outflows before external DEX routing.
    pub fn internal_netting(inflows: u64, outflows: u64) -> (u64, i128) {
        let netted = if inflows < outflows { inflows } else { outflows };
        let signed_delta = (inflows as i128) - (outflows as i128);
        (netted, signed_delta)
    }
}

pub mod target_box {
    use crate::BPS_SCALE;

    /// $1.00 USDC in 6-decimal micro-USDC.
    pub const TICKET_MICRO_USDC: u128 = 1_000_000;
    /// Deterministic global capacity: 300B attempts = $300,000,000,000.00 USDC.
    pub const MAX_SCALE_ATTEMPTS: u128 = 300_000_000_000;

    /// ORE-style high-retention split: 85% instant player RTP | 15% protocol rake.
    pub const PLAYER_RTP_BPS: u128 = 8_500;
    pub const PROTOCOL_RAKE_BPS: u128 = 1_500;

    /// Exact allocation of the 15% protocol rake (10,000 bps = 100% of rake):
    /// 30% LP | 30% Burn | 20% Motherlode/Rewards | 10% Dev | 10% SOV
    pub const LP_BPS: u128 = 3_000;
    pub const BURN_BPS: u128 = 3_000;
    pub const REWARDS_BPS: u128 = 2_000;
    pub const DEV_BPS: u128 = 1_000;
    pub const SOV_BPS: u128 = 1_000;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct TicketFlowSplit {
        pub total_micro_usdc: u128,
        pub player_rtp_micro_usdc: u128,
        pub rake_micro_usdc: u128,
        pub lp_micro_usdc: u128,
        pub burn_micro_usdc: u128,
        pub rewards_micro_usdc: u128,
        pub dev_micro_usdc: u128,
        pub sov_micro_usdc: u128,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum BoxTier {
        Miss,  // 29% -> $0.00
        Gray,  // 55% -> $0.80
        Green, // 15% -> $1.60
        Gold,  //  1% -> $15.00 base (+ Motherlode)
    }

    /// Exact micro-USDC flow split for N attempts of $1.00 USDC (85% RTP + 15% rake split 30/30/20/10/10).
    pub fn split_ticket_flow(attempts: u128) -> Option<TicketFlowSplit> {
        let total = attempts.checked_mul(TICKET_MICRO_USDC)?;
        let scale = BPS_SCALE as u128;
        let player_rtp = (total * PLAYER_RTP_BPS) / scale;
        let rake = total - player_rtp;
        let lp = (rake * LP_BPS) / scale;
        let burn = (rake * BURN_BPS) / scale;
        let rewards = (rake * REWARDS_BPS) / scale;
        let dev = (rake * DEV_BPS) / scale;
        let sov = rake - lp - burn - rewards - dev;
        Some(TicketFlowSplit {
            total_micro_usdc: total,
            player_rtp_micro_usdc: player_rtp,
            rake_micro_usdc: rake,
            lp_micro_usdc: lp,
            burn_micro_usdc: burn,
            rewards_micro_usdc: rewards,
            dev_micro_usdc: dev,
            sov_micro_usdc: sov,
        })
    }

    /// Resolves roll_bps in [0, 9999] into tier + base micro-USDC payout.
    /// 71% Win/Push rate: 55% Gray ($0.80) + 15% Green ($1.60) + 1% Gold ($15.00).
    /// Expected value = $0.8300 <= $0.8500 RTP budget (residual $0.0200 + $0.0300 rake = $0.0500/attempt to Motherlode).
    pub const fn resolve_tier(roll_bps: u16) -> (BoxTier, u64) {
        if roll_bps < 2_900 {
            (BoxTier::Miss, 0)
        } else if roll_bps < 8_400 {
            (BoxTier::Gray, 800_000)
        } else if roll_bps < 9_900 {
            (BoxTier::Green, 1_600_000)
        } else {
            (BoxTier::Gold, 15_000_000)
        }
    }
}

pub mod tshot {
    use crate::{ProtocolError, BPS_SCALE};

    /// Retail Taker fee: 4% (400 bps) | Agent Market-Maker fee: 1% (100 bps) | Spectators: 4% (400 bps).
    pub const TAKER_FEE_BPS: u128 = 400;
    pub const MAKER_FEE_BPS: u128 = 100;
    pub const SPEC_POOL_FEE_BPS: u128 = 400;
    /// Anti-match-fixing invariant: MaxSpecPool <= 80% of (StakeA + StakeB).
    pub const MAX_SPEC_RATIO_BPS: u128 = 8_000;

    /// Unified $TFX rake split (10,000 bps = 100% of net protocol rake):
    /// 30% LP/TLP | 30% Burn $TFX | 20% Motherlode 5/5 | 10% Dev | 10% SOV
    pub const LP_BPS: u128 = 3_000;
    pub const BURN_BPS: u128 = 3_000;
    pub const MOTHERLODE_BPS: u128 = 2_000;
    pub const DEV_BPS: u128 = 1_000;
    pub const SOV_BPS: u128 = 1_000;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct TShotSettlement {
        pub duel_pot_micro_usdc: u128,
        pub winner_payout_micro_usdc: u128,
        pub spec_payout_pool_micro_usdc: u128,
        pub total_rake_micro_usdc: u128,
        pub lp_micro_usdc: u128,
        pub burn_micro_usdc: u128,
        pub motherlode_micro_usdc: u128,
        pub dev_micro_usdc: u128,
        pub sov_micro_usdc: u128,
        pub triggers_motherlode: bool,
    }

    /// Fail-closed anti-throw invariant: spectator pool cannot exceed 80% of combined duel stakes.
    pub fn validate_spectator_pool(
        stake_a: u128,
        stake_b: u128,
        spec_pool: u128,
    ) -> Result<(), ProtocolError> {
        let pot = stake_a
            .checked_add(stake_b)
            .ok_or(ProtocolError::ArithmeticOverflow)?;
        let max_spec = (pot.checked_mul(MAX_SPEC_RATIO_BPS).ok_or(ProtocolError::ArithmeticOverflow)?)
            / (BPS_SCALE as u128);
        if spec_pool > max_spec {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        Ok(())
    }

    /// Atomic T-Shot settlement with differentiated Maker (1%) / Taker (4%) fees and unified $TFX split.
    pub fn settle_duel(
        stake_a: u128,
        stake_b: u128,
        a_is_maker: bool,
        b_is_maker: bool,
        spec_pool: u128,
        perfect_5_of_5: bool,
    ) -> Result<TShotSettlement, ProtocolError> {
        validate_spectator_pool(stake_a, stake_b, spec_pool)?;
        let scale = BPS_SCALE as u128;
        let pot = stake_a.checked_add(stake_b).ok_or(ProtocolError::ArithmeticOverflow)?;

        let fee_a_bps = if a_is_maker { MAKER_FEE_BPS } else { TAKER_FEE_BPS };
        let fee_b_bps = if b_is_maker { MAKER_FEE_BPS } else { TAKER_FEE_BPS };

        let rake_a = (stake_a.checked_mul(fee_a_bps).ok_or(ProtocolError::ArithmeticOverflow)?) / scale;
        let rake_b = (stake_b.checked_mul(fee_b_bps).ok_or(ProtocolError::ArithmeticOverflow)?) / scale;
        let duel_rake = rake_a + rake_b;
        let winner_payout = pot - duel_rake;

        let spec_rake = (spec_pool.checked_mul(SPEC_POOL_FEE_BPS).ok_or(ProtocolError::ArithmeticOverflow)?) / scale;
        let spec_payout = spec_pool - spec_rake;

        let total_rake = duel_rake + spec_rake;
        let lp = (total_rake * LP_BPS) / scale;
        let burn = (total_rake * BURN_BPS) / scale;
        let motherlode = (total_rake * MOTHERLODE_BPS) / scale;
        let dev = (total_rake * DEV_BPS) / scale;
        let sov = total_rake - lp - burn - motherlode - dev;

        Ok(TShotSettlement {
            duel_pot_micro_usdc: pot,
            winner_payout_micro_usdc: winner_payout,
            spec_payout_pool_micro_usdc: spec_payout,
            total_rake_micro_usdc: total_rake,
            lp_micro_usdc: lp,
            burn_micro_usdc: burn,
            motherlode_micro_usdc: motherlode,
            dev_micro_usdc: dev,
            sov_micro_usdc: sov,
            triggers_motherlode: perfect_5_of_5,
        })
    }
}

pub mod tshot_p2p {
    use crate::{ProtocolError, BPS_SCALE};

    /// 1v1 P2P Random Diana fee: 5% (500 bps) over combined pot, 0% house risk.
    pub const P2P_FEE_BPS: u128 = 500;
    pub const DORADA_THRESHOLD_BPS: u16 = 9_900;

    /// Unified $TFX rake split (30/30/20/10/10 bps = 10,000 bps):
    pub const LP_BPS: u128 = 3_000;
    pub const BURN_BPS: u128 = 3_000;
    pub const MOTHERLODE_BPS: u128 = 2_000;
    pub const DEV_BPS: u128 = 1_000;
    pub const SOV_BPS: u128 = 1_000;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct P2PSettlement {
        pub pot_lamports: u128,
        pub winner_side: u8,
        pub winner_payout_lamports: u128,
        pub fee_lamports: u128,
        pub lp_lamports: u128,
        pub burn_lamports: u128,
        pub motherlode_lamports: u128,
        pub dev_lamports: u128,
        pub sov_lamports: u128,
        pub unlocks_motherlode: bool,
    }

    /// Settles 1v1 P2P duel strictly from combined stakes; exact tie refunds 100% with 0 fee.
    pub fn settle_p2p_duel(
        stake_lamports: u128,
        roll_a: u16,
        roll_b: u16,
    ) -> Result<P2PSettlement, ProtocolError> {
        let pot = stake_lamports
            .checked_mul(2)
            .ok_or(ProtocolError::ArithmeticOverflow)?;
        if roll_a == roll_b {
            return Ok(P2PSettlement {
                pot_lamports: pot,
                winner_side: 0,
                winner_payout_lamports: 0,
                fee_lamports: 0,
                lp_lamports: 0,
                burn_lamports: 0,
                motherlode_lamports: 0,
                dev_lamports: 0,
                sov_lamports: 0,
                unlocks_motherlode: false,
            });
        }

        let winner_side = if roll_a > roll_b { 1 } else { 2 };
        let winning_roll = if roll_a > roll_b { roll_a } else { roll_b };
        let fee = (pot.checked_mul(P2P_FEE_BPS).ok_or(ProtocolError::ArithmeticOverflow)?) / BPS_SCALE;
        let winner_payout = pot - fee;

        let lp = (fee * LP_BPS) / BPS_SCALE;
        let burn = (fee * BURN_BPS) / BPS_SCALE;
        let motherlode = (fee * MOTHERLODE_BPS) / BPS_SCALE;
        let dev = (fee * DEV_BPS) / BPS_SCALE;
        let sov = fee - lp - burn - motherlode - dev;

        Ok(P2PSettlement {
            pot_lamports: pot,
            winner_side,
            winner_payout_lamports: winner_payout,
            fee_lamports: fee,
            lp_lamports: lp,
            burn_lamports: burn,
            motherlode_lamports: motherlode,
            dev_lamports: dev,
            sov_lamports: sov,
            unlocks_motherlode: winning_roll >= DORADA_THRESHOLD_BPS,
        })
    }
}

pub mod a2a_desk {
    use crate::session_dca::{validate_session_execution, InstructionKind, SessionKeyPolicy};
    use crate::{ProtocolError, BPS_SCALE};

    /// A2A x402 clearing fee: 1% (100 bps) -> 30/30/20/10/10 $TFX split.
    pub const CLEARING_FEE_BPS: u128 = 100;
    pub const LP_BPS: u128 = 3_000;
    pub const BURN_BPS: u128 = 3_000;
    pub const REWARDS_BPS: u128 = 2_000;
    pub const DEV_BPS: u128 = 1_000;
    pub const SOV_BPS: u128 = 1_000;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct A2ASettlement {
        pub total_lamports: u64,
        pub provider_payout_lamports: u64,
        pub clearing_fee_lamports: u64,
        pub lp_lamports: u64,
        pub burn_lamports: u64,
        pub rewards_lamports: u64,
        pub dev_lamports: u64,
        pub sov_lamports: u64,
    }

    /// Fail-closed A2A invoice settlement guarded by bounded SessionKeyPolicy.
    pub fn settle_a2a_invoice(
        policy: &SessionKeyPolicy,
        amount_lamports: u64,
        now_ts: i64,
    ) -> Result<A2ASettlement, ProtocolError> {
        validate_session_execution(policy, InstructionKind::PlaceOrder, amount_lamports, now_ts)?;

        let amount_u128 = amount_lamports as u128;
        let fee_u128 = (amount_u128 * CLEARING_FEE_BPS) / BPS_SCALE;
        let clearing_fee = fee_u128 as u64;
        let provider_payout = amount_lamports - clearing_fee;

        let lp = ((fee_u128 * LP_BPS) / BPS_SCALE) as u64;
        let burn = ((fee_u128 * BURN_BPS) / BPS_SCALE) as u64;
        let rewards = ((fee_u128 * REWARDS_BPS) / BPS_SCALE) as u64;
        let dev = ((fee_u128 * DEV_BPS) / BPS_SCALE) as u64;
        let sov = clearing_fee - lp - burn - rewards - dev;

        Ok(A2ASettlement {
            total_lamports: amount_lamports,
            provider_payout_lamports: provider_payout,
            clearing_fee_lamports: clearing_fee,
            lp_lamports: lp,
            burn_lamports: burn,
            rewards_lamports: rewards,
            dev_lamports: dev,
            sov_lamports: sov,
        })
    }
}

pub mod tfx_flywheel {
    use crate::{ProtocolError, BPS_SCALE};

    /// 5.0% P2P pot fee from T-Shot Solana PDA (0% house risk).
    pub const P2P_FEE_BPS: u128 = 500;
    /// 3.0% native Stonk.fun Token-2022 transfer fee -> automatic USDC holder rewards.
    pub const STONK_REWARD_TAX_BPS: u128 = 300;

    /// Exact P2P fee allocation (10,000 bps = 100% of fee):
    /// 30% LP | 30% Buy & Burn $TFX on Stonk.fun | 20% Motherlode | 10% Dev | 10% SOV.
    pub const LP_BPS: u128 = 3_000;
    pub const BUY_BURN_BPS: u128 = 3_000;
    pub const MOTHERLODE_BPS: u128 = 2_000;
    pub const DEV_BPS: u128 = 1_000;
    pub const SOV_BPS: u128 = 1_000;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct FlywheelCycle {
        pub p2p_fee_usdc: u128,
        pub lp_usdc: u128,
        pub buy_burn_usdc: u128,
        pub motherlode_usdc: u128,
        pub dev_usdc: u128,
        pub sov_usdc: u128,
        pub total_stonk_volume_usdc: u128,
        pub auto_usdc_rewards_pool: u128,
    }

    /// Computes one deterministic flywheel cycle linking T-Shot P2P fees to Stonk.fun 3% auto USDC rewards.
    pub fn compute_flywheel_cycle(
        p2p_volume_usdc: u128,
        organic_stonk_volume_usdc: u128,
    ) -> Result<FlywheelCycle, ProtocolError> {
        let p2p_fee = (p2p_volume_usdc
            .checked_mul(P2P_FEE_BPS)
            .ok_or(ProtocolError::ArithmeticOverflow)?)
            / BPS_SCALE;

        let lp = (p2p_fee * LP_BPS) / BPS_SCALE;
        let buy_burn = (p2p_fee * BUY_BURN_BPS) / BPS_SCALE;
        let motherlode = (p2p_fee * MOTHERLODE_BPS) / BPS_SCALE;
        let dev = (p2p_fee * DEV_BPS) / BPS_SCALE;
        let sov = p2p_fee - lp - buy_burn - motherlode - dev;

        let total_stonk_volume = organic_stonk_volume_usdc
            .checked_add(buy_burn)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            .checked_add(lp)
            .ok_or(ProtocolError::ArithmeticOverflow)?;
        let auto_usdc_rewards_pool = (total_stonk_volume
            .checked_mul(STONK_REWARD_TAX_BPS)
            .ok_or(ProtocolError::ArithmeticOverflow)?)
            / BPS_SCALE;

        Ok(FlywheelCycle {
            p2p_fee_usdc: p2p_fee,
            lp_usdc: lp,
            buy_burn_usdc: buy_burn,
            motherlode_usdc: motherlode,
            dev_usdc: dev,
            sov_usdc: sov,
            total_stonk_volume_usdc: total_stonk_volume,
            auto_usdc_rewards_pool,
        })
    }

    /// Computes exact proportional USDC share distributed to a $TFX holder.
    pub fn holder_usdc_share(
        auto_usdc_rewards_pool: u128,
        holder_tfx: u128,
        circulating_tfx: u128,
    ) -> u128 {
        if circulating_tfx == 0 {
            return 0;
        }
        auto_usdc_rewards_pool.saturating_mul(holder_tfx) / circulating_tfx
    }
}

pub mod pm_amm_basis {
    use crate::{ProtocolError, BPS_SCALE};

    /// 9-decimal fixed-point scale (1.000_000_000 = 10^9).
    pub const FP_SCALE: i128 = 1_000_000_000;
    pub const MAX_Z_FP: i128 = 6_000_000_000;
    pub const INV_SQRT_2PI_FP: i128 = 398_942_280;
    pub const LN2_FP: i128 = 693_147_181;

    /// Exact Gaussian Z-score bands for the 4-Ring Diana (zero magic APR constants).
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum DianaSigmaBand {
        GoldPlus1Sigma,  // z >= +1.0 sigma (p >= 84.13%)
        GreenPositive,   // 0.0 <= z < +1.0 sigma (50.00% <= p < 84.13%)
        GraySubZero,     // -1.0 <= z < 0.0 sigma (15.87% <= p < 50.00%)
        RedMinus1Sigma,  // z < -1.0 sigma (p < 15.87% -> NO hedge active)
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct PhoenixBasisRisk {
        pub notional_entry_micro_usdc: u128,
        pub free_margin_micro_usdc: i128,
        pub rebalance_px_micro_usdc: u128,
        pub liquidation_px_micro_usdc: u128,
        pub upside_buffer_bps: u128,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct PmAmmSwapQuote {
        pub z_before_fp: i128,
        pub z_after_fp: i128,
        pub prob_yes_before_fp: i128,
        pub prob_yes_after_fp: i128,
        pub tokens_out_micro: u128,
        pub raw_cost_micro_usdc: u128,
        pub fee_micro_usdc: u128,
        pub total_cost_micro_usdc: u128,
        pub reserve_yes_after_micro: u128,
        pub reserve_no_after_micro: u128,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub struct SyntheticFixedBasisQuote {
        pub risk: PhoenixBasisRisk,
        pub hedge_no_tokens_micro: u128,
        pub hedge_cost_micro_usdc: u128,
        pub phoenix_taker_fee_micro_usdc: u128,
        pub guaranteed_net_carry_micro_usdc: u128,
        pub guaranteed_floor_apr_bps: u128,
        pub sigma_band: DianaSigmaBand,
    }

    /// Exact integer floor(sqrt(n)) via bounded Newton-Raphson (max 64 iterations).
    pub fn isqrt_u128(n: u128) -> u128 {
        if n < 2 {
            return n;
        }
        let mut x = 1u128 << ((129 - n.leading_zeros()) >> 1);
        for _ in 0..64 {
            let next = (x + (n / x)) >> 1;
            if next >= x {
                break;
            }
            x = next;
        }
        x
    }

    /// Fixed-point exp(-u) for u >= 0 in 1e9 scale using ln(2) range reduction + 9-term Taylor.
    pub fn exp_neg_fp(u_fp: i128) -> i128 {
        if u_fp <= 0 {
            return FP_SCALE;
        }
        if u_fp >= 22 * FP_SCALE {
            return 0;
        }
        let k = (u_fp / LN2_FP) as u32;
        let r = u_fp - (k as i128) * LN2_FP;

        let mut term = FP_SCALE;
        let mut sum = FP_SCALE;
        let mut n = 1i128;
        while n <= 9 {
            term = -(term * r) / (n * FP_SCALE);
            sum += term;
            n += 1;
        }
        if k >= 64 || sum <= 0 {
            0
        } else {
            sum >> k
        }
    }

    /// Standard normal PDF phi(z) = exp(-z^2 / 2) / sqrt(2*pi) in 1e9 scale.
    pub fn norm_pdf_fp(z_fp: i128) -> i128 {
        let az = z_fp.abs();
        if az >= MAX_Z_FP {
            return 0;
        }
        let u_fp = (az * az) / (2 * FP_SCALE);
        (INV_SQRT_2PI_FP * exp_neg_fp(u_fp)) / FP_SCALE
    }

    /// Standard normal CDF Phi(z) in 1e9 scale (Abramowitz & Stegun 26.2.17, error < 7.5e-8).
    /// Strictly satisfies symmetry Phi(z) + Phi(-z) == FP_SCALE.
    pub fn norm_cdf_fp(z_fp: i128) -> i128 {
        if z_fp == 0 {
            return FP_SCALE / 2;
        }
        if z_fp >= MAX_Z_FP {
            return FP_SCALE;
        }
        if z_fp <= -MAX_Z_FP {
            return 0;
        }
        let az = z_fp.abs();
        let denom = FP_SCALE + (231_641_900i128 * az) / FP_SCALE;
        let t = (FP_SCALE * FP_SCALE) / denom;

        let mut p = (1_330_274_429i128 * t) / FP_SCALE - 1_821_255_978i128;
        p = (p * t) / FP_SCALE + 1_781_477_937i128;
        p = (p * t) / FP_SCALE - 356_563_782i128;
        p = (p * t) / FP_SCALE + 319_381_530i128;
        let poly = (p * t) / FP_SCALE;

        let tail = (norm_pdf_fp(az) * poly) / FP_SCALE;
        let cdf_pos = (FP_SCALE - tail).clamp(0, FP_SCALE);
        if z_fp > 0 {
            cdf_pos
        } else {
            FP_SCALE - cdf_pos
        }
    }

    pub const fn resolve_sigma_band(z_fp: i128) -> DianaSigmaBand {
        if z_fp >= FP_SCALE {
            DianaSigmaBand::GoldPlus1Sigma
        } else if z_fp >= 0 {
            DianaSigmaBand::GreenPositive
        } else if z_fp >= -FP_SCALE {
            DianaSigmaBand::GraySubZero
        } else {
            DianaSigmaBand::RedMinus1Sigma
        }
    }

    /// Time-decaying liquidity L_eff = L * sqrt((T - t) / T) for uniform LVR (Moallemi & Robinson).
    pub fn effective_liquidity_micro(
        l_base_micro: u128,
        remaining_secs: u64,
        total_epoch_secs: u64,
    ) -> Result<u128, ProtocolError> {
        if l_base_micro == 0
            || remaining_secs == 0
            || total_epoch_secs == 0
            || remaining_secs > total_epoch_secs
        {
            return Err(ProtocolError::PoolLiquidityExhausted);
        }
        let ratio_x18 = (remaining_secs as u128)
            .checked_mul(1_000_000_000_000_000_000)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / (total_epoch_secs as u128);
        let sqrt_x9 = isqrt_u128(ratio_x18);
        let l_eff = l_base_micro
            .checked_mul(sqrt_x9)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / (FP_SCALE as u128);
        if l_eff == 0 {
            return Err(ProtocolError::PoolLiquidityExhausted);
        }
        Ok(l_eff)
    }

    /// Closed-form Moallemi-Robinson equilibrium reserves (x_YES, y_NO) in micro-USDC:
    /// y(z) = L_eff * [z * Phi(z) + phi(z)],  x(z) = L_eff * [z * (Phi(z) - 1) + phi(z)].
    pub fn pm_amm_reserves_micro(
        l_eff_micro: u128,
        z_fp: i128,
    ) -> Result<(u128, u128), ProtocolError> {
        if l_eff_micro == 0 || z_fp.abs() >= MAX_Z_FP {
            return Err(ProtocolError::PoolLiquidityExhausted);
        }
        let phi = norm_pdf_fp(z_fp);
        let big_phi = norm_cdf_fp(z_fp);

        let l_i128 = i128::try_from(l_eff_micro).map_err(|_| ProtocolError::ArithmeticOverflow)?;
        let z_term = l_i128
            .checked_mul(z_fp)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            .checked_mul(big_phi)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / (FP_SCALE * FP_SCALE);
        let phi_term = l_i128
            .checked_mul(phi)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / FP_SCALE;

        let y_micro = (z_term + phi_term).max(0);
        let diff_micro = l_i128
            .checked_mul(z_fp)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / FP_SCALE;
        let x_micro = (y_micro - diff_micro).max(0);

        Ok((x_micro as u128, y_micro as u128))
    }

    /// Closed-form exact NO purchase: z_1 = z_0 - n_NO / L_eff, cost C = x(z_1) - x(z_0) + 1 (ceiling).
    pub fn quote_buy_no_exact(
        l_eff_micro: u128,
        z0_fp: i128,
        target_no_micro: u128,
        fee_bps: u16,
    ) -> Result<PmAmmSwapQuote, ProtocolError> {
        if target_no_micro == 0 || l_eff_micro == 0 {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        if fee_bps >= 1_000 {
            return Err(ProtocolError::InvalidRateBps);
        }
        let dz_fp = i128::try_from(
            target_no_micro
                .checked_mul(FP_SCALE as u128)
                .ok_or(ProtocolError::ArithmeticOverflow)?
                / l_eff_micro,
        )
        .map_err(|_| ProtocolError::ArithmeticOverflow)?;
        if dz_fp <= 0 {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        let z1_fp = z0_fp
            .checked_sub(dz_fp)
            .ok_or(ProtocolError::ArithmeticOverflow)?;
        if z1_fp <= -MAX_Z_FP {
            return Err(ProtocolError::PoolLiquidityExhausted);
        }

        let (x0, _y0) = pm_amm_reserves_micro(l_eff_micro, z0_fp)?;
        let (x1, y1) = pm_amm_reserves_micro(l_eff_micro, z1_fp)?;
        let raw_cost = x1
            .checked_sub(x0)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            .saturating_add(1);
        let fee = (raw_cost * (fee_bps as u128)).div_ceil(BPS_SCALE);
        let total_cost = raw_cost
            .checked_add(fee)
            .ok_or(ProtocolError::ArithmeticOverflow)?;

        Ok(PmAmmSwapQuote {
            z_before_fp: z0_fp,
            z_after_fp: z1_fp,
            prob_yes_before_fp: norm_cdf_fp(z0_fp),
            prob_yes_after_fp: norm_cdf_fp(z1_fp),
            tokens_out_micro: target_no_micro,
            raw_cost_micro_usdc: raw_cost,
            fee_micro_usdc: fee,
            total_cost_micro_usdc: total_cost,
            reserve_yes_after_micro: x1,
            reserve_no_after_micro: y1,
        })
    }

    /// Closed-form exact YES purchase: z_1 = z_0 + n_YES / L_eff, cost C = y(z_1) - y(z_0) + 1 (ceiling).
    pub fn quote_buy_yes_exact(
        l_eff_micro: u128,
        z0_fp: i128,
        target_yes_micro: u128,
        fee_bps: u16,
    ) -> Result<PmAmmSwapQuote, ProtocolError> {
        if target_yes_micro == 0 || l_eff_micro == 0 {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        if fee_bps >= 1_000 {
            return Err(ProtocolError::InvalidRateBps);
        }
        let dz_fp = i128::try_from(
            target_yes_micro
                .checked_mul(FP_SCALE as u128)
                .ok_or(ProtocolError::ArithmeticOverflow)?
                / l_eff_micro,
        )
        .map_err(|_| ProtocolError::ArithmeticOverflow)?;
        if dz_fp <= 0 {
            return Err(ProtocolError::SpendLimitExceeded);
        }
        let z1_fp = z0_fp
            .checked_add(dz_fp)
            .ok_or(ProtocolError::ArithmeticOverflow)?;
        if z1_fp >= MAX_Z_FP {
            return Err(ProtocolError::PoolLiquidityExhausted);
        }

        let (_x0, y0) = pm_amm_reserves_micro(l_eff_micro, z0_fp)?;
        let (x1, y1) = pm_amm_reserves_micro(l_eff_micro, z1_fp)?;
        let raw_cost = y1
            .checked_sub(y0)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            .saturating_add(1);
        let fee = (raw_cost * (fee_bps as u128)).div_ceil(BPS_SCALE);
        let total_cost = raw_cost
            .checked_add(fee)
            .ok_or(ProtocolError::ArithmeticOverflow)?;

        Ok(PmAmmSwapQuote {
            z_before_fp: z0_fp,
            z_after_fp: z1_fp,
            prob_yes_before_fp: norm_cdf_fp(z0_fp),
            prob_yes_after_fp: norm_cdf_fp(z1_fp),
            tokens_out_micro: target_yes_micro,
            raw_cost_micro_usdc: raw_cost,
            fee_micro_usdc: fee,
            total_cost_micro_usdc: total_cost,
            reserve_yes_after_micro: x1,
            reserve_no_after_micro: y1,
        })
    }

    /// Exact Phoenix native-collateral cross-margin boundaries (derived from PerpAssetMap parameters).
    /// For SOL on Phoenix: discount_bps = 2000 (20% haircut), init_margin_bps = 400 (25x), maint_margin_bps = 200.
    pub fn compute_phoenix_basis_risk(
        qty_lamports: u128,
        entry_px_micro_usdc: u128,
        current_px_micro_usdc: u128,
        discount_bps: u16,
        init_margin_bps: u16,
        maint_margin_bps: u16,
    ) -> Result<PhoenixBasisRisk, ProtocolError> {
        if qty_lamports == 0
            || entry_px_micro_usdc == 0
            || discount_bps >= 10_000
            || maint_margin_bps == 0
            || init_margin_bps < maint_margin_bps
        {
            return Err(ProtocolError::InvalidRateBps);
        }
        let d_plus_init = (discount_bps as u128) + (init_margin_bps as u128);
        let d_plus_maint = (discount_bps as u128) + (maint_margin_bps as u128);
        if d_plus_init >= BPS_SCALE {
            return Err(ProtocolError::InvalidRateBps);
        }

        let notional_entry = qty_lamports
            .checked_mul(entry_px_micro_usdc)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / 1_000_000_000;
        let notional_curr = qty_lamports
            .checked_mul(current_px_micro_usdc)
            .ok_or(ProtocolError::ArithmeticOverflow)?
            / 1_000_000_000;

        let haircut_plus_init = (notional_curr * d_plus_init) / BPS_SCALE;
        let free_margin = (notional_entry as i128) - (haircut_plus_init as i128);

        let rebalance_px = (entry_px_micro_usdc * BPS_SCALE) / d_plus_init;
        let liquidation_px = (entry_px_micro_usdc * BPS_SCALE) / d_plus_maint;
        let upside_buffer_bps = if current_px_micro_usdc > 0 && liquidation_px > current_px_micro_usdc {
            ((liquidation_px - current_px_micro_usdc) * BPS_SCALE) / current_px_micro_usdc
        } else {
            0
        };

        Ok(PhoenixBasisRisk {
            notional_entry_micro_usdc: notional_entry,
            free_margin_micro_usdc: free_margin,
            rebalance_px_micro_usdc: rebalance_px,
            liquidation_px_micro_usdc: liquidation_px,
            upside_buffer_bps,
        })
    }

    /// Full super-replicated Synthetic Fixed-Rate Basis quote (fail-closed if net carry <= 0).
    pub fn quote_synthetic_fixed_basis(
        qty_lamports: u128,
        entry_px_micro_usdc: u128,
        expected_pos_carry_bps: u128,
        max_neg_funding_loss_bps: u128,
        phoenix_taker_fee_bps_x10: u128, // e.g., 35 = 3.5 bps
        l_eff_micro: u128,
        z0_fp: i128,
        amm_fee_bps: u16,
    ) -> Result<SyntheticFixedBasisQuote, ProtocolError> {
        let risk = compute_phoenix_basis_risk(
            qty_lamports,
            entry_px_micro_usdc,
            entry_px_micro_usdc,
            2_000,
            400,
            200,
        )?;

        // Exact super-replication quantity of NO tokens covering 100% of worst-case negative funding
        let hedge_no_micro = (risk.notional_entry_micro_usdc * max_neg_funding_loss_bps)
            .div_ceil(BPS_SCALE);
        let swap = quote_buy_no_exact(l_eff_micro, z0_fp, hedge_no_micro, amm_fee_bps)?;

        let gross_carry_micro = (risk.notional_entry_micro_usdc * expected_pos_carry_bps) / BPS_SCALE;
        let phx_fee_micro = (risk.notional_entry_micro_usdc * phoenix_taker_fee_bps_x10)
            .div_ceil(100_000);
        let total_cost = swap
            .total_cost_micro_usdc
            .checked_add(phx_fee_micro)
            .ok_or(ProtocolError::ArithmeticOverflow)?;

        if gross_carry_micro <= total_cost {
            return Err(ProtocolError::NegativeNetCarry);
        }

        let net_carry_micro = gross_carry_micro - total_cost;
        // Annualized assuming a 7-day rolling funding epoch (365 / 7 ~= 5214 / 100)
        let floor_apr_bps = (net_carry_micro * BPS_SCALE * 365)
            / (risk.notional_entry_micro_usdc * 7);

        Ok(SyntheticFixedBasisQuote {
            risk,
            hedge_no_tokens_micro: hedge_no_micro,
            hedge_cost_micro_usdc: swap.total_cost_micro_usdc,
            phoenix_taker_fee_micro_usdc: phx_fee_micro,
            guaranteed_net_carry_micro_usdc: net_carry_micro,
            guaranteed_floor_apr_bps: floor_apr_bps,
            sigma_band: resolve_sigma_band(z0_fp),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::agent_vault::{check_circuit_breaker, resolve_flow_fee_bps, split_protocol_revenue};
    use super::blackbox::{
        compute_asymptotic_burn, dev_timelock_unlocked, entropy_rate_bps_from_slot_hash,
    };
    use super::session_dca::{validate_session_execution, InstructionKind, SessionKeyPolicy};
    use super::sov_basket::{allocate_sov_4, internal_netting, resolve_itfx_weights, SOV_4_WEIGHTS_BPS};
    use super::target_box::{resolve_tier, split_ticket_flow, BoxTier, MAX_SCALE_ATTEMPTS};
    use super::tshot::{settle_duel, validate_spectator_pool};
    use super::tshot_p2p::settle_p2p_duel;
    use super::a2a_desk::settle_a2a_invoice;
    use super::tfx_flywheel::{compute_flywheel_cycle, holder_usdc_share};
    use super::pm_amm_basis::{
        compute_phoenix_basis_risk, effective_liquidity_micro, norm_cdf_fp, norm_pdf_fp,
        pm_amm_reserves_micro, quote_buy_no_exact, quote_buy_yes_exact,
        quote_synthetic_fixed_basis, DianaSigmaBand, FP_SCALE,
    };
    use super::ProtocolError;

    #[test]
    fn blackbox_entropy_and_asymptotic_burn() {
        assert_eq!(entropy_rate_bps_from_slot_hash(0), 300);
        assert_eq!(entropy_rate_bps_from_slot_hash(1), 600);
        assert_eq!(entropy_rate_bps_from_slot_hash(2), 900);
        assert_eq!(entropy_rate_bps_from_slot_hash(254), 900);

        let (burn, rem) = compute_asymptotic_burn(100_000_000, 10_000_000, 900).unwrap();
        assert_eq!(burn, 9_900_000);
        assert_eq!(rem, 100_100_000);
        assert_eq!(burn + rem, 110_000_000);
        assert_eq!(
            compute_asymptotic_burn(1_000, 0, 500),
            Err(ProtocolError::InvalidRateBps)
        );
    }

    #[test]
    fn dev_timelock_linear_5_years() {
        let alloc = 50_000_000;
        assert_eq!(dev_timelock_unlocked(alloc, 0), 0);
        assert_eq!(dev_timelock_unlocked(alloc, 1), 10_000_000);
        assert_eq!(dev_timelock_unlocked(alloc, 3), 30_000_000);
        assert_eq!(dev_timelock_unlocked(alloc, 5), 50_000_000);
        assert_eq!(dev_timelock_unlocked(alloc, 9), 50_000_000);
    }

    #[test]
    fn session_key_fail_closed_forbids_transfer_and_withdraw() {
        let policy = SessionKeyPolicy {
            max_spend_per_interval: 500_000_000,
            interval_secs: 604_800,
            expires_at_ts: 2_000_000_000,
            revoked: false,
        };

        assert_eq!(
            validate_session_execution(&policy, InstructionKind::Swap, 100_000_000, 1_700_000_000),
            Ok(())
        );
        assert_eq!(
            validate_session_execution(
                &policy,
                InstructionKind::PlaceOrder,
                500_000_000,
                1_700_000_000
            ),
            Ok(())
        );
        assert_eq!(
            validate_session_execution(
                &policy,
                InstructionKind::Transfer,
                100_000_000,
                1_700_000_000
            ),
            Err(ProtocolError::ForbiddenInstruction)
        );
        assert_eq!(
            validate_session_execution(
                &policy,
                InstructionKind::Withdraw,
                100_000_000,
                1_700_000_000
            ),
            Err(ProtocolError::ForbiddenInstruction)
        );
        assert_eq!(
            validate_session_execution(
                &policy,
                InstructionKind::SetAuthority,
                100_000_000,
                1_700_000_000
            ),
            Err(ProtocolError::ForbiddenInstruction)
        );
        assert_eq!(
            validate_session_execution(&policy, InstructionKind::Swap, 600_000_000, 1_700_000_000),
            Err(ProtocolError::SpendLimitExceeded)
        );
        assert_eq!(
            validate_session_execution(&policy, InstructionKind::Swap, 100_000_000, 2_000_000_000),
            Err(ProtocolError::SessionExpired)
        );

        let revoked_policy = SessionKeyPolicy {
            revoked: true,
            ..policy
        };
        assert_eq!(
            validate_session_execution(
                &revoked_policy,
                InstructionKind::Swap,
                100_000_000,
                1_700_000_000
            ),
            Err(ProtocolError::SessionRevoked)
        );
    }

    #[test]
    fn agent_vault_circuit_breaker_and_revenue_split() {
        assert!(!check_circuit_breaker(10_000, 9_500, 1_000)); // 5% DD <= 10%
        assert!(check_circuit_breaker(10_000, 8_999, 1_000)); // 10.01% DD > 10%

        let (b, s, o) = split_protocol_revenue(1_000_003);
        assert_eq!(b, 500_001);
        assert_eq!(s, 350_001);
        assert_eq!(o, 150_001);
        assert_eq!(b + s + o, 1_000_003);

        assert_eq!(resolve_flow_fee_bps(9_999), 15);
        assert_eq!(resolve_flow_fee_bps(10_000), 5);
    }

    #[test]
    fn sov_basket_weights_and_internal_netting() {
        let closed = resolve_itfx_weights(false);
        assert_eq!(closed.len(), 7);
        assert_eq!(closed.iter().sum::<u16>(), 10_000);
        assert_eq!(closed[6], 0); // SPACEX blocked
        assert_eq!(closed[0], 2_800); // GOLD +300 bps
        assert_eq!(closed[1], 2_500); // SP500 +300 bps

        let open = resolve_itfx_weights(true);
        assert_eq!(open.len(), 7);
        assert_eq!(open.iter().sum::<u16>(), 10_000);
        assert_eq!(open[6], 600);

        let (netted, delta) = internal_netting(500_000_000, 300_000_000);
        assert_eq!(netted, 300_000_000);
        assert_eq!(delta, 200_000_000);
    }

    #[test]
    fn target_box_300b_scale_and_solvency_invariant() {
        // 300B attempts = $300B USDC: 85% ($255B) player RTP + 15% ($45B) rake split 30/30/20/10/10
        let s = split_ticket_flow(MAX_SCALE_ATTEMPTS).unwrap();
        assert_eq!(s.total_micro_usdc, 300_000_000_000_000_000);
        assert_eq!(s.player_rtp_micro_usdc, 255_000_000_000_000_000);
        assert_eq!(s.rake_micro_usdc, 45_000_000_000_000_000);
        assert_eq!(s.lp_micro_usdc, 13_500_000_000_000_000);
        assert_eq!(s.burn_micro_usdc, 13_500_000_000_000_000);
        assert_eq!(s.rewards_micro_usdc, 9_000_000_000_000_000);
        assert_eq!(s.dev_micro_usdc, 4_500_000_000_000_000);
        assert_eq!(s.sov_micro_usdc, 4_500_000_000_000_000);
        assert_eq!(
            s.lp_micro_usdc + s.burn_micro_usdc + s.rewards_micro_usdc + s.dev_micro_usdc + s.sov_micro_usdc,
            s.rake_micro_usdc
        );
        assert_eq!(s.player_rtp_micro_usdc + s.rake_micro_usdc, s.total_micro_usdc);

        // Exact 71% Win/Push rate & EV = $0.8300 <= $0.8500 RTP budget
        let mut wins_or_push: u32 = 0;
        let mut total_payout_micro: u128 = 0;
        for roll in 0..10_000u16 {
            let (tier, payout) = resolve_tier(roll);
            if tier != BoxTier::Miss {
                wins_or_push += 1;
            }
            total_payout_micro += payout as u128;
        }
        assert_eq!(wins_or_push, 7_100); // Exact 71.00%
        let avg_payout_micro = total_payout_micro / 10_000;
        assert_eq!(avg_payout_micro, 830_000); // $0.8300 <= $0.8500
        assert!(avg_payout_micro <= 850_000);
    }

    #[test]
    fn tshot_anti_throw_and_maker_taker_settlement() {
        // $10 Human Taker vs $10 Agent Maker -> Pot $20, MaxSpecPool = $16 (80%)
        let stake = 10_000_000u128;
        assert_eq!(validate_spectator_pool(stake, stake, 16_000_000), Ok(()));
        assert_eq!(
            validate_spectator_pool(stake, stake, 16_000_001),
            Err(ProtocolError::SpendLimitExceeded)
        );

        let s = settle_duel(stake, stake, false, true, 10_000_000, true).unwrap();
        // Rake A (4% of $10 = $0.40) + Rake B (1% of $10 = $0.10) = $0.50 duel rake
        assert_eq!(s.winner_payout_micro_usdc, 19_500_000);
        // Spec rake (4% of $10 = $0.40) -> spec payout = $9.60
        assert_eq!(s.spec_payout_pool_micro_usdc, 9_600_000);
        // Total rake = $0.90 (900_000 micro-USDC) -> exact 30/30/20/10/10 conservation
        assert_eq!(s.total_rake_micro_usdc, 900_000);
        assert_eq!(
            s.lp_micro_usdc + s.burn_micro_usdc + s.motherlode_micro_usdc + s.dev_micro_usdc + s.sov_micro_usdc,
            s.total_rake_micro_usdc
        );
        assert!(s.triggers_motherlode);
    }

    #[test]
    fn tshot_p2p_zero_house_risk_and_tie_refund() {
        // Tie -> 100% refund with 0 fee
        let tie = settle_p2p_duel(100_000_000, 7_500, 7_500).unwrap();
        assert_eq!(tie.pot_lamports, 200_000_000);
        assert_eq!(tie.winner_side, 0);
        assert_eq!(tie.winner_payout_lamports, 0);
        assert_eq!(tie.fee_lamports, 0);
        assert!(!tie.unlocks_motherlode);

        // Player A hits Dorada (9950 >= 9900) vs Player B Verde (9200) -> A wins 95% pot + unlocks Motherlode
        let win_a = settle_p2p_duel(100_000_000, 9_950, 9_200).unwrap();
        assert_eq!(win_a.pot_lamports, 200_000_000);
        assert_eq!(win_a.winner_side, 1);
        assert_eq!(win_a.fee_lamports, 10_000_000); // 5% of 0.2 SOL
        assert_eq!(win_a.winner_payout_lamports, 190_000_000); // 95% pot
        assert_eq!(
            win_a.lp_lamports + win_a.burn_lamports + win_a.motherlode_lamports + win_a.dev_lamports + win_a.sov_lamports,
            win_a.fee_lamports
        );
        assert!(win_a.unlocks_motherlode);
    }

    #[test]
    fn a2a_desk_session_guard_and_clearing_fee() {
        let active_policy = SessionKeyPolicy {
            max_spend_per_interval: 50_000_000,
            interval_secs: 86_400,
            expires_at_ts: 2_000_000_000,
            revoked: false,
        };
        let settled = settle_a2a_invoice(&active_policy, 20_000_000, 1_700_000_000).unwrap();
        assert_eq!(settled.total_lamports, 20_000_000);
        assert_eq!(settled.clearing_fee_lamports, 200_000); // 1%
        assert_eq!(settled.provider_payout_lamports, 19_800_000); // 99%
        assert_eq!(
            settled.lp_lamports + settled.burn_lamports + settled.rewards_lamports + settled.dev_lamports + settled.sov_lamports,
            settled.clearing_fee_lamports
        );

        let revoked_policy = SessionKeyPolicy {
            revoked: true,
            ..active_policy
        };
        assert_eq!(
            settle_a2a_invoice(&revoked_policy, 20_000_000, 1_700_000_000),
            Err(ProtocolError::SessionRevoked)
        );
        assert_eq!(
            settle_a2a_invoice(&active_policy, 60_000_000, 1_700_000_000),
            Err(ProtocolError::SpendLimitExceeded)
        );
    }

    #[test]
    fn tfx_stonk_flywheel_conservation_and_usdc_yield() {
        // Zero organic Stonk.fun volume: P2P fees alone still create $TFX Buy & Burn + LP volume & USDC yield
        let floor = compute_flywheel_cycle(100_000_000_000, 0).unwrap();
        assert_eq!(floor.p2p_fee_usdc, 5_000_000_000); // 5% of $100k = $5,000
        assert_eq!(floor.lp_usdc, 1_500_000_000);
        assert_eq!(floor.buy_burn_usdc, 1_500_000_000);
        assert_eq!(floor.motherlode_usdc, 1_000_000_000);
        assert_eq!(floor.dev_usdc, 500_000_000);
        assert_eq!(floor.sov_usdc, 500_000_000);
        assert_eq!(
            floor.lp_usdc + floor.buy_burn_usdc + floor.motherlode_usdc + floor.dev_usdc + floor.sov_usdc,
            floor.p2p_fee_usdc
        );
        assert_eq!(floor.total_stonk_volume_usdc, 3_000_000_000); // $3,000 Buy&Burn + LP volume
        assert_eq!(floor.auto_usdc_rewards_pool, 90_000_000); // 3% Stonk.fun = $90 USDC

        // With $250,000 organic Stonk.fun volume + $100,000 P2P volume
        let live = compute_flywheel_cycle(100_000_000_000, 250_000_000_000).unwrap();
        assert_eq!(live.total_stonk_volume_usdc, 253_000_000_000);
        assert_eq!(live.auto_usdc_rewards_pool, 7_590_000_000); // $7,590 USDC auto rewards

        // 1% holder share = $75.90 USDC
        let share_1pct = holder_usdc_share(live.auto_usdc_rewards_pool, 10_000_000, 1_000_000_000);
        assert_eq!(share_1pct, 75_900_000);
    }

    #[test]
    fn sov_4_asset_allocation_and_fee_conservation() {
        assert_eq!(SOV_4_WEIGHTS_BPS.iter().sum::<u16>(), 10_000);
        let alloc = allocate_sov_4(1_000_000_000).unwrap(); // $1,000.00 USDC
        assert_eq!(alloc.fee_micro_usdc, 2_500_000); // $2.50 (0.25%)
        assert_eq!(alloc.net_invested_micro_usdc, 997_500_000);
        assert_eq!(
            alloc.gold_micro_usdc
                + alloc.sp500_micro_usdc
                + alloc.btc_micro_usdc
                + alloc.sol_micro_usdc,
            alloc.net_invested_micro_usdc
        );
        assert_eq!(alloc.net_invested_micro_usdc + alloc.fee_micro_usdc, alloc.gross_micro_usdc);
        assert_eq!(allocate_sov_4(0), Err(ProtocolError::SpendLimitExceeded));
    }

    #[test]
    fn pm_amm_gaussian_invariant_and_phoenix_super_replication() {
        // 1. Verify Gaussian PDF/CDF accuracy and exact symmetry Phi(z) + Phi(-z) == 1.0
        assert_eq!(norm_cdf_fp(0), 500_000_000);
        assert_eq!(norm_pdf_fp(0), 398_942_280);
        for z in [250_000_000i128, 1_000_000_000, 1_960_000_000, 3_000_000_000] {
            assert_eq!(norm_cdf_fp(z) + norm_cdf_fp(-z), FP_SCALE);
        }
        // Phi(+1.0 sigma) ~= 0.841344746 -> within 200 units of 841_344_746
        let p_1sigma = norm_cdf_fp(1_000_000_000);
        assert!((p_1sigma - 841_344_746).abs() < 250);

        // 2. Verify Moallemi-Robinson invariant across negative, zero, and positive z-regimes:
        //    (y - x)*Phi(z) + L_eff*phi(z) - y == 0 (within <= 1 micro-USDC!)
        let l_eff = effective_liquidity_micro(50_000_000_000, 302_400, 604_800).unwrap(); // half epoch -> L / sqrt(2)
        assert!(l_eff > 35_355_000_000 && l_eff < 35_356_000_000);
        for z_test in [-2_200_000_000i128, -750_000_000, 0, 600_000_000, 2_400_000_000] {
            let (rx, ry) = pm_amm_reserves_micro(l_eff, z_test).unwrap();
            let diff = (ry as i128) - (rx as i128);
            let lhs = (diff * norm_cdf_fp(z_test)) / FP_SCALE
                + ((l_eff as i128) * norm_pdf_fp(z_test)) / FP_SCALE
                - (ry as i128);
            assert!(lhs.abs() <= 1, "invariant drift {} at z={}", lhs, z_test);
        }
        let z0 = 600_000_000i128; // +0.6 sigma

        // 3. Verify closed-form NO & YES swap monotonicity and no-free-lunch cost bounds
        let no_quote = quote_buy_no_exact(l_eff, z0, 500_000_000, 10).unwrap(); // $500 NO tokens
        assert!(no_quote.z_after_fp < z0);
        assert!(no_quote.prob_yes_after_fp < no_quote.prob_yes_before_fp);
        assert!(no_quote.total_cost_micro_usdc < no_quote.tokens_out_micro);

        let yes_quote = quote_buy_yes_exact(l_eff, z0, 500_000_000, 10).unwrap();
        assert!(yes_quote.z_after_fp > z0);
        assert!(yes_quote.total_cost_micro_usdc < yes_quote.tokens_out_micro);

        // 4. Verify exact Phoenix SOL cross-margin boundaries (d=2000 bps, init=400 bps, maint=200 bps)
        let risk = compute_phoenix_basis_risk(
            10_000_000_000, // 10 SOL
            180_000_000,    // $180.00 entry
            180_000_000,
            2_000,
            400,
            200,
        )
        .unwrap();
        assert_eq!(risk.notional_entry_micro_usdc, 1_800_000_000); // $1,800
        assert_eq!(risk.rebalance_px_micro_usdc, 750_000_000);     // Exact $180 / 0.24 = $750.00 (4.1667x)
        assert_eq!(risk.liquidation_px_micro_usdc, 818_181_818);   // Exact $180 / 0.22 = $818.181818 (4.5454x)

        // Downside crash to $10.00 -> free margin INCREASES (zero downside liquidation)
        let crash_risk = compute_phoenix_basis_risk(
            10_000_000_000,
            180_000_000,
            10_000_000,
            2_000,
            400,
            200,
        )
        .unwrap();
        assert!(crash_risk.free_margin_micro_usdc > risk.free_margin_micro_usdc);

        // 5. Verify Super-Replication Hedge & Fail-Closed NegativeNetCarry gate
        let hedged = quote_synthetic_fixed_basis(
            10_000_000_000, // 10 SOL ($1,800)
            180_000_000,
            55,             // +0.55% expected weekly carry (~28.6% APR)
            30,             // -0.30% max weekly negative funding cap
            35,             // 3.5 bps Phoenix taker fee
            l_eff,
            1_100_000_000,  // +1.1 sigma -> Gold band, cheap NO protection
            10,
        )
        .unwrap();
        assert_eq!(hedged.sigma_band, DianaSigmaBand::GoldPlus1Sigma);
        assert_eq!(hedged.hedge_no_tokens_micro, 5_400_000); // Exact $5.40 worst-case coverage
        assert!(hedged.guaranteed_floor_apr_bps > 1_500);     // >15% net guaranteed APR

        // Fail-closed when carry is too low to cover super-replication cost
        let rejected = quote_synthetic_fixed_basis(
            10_000_000_000,
            180_000_000,
            5,              // Only +0.05% carry
            80,             // High negative funding risk
            35,
            l_eff,
            -500_000_000,   // Expensive NO tokens
            10,
        );
        assert_eq!(rejected, Err(ProtocolError::NegativeNetCarry));
    }
}
