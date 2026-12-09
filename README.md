# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/picaizi/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/picaizi/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks pre-token DeFi protocols by implied value from a sealed DefiLlama snapshot, with a farm plan for each protocol.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Node 22.18 or later, standard library only, no install and no network. The program reads the snapshot, scores every pre-token protocol with the model in `lib/model.ts`, writes the ranked board to `out/board.json`, the dashboard's dataset to `out/data.js`, copies `dashboard/` and `screenshots/` into `out/`, and writes `out/dossier.json`. Open `out/dashboard/index.html` in a browser to see the board.

The model (radar-2) is documented in [MODEL.md](MODEL.md): each category's multiple is the median market-cap / TVL of that category's live-token protocols in the snapshot, shrunk toward the global median, then multiplied by growth and maturity factors. The dashboard's model sandbox re-ranks the board live when its weights change.

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
