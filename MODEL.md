# Token Radar model (radar-2)

The board ranks every pre-token protocol in the sealed DefiLlama snapshot (758 protocols,
`as_of` 2026-11-14) by an implied value that follows only from the snapshot's own figures. No
protocol name is special-cased; the same function scores every row.

## Coverage

- **Watchlist (40):** every protocol with TVL at or above the snapshot's $50,000,000 floor that
  records no token (no market cap, no CoinGecko id, no symbol), is not a versioned pool, and is not
  a wrapped, staked or bridged product. The watchlist is the floor, never the ceiling.
- **Early radar (186):** every other rankable pre-token protocol below the floor, by TVL. A
  protocol is rankable when it records no token, its category is not `CEX`, and its name does not
  end in a version marker (`V2`, `v2`, `2.0` and the like).
- **Live token (24):** the largest live-token protocols by market cap, set aside from the ranking
  and shown with the market's own values.

The board carries 226 rows in total, ranked by implied value, strongest first.

## The formula

```
multiple = category multiple (calibrated, see below), clamped to [0.03, 2.0]
growth   = clamp(change_7d, -60, 120) per cent
implied  = round( tvl_usd x multiple x (1 + growth / 100 x 0.5)
                  x (0.6 + min(age_days, 1095) / 1095 x 0.4) )
```

- `age_days` is the time from the protocol's first listing (`listed_at`) to the snapshot date; a
  protocol with no listing date uses 365 days. Age is the best record of how long a protocol has
  run with no token.
- The result is at least $1. Rows are sorted by implied value, ties broken by slug, so the same
  input always writes the same board.

## Calibration: where the multiples come from

A category's multiple is the median market-cap / TVL of that category's live-token protocols in
the snapshot, counting only live protocols at or above the $50M watchlist floor, so a token with a
few million of TVL cannot set a category's multiple. That median is shrunk toward the global
median with a prior weight of 3 live protocols, so a thin category does not swing on a single
outlier. Categories with no live protocol at or above the floor take the global median.

On this snapshot the global median is **0.082x** across 52 live protocols at or above the floor.
The strongest calibrated multiples are:

| Category | Live names | Median mcap / TVL | Multiple used |
|---|---:|---:|---:|
| Dexs | 1 | 3.18 | 0.86 |
| Privacy | 3 | 0.97 | 0.53 |
| Lending | 4 | 0.59 | 0.37 |
| Canonical Bridge | 5 | 0.35 | 0.25 |
| Liquid Restaking | 1 | 0.35 | 0.15 |
| Basis Trading | 3 | 0.20 | 0.14 |
| RWA | 4 | 0.18 | 0.14 |
| Yield | 3 | 0.17 | 0.13 |

The full table is in the dashboard's model panel and in `board.json`'s calibration block.

## Why this beats a flat multiple

A flat multiple (say 0.25x TVL for everything) says a lending protocol and a DEX are worth the
same per dollar of TVL. The market disagrees: on this snapshot, live DEXs trade near 0.86x TVL
after shrinkage while live liquid-staking tokens trade near 0.05x. Calibrating per category from
the snapshot's own live protocols keeps the ranking honest to what the market already pays, and
the shrinkage plus the floor keep one outlier from moving a whole category.

## Farm plans

Each row carries six steps: a fresh wallet, the category's action (lending supplies, DEXs provide
liquidity, bridges bridge, and so on), one qualifying action a week, a hold of 30–60 days by the
protocol's age, claiming only from the protocol's own page, and a farm log. Capital scales with
the protocol's TVL ($50–$250). Every step states its cost and its time. The plan is derived from
the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.

## What the model does not do

It does not predict a token launch, a price, or an airdrop. It ranks protocols by an implied
value under stated assumptions so a farmer can decide where to spend time first. Implied value
is a model, not a promise.
