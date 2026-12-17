#!/bin/sh
# 三種打法各跑 N 局（平行），結果寫到 tmp_out/<label>_<strategy>.json，最後印報告。
# 用法：sh scripts/balance-run.sh <label> [局數] [最多天數]
label=${1:-run}
games=${2:-100}
days=${3:-540}
mkdir -p tmp_out
for s in chaos normal optimal; do
  VITE_BALANCE=$s VITE_BALANCE_GAMES=$games VITE_BALANCE_DAYS=$days VITE_BALANCE_OUT=tmp_out/${label}_$s.json npx vitest run src/sim/balance.sim.test.ts >tmp_out/${label}_$s.log 2>&1 &
done
wait
node scripts/balance-report.mjs tmp_out/$label
