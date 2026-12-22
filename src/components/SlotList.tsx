import type { SlotView } from '../game/save'
import { TERMS } from '../data/run'
import { DISTRICTS } from '../data/districts'

/** 存檔格的一行摘要。 */
export function describeSlot(v: SlotView): string {
  if (v.kind === 'empty') return '（空）'
  if (v.kind === 'broken') return '⚠ 存檔資料損毀，無法讀取（可刪除）'
  const d = v.data
  const term = TERMS.find((t) => t.id === d.config.term)?.label ?? ''
  return `${d.config.shopName}｜${DISTRICTS[d.districtId].name}｜${d.month} 月 ${d.date.day} 日｜LV${d.level}｜現金 $${Math.round(d.wallet.cash)}｜第 ${d.history.length} 天｜期限：${term}`
}

export function formatTime(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

interface Props {
  slots: SlotView[]
  /** 每格右側的按鈕（讀取、存到此格…）；回傳 null 代表這格沒有該按鈕 */
  actions: (v: SlotView, index: number) => React.ReactNode
}

export default function SlotList({ slots, actions }: Props) {
  return (
    <ol className="slot-list">
      {slots.map((v, i) => (
        <li key={i} className={`slot ${v.kind}`}>
          <span className="slot-no">{i + 1}</span>
          <span className="slot-info">
            {describeSlot(v)}
            {v.kind === 'ok' && <small>存檔時間 {formatTime(v.data.savedAt)}</small>}
          </span>
          <span className="slot-actions">{actions(v, i)}</span>
        </li>
      ))}
    </ol>
  )
}
