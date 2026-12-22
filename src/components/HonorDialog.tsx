import type { DistrictId } from '../data/districts'
import { ANNUAL_NAMES, CONTESTS, RIVALS } from '../data/honors'
import { rewardText, type HonorReport } from '../game/honors'

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

function nameOf(id: string, kind: 'contest' | 'annual'): string {
  if (kind === 'contest') {
    const c = CONTESTS.find((x) => x.id === id)
    return c ? `${c.icon} ${c.name}` : id
  }
  const a = ANNUAL_NAMES[id as keyof typeof ANNUAL_NAMES]
  return a ? `${a.icon} ${a.name}` : id
}

/** 月底結算：本月排行、比賽與年度獎的結果。 */
export default function HonorDialog({ districtId, report, onClose }: { districtId: DistrictId; report: HonorReport; onClose: () => void }) {
  const rival = RIVALS[districtId]
  return (
    <div className="dialog-back" onClick={onClose}>
      <div className="dialog honor-dialog" role="dialog" aria-modal="true" aria-label="月結算" onClick={(e) => e.stopPropagation()}>
        <h3>🏆 {report.month} 月結算</h3>
        {report.boards.map((b) => (
          <div key={b.monthIndex} className="hd-board">
            <b>月排行：{b.rank === 1 ? '🥇 第 1 名' : '🥈 第 2 名'}</b>
            <div>
              你 {money(b.player.revenue)}（{b.player.cups} 杯、{b.player.avg.toFixed(1)} 分）　對手「{rival.name}」{money(b.rival.revenue)}（{b.rival.cups} 杯、{b.rival.avg.toFixed(1)} 分）
            </div>
          </div>
        ))}
        {report.results.map((r, i) => (
          <div key={i} className="hd-result">
            <b>{nameOf(r.id, r.kind)}（第 {r.year} 年）：{r.won ? '🏅 得獎' : '未得獎'}</b>
            <div>{r.note}</div>
          </div>
        ))}
        {report.absent.map((t, i) => (
          <div key={i} className="dim hd-absent">{t}</div>
        ))}
        {(report.reward.cash !== 0 || report.reward.fame !== 0 || report.reward.rep !== 0) && <p>獎勵已入帳：{rewardText(report.reward)}</p>}
        <div className="dialog-actions">
          <button className="st-primary" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  )
}
