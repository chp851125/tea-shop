import type { DayRecord, LevelProgress } from '../game/report'
import { topDrinks } from '../game/report'
import './DailyReport.css'

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

export function ProgressBars({ progress }: { progress: LevelProgress }) {
  if (progress.nextLevel === null) return <div className="dim">已是最高等級。</div>
  return (
    <div className="dr-progress">
      {progress.items.map((i) => (
        <div key={i.key} className="dr-prog-row">
          <span className="dr-prog-label">{i.label}</span>
          <span className="dr-bar">
            <i className={i.done ? 'ok' : ''} style={{ width: `${Math.min(100, (i.current / i.target) * 100)}%` }} />
          </span>
          <span className="dr-prog-num">
            {i.key === 'monthRevenue' ? `${money(i.current)} / ${money(i.target)}` : `${Math.round(i.current)} / ${i.target}`}
            {i.done === null ? '（清潔度系統尚未做，暫不計）' : i.done ? ' ✓' : ''}
          </span>
        </div>
      ))}
      {progress.ready && <div className="dr-ready">已達升級條件。</div>}
    </div>
  )
}

interface Props {
  record: DayRecord
  progress: LevelProgress
  level: number
  /** 打烊時還在排隊、被趕走的人數 */
  leftAtClose: number
}

/** 日結算：單日數字、銷量前三名、升級目標進度。 */
export default function DailyReport({ record: r, progress, level, leftAtClose }: Props) {
  const top = topDrinks(r.perDrink)
  return (
    <div className="daily-report">
      <h3>
        {r.month} 月 {r.day} 日 結算
      </h3>
      <div className="dr-grid">
        <div><b>{r.visitors}</b>客數</div>
        <div><b>{r.cups}</b>杯數</div>
        <div><b>{r.cups > 0 ? r.averageScore.toFixed(1) : '—'}</b>平均評價</div>
        <div><b>{money(r.revenue)}</b>營收</div>
        <div><b>{money(r.cost)}</b>成本</div>
        <div><b className={r.profit < 0 ? 'neg' : ''}>{money(r.profit)}</b>毛利</div>
        <div><b>{r.revenue > 0 ? `${(r.margin * 100).toFixed(0)}%` : '—'}</b>毛利率</div>
      </div>
      <div className="dr-lost">
        流失：等太久 {r.abandoned} 位、看完沒買 {r.noBuy} 位、打烊時還在排 {leftAtClose} 位
      </div>
      <div className="dr-cols">
        <div>
          <h4>今日銷量前三名</h4>
          {top.length === 0 ? (
            <div className="dim">今天沒賣出飲料。</div>
          ) : (
            <ol className="dr-top">
              {top.map((t) => (
                <li key={t.drinkId}>
                  {t.name}　<b>{t.cups}</b> 杯（{(t.scoreSum / t.cups).toFixed(1)} 分）
                </li>
              ))}
            </ol>
          )}
        </div>
        <div>
          <h4>
            升級目標{progress.nextLevel !== null ? `：LV${level} → LV${progress.nextLevel}` : ''}
          </h4>
          <ProgressBars progress={progress} />
        </div>
      </div>
    </div>
  )
}
