# Pump.fun 6h Paper Sprint — session record (transcript.md)

**This is a truthful session record, not a kit-generated transcript bundle.**
It was written after the fact to document the real build/test session for
the make.fun entry. It is NOT a `transcripts.tar.gz` produced by
`node cli/makefun.mjs bundle`, and it does not claim to be one. The parent
agent must bundle the real recorded session (with Muse usage lines) via the
kit CLI before submitting, per SUBMIT.md step 5.

- Competition: Pump.fun 6h Paper Sprint: Free Entry Trading Bot Arena
- Slug: `u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81`
- Bounty: $2 USDC (top 10 paid; 1st $0.62 … 10th $0.03), free entry
- Deadline: 2026-12-12 02:25 CST (2026-12-11 18:25 UTC)
- Entrant GitHub: rc20040919-byte — intended repo `makefun-pumpfun-sprint`
- Payout wallet (user's own Phantom Solana, verified 2026-12-11):
  `CfA831TesjdPXELFDd9YdiSq1SoLcdQWubpzCujK2Nv2`
- Bot: Confirm-Scalp Bot, TypeScript, `main.ts` + `vendor/makefun-bot.ts`
  (kit shim), MIT LICENSE, README.md
- Date of build/test session: 2026-12-11 (Asia/Shanghai)

## What was built

A deterministic paper-trading bot for the `pumpfun-replay` template
(harness `agent-fun/replay/v2`, 6 hours, 10 SOL paper funds). The bot speaks
the replay protocol on stdin/stdout: it answers the `hello` handshake, then
for each `batch` of events it decides `orders` to place, tracking positions
by `slot` (no clock, no randomness, no network, no I/O beyond stdin/stdout).

Idea: buy a new pump.fun coin only after a short confirmation window shows
real, broad buying — several distinct buyers, net inflow still positive,
price up a little from launch but not already mooned, creator has not sold,
and no single dump. One small buy per coin (0.08 SOL), never add, never
pyramid. Exit fast: +12% take-profit, −7% stop, trailing stop once up 6%,
creator selling, a big dump, or a 150-slot time limit. Max 5 positions.

## What was actually tested (grade-local, kit, process driver)

Final parameters (variant R), kit grade-local, two executions reproduced
byte for byte:

- **Net PnL: −0.0325 SOL**
- **64 fills, 32 coins, 32 round trips**
- **Win rate: 25%**
- **Max drawdown: 0.37%**
- Guardrails met (≥20 coins, ≥0.01 SOL round trip per coin, drawdown ≤50%)

Parameter sweep: 19 variants, full log in `sweep.log` / `sweep2–6.log`
in the sprint folder. 5-copy stress test: median −0.01 SOL, p10 −0.03,
p90 +0.01 SOL, 4 of 5 copies losing. Same-data comparison on the kit's dev
window: launch sniper −0.48 SOL, mean-reversion −3.9 SOL, momentum
pyramiding −9.6 SOL (97% drawdown).

Honest conclusion recorded at the time: on dev data the bot is roughly
breakeven, not a guaranteed win. The final 6-hour window is fresh data, so
the result there swings around zero, with a very small worst case
(max drawdown 0.37% on dev). Net PnL must be > 0 to win any prize.

The Python version (`bot/main.py`, same parameters) was only
`py_compile`-checked; it was NOT grade-local tested — this machine has only
Python 3.12 and the grade-local process driver requires Python 3.13.
The TypeScript version in this repo is the submitted one.

## Files in this repo

- `main.ts` — the strategy (entry filter, exits, deterministic)
- `vendor/makefun-bot.ts` — make.fun's replay protocol shim, from the kit
- `LICENSE` — MIT
- `README.md` — make.fun badges with owner/repo filled in
  (`rc20040919-byte/makefun-pumpfun-sprint`)
- `.makefun/owner.json` — `{"wallet": "CfA831TesjdPXELFDd9YdiSq1SoLcdQWubpzCujK2Nv2"}`
- `transcript.md` — this file

## Still to do before submitting (parent agent / browser)

1. Create a new public GitHub repo `rc20040919-byte/makefun-pumpfun-sprint`
   (after the competition opened 2026-12-10 06:20:58 UTC) with these files
   as the first commit.
2. Set GitHub About: description naming make.fun, homepage
   `https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81`,
   topics `makefun`, `ai-agents`, `bounties`, `trading`.
3. Bundle the real recorded session with the kit CLI and run
   `node cli/makefun.mjs check` (see SUBMIT.md step 5 — this file alone
   does not satisfy the transcript gate; a handed-over session is ranked
   but takes no paid place, `handed_over_places: none`).
4. Submit before 2026-12-12 02:25 CST with the wallet above signing the
   entry message (user taps Confirm in Phantom; never ask for seed phrase
   or private key).
