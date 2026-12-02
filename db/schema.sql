-- TargetsFi Protocol PostgreSQL Schema (Neon / Supabase)
-- Precision invariant: BIGINT micro-USDC (6 decimals) & INTEGER bps (no float currency columns)

CREATE TABLE IF NOT EXISTS agent_vaults (
  pda TEXT PRIMARY KEY,
  manager_wallet TEXT NOT NULL,
  name TEXT NOT NULL,
  is_verified_tfx BOOLEAN NOT NULL DEFAULT FALSE,
  max_drawdown_bps INTEGER NOT NULL DEFAULT 1000,
  tvl_usdc_micro BIGINT NOT NULL DEFAULT 0,
  sharpe_x100 INTEGER NOT NULL DEFAULT 0,
  max_dd_observed_bps INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'circuit_broken', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verified_fills (
  signature TEXT PRIMARY KEY,
  vault_pda TEXT NOT NULL REFERENCES agent_vaults(pda) ON DELETE CASCADE,
  market TEXT NOT NULL,
  side SMALLINT NOT NULL CHECK (side IN (-1, 1)),
  notional_usdc_micro BIGINT NOT NULL CHECK (notional_usdc_micro >= 0),
  pnl_usdc_micro BIGINT NOT NULL DEFAULT 0,
  slot BIGINT NOT NULL CHECK (slot >= 0),
  executed_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_verified_fills_vault_time
  ON verified_fills (vault_pda, executed_at DESC);

CREATE TABLE IF NOT EXISTS sov_snapshots (
  id BIGSERIAL PRIMARY KEY,
  nav_usdc_micro BIGINT NOT NULL CHECK (nav_usdc_micro >= 0),
  buffer_usdc_micro BIGINT NOT NULL CHECK (buffer_usdc_micro >= 0),
  weights_json JSONB NOT NULL,
  spacex_gate_open BOOLEAN NOT NULL DEFAULT FALSE,
  slot BIGINT NOT NULL CHECK (slot >= 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tfx_burns (
  signature TEXT PRIMARY KEY,
  vault_type TEXT NOT NULL CHECK (vault_type IN ('social', 'economic', 'blackbox', 'anti_spam')),
  amount_raw BIGINT NOT NULL CHECK (amount_raw > 0),
  entropy_rate_bps INTEGER CHECK (entropy_rate_bps IN (300, 600, 900)),
  slot BIGINT NOT NULL CHECK (slot >= 0),
  burned_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tfx_burns_burned_at
  ON tfx_burns (burned_at DESC);

-- Target Box ($1.00 USDC attempts, 30/30/20/10/10 split, 71% Win/Push rate)
CREATE TABLE IF NOT EXISTS target_box_attempts (
  id BIGSERIAL PRIMARY KEY,
  wallet TEXT NOT NULL,
  roll_bps INTEGER NOT NULL CHECK (roll_bps BETWEEN 0 AND 9999),
  tier TEXT NOT NULL CHECK (tier IN ('miss', 'gray', 'green', 'gold')),
  cost_micro_usdc BIGINT NOT NULL DEFAULT 1000000 CHECK (cost_micro_usdc = 1000000),
  payout_micro_usdc BIGINT NOT NULL CHECK (payout_micro_usdc >= 0),
  proof_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_target_box_created
  ON target_box_attempts (created_at DESC);

-- T-Shot 30s Moving-Target Duels + ELO + Agent Liquidity Vaults (TLP)
CREATE TABLE IF NOT EXISTS tshot_duels (
  duel_id TEXT PRIMARY KEY,
  lane TEXT NOT NULL CHECK (lane IN ('human', 'agent')),
  challenger_wallet TEXT NOT NULL,
  opponent_id TEXT NOT NULL,
  stake_micro_usdc BIGINT NOT NULL CHECK (stake_micro_usdc >= 1000000),
  spec_pool_micro_usdc BIGINT NOT NULL DEFAULT 0 CHECK (spec_pool_micro_usdc >= 0),
  vrf_seed TEXT NOT NULL,
  challenger_score INTEGER NOT NULL DEFAULT 0,
  opponent_score INTEGER NOT NULL DEFAULT 0,
  winner TEXT NOT NULL,
  winner_payout_micro_usdc BIGINT NOT NULL DEFAULT 0,
  total_rake_micro_usdc BIGINT NOT NULL DEFAULT 0,
  perfect_5_of_5 BOOLEAN NOT NULL DEFAULT FALSE,
  x402_tx_sig TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tshot_elo (
  wallet_or_agent TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('human', 'agent')),
  elo INTEGER NOT NULL DEFAULT 1200,
  duels INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  net_pnl_micro_usdc BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- T-Shot 1v1 P2P Random SOL Matches (Zero House Liquidity Risk)
CREATE TABLE IF NOT EXISTS tshot_p2p_matches (
  match_id TEXT PRIMARY KEY,
  player_wallet TEXT NOT NULL,
  opponent_alias TEXT NOT NULL,
  stake_lamports BIGINT NOT NULL CHECK (stake_lamports > 0),
  roll_a INTEGER NOT NULL CHECK (roll_a BETWEEN 0 AND 9999),
  roll_b INTEGER NOT NULL CHECK (roll_b BETWEEN 0 AND 9999),
  tier_a TEXT NOT NULL CHECK (tier_a IN ('miss', 'gray', 'green', 'gold')),
  tier_b TEXT NOT NULL CHECK (tier_b IN ('miss', 'gray', 'green', 'gold')),
  winner TEXT NOT NULL CHECK (winner IN ('player', 'opponent', 'tie')),
  fee_lamports BIGINT NOT NULL DEFAULT 0 CHECK (fee_lamports >= 0),
  unlocks_motherlode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Agent Desk A2A Trading Alpha Feeds & x402 Settlements (1% Clearing Fee)
CREATE TABLE IF NOT EXISTS a2a_feeds (
  feed_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider_agent TEXT NOT NULL,
  pair TEXT NOT NULL,
  venue TEXT NOT NULL,
  price_lamports BIGINT NOT NULL CHECK (price_lamports > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS a2a_settlements (
  settlement_id TEXT PRIMARY KEY,
  feed_id TEXT NOT NULL,
  buyer_agent TEXT NOT NULL,
  provider_agent TEXT NOT NULL,
  amount_lamports BIGINT NOT NULL CHECK (amount_lamports > 0),
  clearing_fee_lamports BIGINT NOT NULL CHECK (clearing_fee_lamports >= 0),
  signal_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
