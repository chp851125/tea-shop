import { TREND_DAYS } from '../data/levels'
import { drinkSales, trend, type DayRecord, type LevelProgress, type TrendPoint } from '../game/report'
import { ProgressBars } from './DailyReport'
import './DailyReport.css'
import './StatsPage.css'

const W = 520
const H = 160
const PAD = { l: 44, r: 12, t: 10, b: 22 }

/** 簡單折線圖。values 的 null 代表斷線。 */
function LineChart({ points, pick, max, color, fmt }: {
  points: TrendPoint[]
  pick: (p: TrendPoint) => number | null
  max: number
  color: string
  fmt: (n: number) => string
}) {
  const n = points.length
  const x = (i: number) => PAD.l + (n <= 1 ? (W - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (W - PAD.l - PAD.r))
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b)
  const segs: string[] = []
  let cur = ''
  points.forEach((p, i) => {
    const v = pick(p)
    if (v === null) {
      if (cur) segs.push(cur)
      cur = ''
    } else cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
  })
  if (cur) segs.push(cur)
  const labelStep = Math.max(1, Math.ceil(n / 6))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sp-chart" role="img">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} stroke="#eadfce" />
          <text x={PAD.l - 6} y={y(max * f) + 4} textAnchor="end" fontSize="10" fill="#8a7f74">{fmt(max * f)}</text>
        </g>
      ))}
      {segs.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth="2" />)}
      {points.map((p, i) => {
        const v = pick(p)
        return v === null ? null : (
          <circle key={p.dayIndex} cx={x(i)} cy={y(v)} r="3" fill={color}>
            <title>{`${p.label}：${fmt(v)}`}</title>
          </circle>
        )
      })}
      {points.map((p, i) => i % labelStep === 0 && (
        <text key={p.dayIndex} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#8a7f74">{p.label}</text>
      ))}
    </svg>
  )
}

/** 向上取到好看的刻度。 */
function niceMax(v: number): number {
  if (v <= 0) return 100
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  return Math.ceil(v / p) * p
}

interface Props {
  history: readonly DayRecord[]
  level: number
  progress: LevelProgress
}

export default function StatsPage({ history, level, progress }: Props) {
  const pts = trend(history)
  const sales = drinkSales(history)
  const maxCups = Math.max(1, ...sales.map((s) => s.cups))
  const total = history.reduce((a, r) => ({ cups: a.cups + r.cups, revenue: a.revenue + r.revenue, profit: a.profit + r.profit, net: a.net + r.net }), { cups: 0, revenue: 0, profit: 0, net: 0 })
  return (
    <div className="stats-page">
      <h1>統計</h1>
      {history.length === 0 ? (
        <p className="dim">還沒有營業紀錄。打烊後這裡會出現趨勢與銷量。</p>
      ) : (
        <>
          <div className="sp-total">
            共營業 <b>{history.length}</b> 天｜累計賣出 <b>{total.cups}</b> 杯｜累計營收 <b>${total.revenue.toLocaleString('en-US')}</b>｜累計毛利 <b>${total.profit.toLocaleString('en-US')}</b>｜累計淨利 <b>${total.net.toLocaleString('en-US')}</b>
          </div>
          <div className="sp-charts">
            <section>
              <h3>近 {TREND_DAYS} 天營收</h3>
              <LineChart points={pts} pick={(p) => p.revenue} max={niceMax(Math.max(...pts.map((p) => p.revenue)))} color="#d98c3f" fmt={(n) => `$${Math.round(n)}`} />
            </section>
            <section>
              <h3>近 {TREND_DAYS} 天平均評價</h3>
              <LineChart points={pts} pick={(p) => p.averageScore} max={10} color="#3b8f5a" fmt={(n) => n.toFixed(1)} />
            </section>
          </div>
          <section>
            <h3>近 {TREND_DAYS} 天各飲料銷量</h3>
            <table className="pl-table sp-table">
              <thead>
                <tr><th>飲料</th><th>銷量</th><th></th><th>營收</th><th>平均評價</th></tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.drinkId}>
                    <td>{s.name}</td>
                    <td>{s.cups} 杯</td>
                    <td className="sp-bar"><i style={{ width: `${(s.cups / maxCups) * 100}%` }} /></td>
                    <td>${s.revenue.toLocaleString('en-US')}</td>
                    <td>{s.averageScore.toFixed(1)}</td>
                  </tr>
                ))}
                {sales.length === 0 && <tr><td colSpan={5} className="dim">這段期間沒有賣出飲料。</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
      <section>
        <h3>升級目標{progress.nextLevel !== null ? `：LV${level} → LV${progress.nextLevel}` : ''}</h3>
        <ProgressBars progress={progress} />
      </section>
    </div>
  )
}
