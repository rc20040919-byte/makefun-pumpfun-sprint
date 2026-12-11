// Confirm-scalp bot for make.fun pumpfun-replay/v2.
//
// Idea (written from scratch for this bounty, not a port of any kit pilot):
// buy a new pump.fun coin only AFTER a short confirmation window shows real,
// broad buying -- several distinct buyers, net inflow still positive, price up
// a little from launch but not already mooned, creator has not sold, and no
// single dump. One small buy per coin, never add to a position, never pyramid.
// Exit fast on a small take-profit, a tighter stop, a trailing fall from the
// peak, creator selling, a big dump, or a short time limit.
//
// Why this shape: on the dev window the kit pilots all lost money -- momentum
// pyramiding lost -9.6 SOL with a 97% drawdown, mean-reversion lost -3.9 SOL,
// and the launch sniper lost -0.48 SOL. The common failure is holding losers
// and adding to them. This bot caps exposure at 5 x 0.08 SOL, takes the first
// small win, and cuts the first small loss, so a bad coin costs at most ~5%
// of 0.08 SOL plus fees.
//
// Deterministic: no clock, no randomness, no I/O, no network. All iteration
// is over insertion-ordered Maps; no Set is ever iterated.

import { runBot, LAMPORTS_PER_SOL, type Batch, type BotState, type OrderInput, type Pubkey } from './vendor/makefun-bot.ts';

const LAM = LAMPORTS_PER_SOL;
const BPS = 10_000n;
const CURVE_FEE_BPS = 125n; // protocol 95 + creator 30, charged on the sell side

// --- entry ---
const STAKE = 80_000_000n;            // 0.08 SOL per coin, one buy only
const MIN_BUY = 10_000_000n;          // 0.01 SOL: the guardrail round-trip floor
const MIN_AGE = 8;                   // slots since CreateEvent before buying
const MAX_AGE = 1500;                  // stop considering a coin after this age
const MIN_TRADES = 8;
const MIN_BUYERS = 4;                 // distinct non-creator buyers
const MIN_REAL_SOL = 500_000_000n;    // 0.5 SOL real reserve
const MAX_REAL_SOL = 50_000_000_000n; // 50 SOL
const MIN_NET_SOL = 50_000_000n;      // 0.05 SOL net inflow over the flow window
const FLOW_WINDOW = 40;               // slots
const MIN_RUNUP_BPS = 200n;           // price >= +2% vs create
const MAX_RUNUP_BPS = 4000n;          // price <= +40% vs create
const MAX_DUMP_SOL = 500_000_000n;    // 0.5 SOL: a single sell this big in the window vetoes
const BUY_SLIPPAGE_BPS = 500;

// --- exits ---
const TAKE_PROFIT_BPS = 1000n;        // +10% over cost
const STOP_LOSS_BPS = 500n;           // -5% under cost
const TRAIL_ARM_BPS = 400n;           // trailing stop arms at +4%
const TRAIL_BPS = 500n;               // exit on a 5% fall from the peak value
const MAX_HOLD = 150;                 // slots
const BIG_SELL_EXIT_SOL = 1_000_000_000n; // 1 SOL single sell while held -> exit
const SELL_SLIPPAGE_BPS = 10_000;

/** Lamports a sell of `tokens` would pay after the 1.25% curve fee. */
function sellValue(tokens: bigint, vq: bigint, vt: bigint): bigint {
  if (tokens <= 0n || vt <= 0n) return 0n;
  const q = (tokens * vq) / (vt + tokens);
  return q - (q * CURVE_FEE_BPS + BPS - 1n) / BPS;
}

interface Trade {
  slot: number;
  isBuy: boolean;
  sol: bigint;
}

interface Coin {
  creator: Pubkey;
  vq0: bigint;
  vt0: bigint;
  created: number;
  trades: Trade[];
  buyerCount: number;
  devSold: boolean;
  lastTradeBuy: boolean;
  decided: boolean;
  done: boolean;
}

interface Held {
  opened: number;
  peak: bigint;
  txPaid: bigint;
}

const coins = new Map<Pubkey, Coin>();
const buyersSeen = new Map<Pubkey, Map<Pubkey, bigint>>(); // mint -> buyer -> lamports bought
const held = new Map<Pubkey, Held>();

function readEvents(batch: Batch): void {
  for (const e of batch.events) {
    const mint = e.mint;
    if (e.event === 'CreateEvent') {
      coins.set(mint, {
        creator: e.creator,
        vq0: BigInt(e.virtual_quote_reserves),
        vt0: BigInt(e.virtual_token_reserves),
        created: e.slot,
        trades: [],
        buyerCount: 0,
        devSold: false,
        lastTradeBuy: false,
        decided: false,
        done: false,
      });
      buyersSeen.set(mint, new Map());
    } else if (e.event === 'TradeEvent') {
      const c = coins.get(mint);
      if (c === undefined) continue;
      const sol = BigInt(e.sol_amount);
      c.trades.push({ slot: e.slot, isBuy: e.is_buy, sol });
      c.lastTradeBuy = e.is_buy;
      if (e.is_buy) {
        if (e.user !== c.creator) {
          const m = buyersSeen.get(mint)!;
          if (!m.has(e.user)) c.buyerCount += 1;
          m.set(e.user, (m.get(e.user) ?? 0n) + sol);
        }
      } else if (e.user === c.creator) {
        c.devSold = true;
      }
      const horizon = e.slot - FLOW_WINDOW - 5;
      let cut = 0;
      while (cut < c.trades.length && c.trades[cut]!.slot <= horizon) cut++;
      if (cut > 0) c.trades.splice(0, cut);
    } else {
      const c = coins.get(mint);
      if (c !== undefined) c.done = true;
    }
  }
}

function flowStats(c: Coin, now: number): { net: bigint; bigSell: bigint } {
  let net = 0n;
  let bigSell = 0n;
  for (const tr of c.trades) {
    if (tr.slot <= now - FLOW_WINDOW) continue;
    if (tr.isBuy) net += tr.sol;
    else {
      net -= tr.sol;
      if (tr.sol > bigSell) bigSell = tr.sol;
    }
  }
  return { net, bigSell };
}

await runBot({
  onBatch(state: BotState, batch: Batch): OrderInput[] {
    readEvents(batch);
    const now = batch.slot;
    const tx = state.txFeeLamports();
    const cap = state.hello.caps.max_orders_per_batch;
    const orders: OrderInput[] = [];

    // --- exits first ---
    for (const mint of [...held.keys()]) {
      const h = held.get(mint)!;
      const pos = state.positions.get(mint);
      const curve = state.curves.get(mint);
      if (pos === undefined) {
        let pending = false;
        for (const p of state.pending.values()) if (p.order.mint === mint) pending = true;
        if (!pending) held.delete(mint);
        continue;
      }
      if (curve === undefined || curve.complete) continue;
      const value = sellValue(pos.token_amount, curve.virtual_quote_reserves, curve.virtual_token_reserves) - tx;
      const cost = pos.cost_lamports + h.txPaid;
      if (value > h.peak) h.peak = value;
      const c = coins.get(mint);
      let exitNow = false;
      if (cost > 0n) {
        if (value * BPS >= cost * (BPS + TAKE_PROFIT_BPS)) exitNow = true;
        else if (value * BPS <= cost * (BPS - STOP_LOSS_BPS)) exitNow = true;
        else if (h.peak * BPS >= cost * (BPS + TRAIL_ARM_BPS) && value * BPS <= h.peak * (BPS - TRAIL_BPS)) exitNow = true;
      }
      if (!exitNow && now - h.opened >= MAX_HOLD) exitNow = true;
      if (!exitNow && c !== undefined) {
        if (c.devSold) exitNow = true;
        else for (const tr of c.trades) {
          if (!tr.isBuy && tr.sol >= BIG_SELL_EXIT_SOL) { exitNow = true; break; }
        }
      }
      if (!exitNow || orders.length >= cap) continue;
      orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: SELL_SLIPPAGE_BPS });
      if (c !== undefined) c.done = true;
    }

    // --- entries ---
    let free = state.freeCashLamports();
    let slotsLeft = state.hello.caps.max_open_positions - state.committedPositionCount();
    for (const [mint, c] of coins) {
      if (orders.length >= cap || slotsLeft <= 0) break;
      if (c.decided || c.done) continue;
      const age = now - c.created;
      if (age < MIN_AGE) continue;
      if (age > MAX_AGE) { c.decided = true; continue; }
      if (c.trades.length < MIN_TRADES || c.buyerCount < MIN_BUYERS) continue;
      if (c.devSold || !c.lastTradeBuy) { c.decided = true; continue; }
      const curve = state.curves.get(mint);
      if (curve === undefined || curve.complete) { c.decided = true; continue; }
      const rq = curve.real_quote_reserves;
      if (rq < MIN_REAL_SOL || rq > MAX_REAL_SOL) continue;
      const { net, bigSell } = flowStats(c, now);
      if (net < MIN_NET_SOL || bigSell >= MAX_DUMP_SOL) continue;
      if (c.vt0 <= 0n || c.vq0 <= 0n) { c.decided = true; continue; }
      const runup = (curve.virtual_quote_reserves * c.vt0 * BPS) / (curve.virtual_token_reserves * c.vq0);
      if (runup < BPS + MIN_RUNUP_BPS || runup > BPS + MAX_RUNUP_BPS) continue;
      const maxBuy = state.maxBuyLamports(mint);
      const amount = STAKE < maxBuy ? STAKE : maxBuy;
      if (amount < MIN_BUY || free < amount + tx) continue;
      orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: BUY_SLIPPAGE_BPS });
      c.decided = true;
      held.set(mint, { opened: now, peak: 0n, txPaid: tx });
      free -= amount + tx;
      slotsLeft -= 1;
    }
    return orders;
  },

  onDone(state: BotState): void {
    console.error(`confirm-scalp done: cash=${state.cash} positions=${state.positions.size} coins_seen=${coins.size}`);
  },
});
