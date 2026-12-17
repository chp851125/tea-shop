import { TERMS } from '../data/run'
import type { DayRecord } from '../game/report'
import type { EndReason, RunConfig } from '../game/run'

interface Props {
  reason: EndReason
  config: RunConfig
  level: number
  cash: number
  history: readonly DayRecord[]
  onTitle: () => void
}

export default function EndScreen({ reason, config, level, cash, history, onTitle }: Props) {
  const revenue = history.reduce((a, r) => a + r.revenue, 0)
  const cups = history.reduce((a, r) => a + r.cups, 0)
  const term = TERMS.find((t) => t.id === config.term)?.label ?? ''
  return (
    <div className="title-page end-screen">
      <h1>{reason === 'bankrupt' ? '💸 小店倒閉了' : '⏰ 經營期限到了'}</h1>
      <p>
        {reason === 'bankrupt'
          ? `「${config.shopName}」資金週轉不靈，連續欠款太久，只好結束營業。`
          : `「${config.shopName}」在 ${term} 的期限內沒能升到 LV5。`}
      </p>
      <div className="st-panel end-stats">
        <div>營業天數 <b>{history.length}</b> 天</div>
        <div>最高店鋪等級 <b>LV{level}</b></div>
        <div>累計賣出 <b>{cups}</b> 杯</div>
        <div>累計營收 <b>${Math.round(revenue)}</b></div>
        <div>結束時現金 <b>${Math.round(cash)}</b></div>
      </div>
      <p className="dim">想重來可以回標題開新遊戲，或讀取之前的存檔。</p>
      <button className="st-primary" onClick={onTitle}>回到標題</button>
    </div>
  )
}
