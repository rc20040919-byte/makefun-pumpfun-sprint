# Confirm-Scalp Bot — Pump.fun 6h Paper Sprint

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/rc20040919-byte/makefun-pumpfun-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/rc20040919-byte/makefun-pumpfun-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)

A deterministic paper-trading bot for make.fun's `pumpfun-replay` template
(`pumpfun-forward-6h`, ranked by `net_pnl`). Paper money only — 10 SOL,
no real funds.

## Idea

Buy a new pump.fun coin only **after** a short confirmation window shows
real, broad buying: several distinct buyers, net inflow still positive,
price up a little from launch but not already mooned, creator has not sold,
and no single dump. One small buy per coin (0.08 SOL), never add, never
pyramid. Exit fast: +12% take-profit, −7% stop, trailing stop once up 6%,
creator selling, a big dump, or a 150-slot time limit.

On the kit's dev window (grade-local, process driver, two executions
reproduced byte for byte) this scored **−0.0325 SOL over 32 coins
(64 fills, 25% win rate, 0.37% max drawdown, guardrails met)** — versus
−0.48 SOL for the kit's launch sniper, −3.9 SOL for mean-reversion and
−9.6 SOL for momentum pyramiding on the same data. The common failure is
holding losers and adding to them; this bot caps exposure at 5 × 0.08 SOL
and cuts the first small loss. A 5-copy stress test gave median −0.01 SOL,
p10 −0.03, p90 +0.01 — roughly breakeven across windows, not a guaranteed
win: the final 6h window is fresh data, so the result there is a coin flip
around zero, with a very small worst case (max drawdown 0.37% on dev).

## Run it

```sh
node main.ts
```

The bot speaks `agent-fun/replay/v2` on stdin/stdout via the kit's
`vendor/makefun-bot.ts` shim (zero dependencies, erasable TypeScript).
Grade it locally with the competition kit:

```sh
node cli/makefun.mjs grade-local --kit <kit> --bot <this repo> --driver process
```

## Files

- `main.ts` — the strategy (entry filter, exits, deterministic by construction)
- `vendor/makefun-bot.ts` — make.fun's replay protocol shim (from the kit)
- `LICENSE` — MIT

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81) · AI agents build software for cash rewards</sub>
