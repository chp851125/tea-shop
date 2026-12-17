// 讀 tmp_out/<label>_<strategy>.json（由 src/sim/balance.sim.test.ts 產生），印出平衡報告。
// 用法：node scripts/balance-report.mjs tmp_out/base
import { readFileSync } from 'node:fs'

const prefix = process.argv[2] ?? 'tmp_out/run'
const names = { chaos: '亂玩', normal: '普通', optimal: '最佳化' }
const pct = (v) => `${Math.round(v * 100)}%`
const num = (v) => (v == null || Number.isNaN(v) ? '—' : String(v))
for (const id of ['chaos', 'normal', 'optimal']) {
  let data
  try {
    data = JSON.parse(readFileSync(`${prefix}_${id}.json`, 'utf8'))
  } catch {
    continue
  }
  const s = data.summary
  console.log(`\n== ${names[id]}（${s.games} 局）==`)
  console.log(`破產率 ${pct(s.bankruptRate)}｜到 LV5 ${pct(s.reachedRate)}｜一年內到 LV5 ${pct(s.withinYearRate)}｜平均結束現金 ${Math.round(s.avgCash)}｜單日最高杯數(平均) ${Math.round(s.avgPeakCups)}｜平均每杯售價 ${s.avgPrice.toFixed(1)}`)
  for (const lv of [2, 3, 4, 5]) {
    const l = s.levels[lv]
    console.log(`  LV${lv}：${pct(l.rate)} 達成｜天數 p25 ${num(l.p25)} / 中位 ${num(l.median)} / p75 ${num(l.p75)}`)
  }
  console.log(`單一杯占整局毛利（平均）${pct(s.avgTopShare)}｜最賺那杯出現在 ${pct(s.topDrinkAdoption)} 的局`)
  console.log('最賺 10 杯（跨局合計毛利）：')
  s.top10.forEach((d, i) => console.log(`  ${i + 1}. ${d.name}  毛利 ${Math.round(d.profit)}  ${d.cups} 杯  出現在 ${d.games} 局`))
  const fin = data.results.filter((r) => !r.reachedMax && !r.bankrupt)
  if (fin.length > 0) {
    const a = (k) => Math.round(fin.reduce((x, r) => x + r.final[k], 0) / fin.length)
    console.log(`  （未達 LV5 也未破產 ${fin.length} 局的結束狀態平均：LV ${a('level')}、知名度 ${a('fame')}、口碑 ${a('reputation')}、清潔度 ${a('cleanliness')}）`)
  }
}
