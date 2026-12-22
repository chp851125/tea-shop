import { DISTRICTS, type DistrictId } from '../data/districts'
import { achievementCounts, stampText, type HonorState } from '../game/honors'
import { retrospective } from '../game/grand'
import type { DayRecord } from '../game/report'
import './GrandContest.css'

interface Props {
  shopName: string
  cleared: readonly DistrictId[]
  honors: HonorState
  history: readonly DayRecord[]
  bookSize: number
  onContinue: () => void
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

/** 破關結局與本輪回顧。 */
export default function GrandEnding({ shopName, cleared, honors, history, bookSize, onContinue }: Props) {
  const r = retrospective(honors, history)
  const counts = achievementCounts(honors)
  return (
    <div className="title-page end-screen grand-ending">
      <h1>🏆 {shopName}，全城第一</h1>
      <p>評審放下杯子，全場安靜了一秒，然後是掌聲。</p>
      <p>蘭姨笑著說早就看好你；阿哲嚷著要拜師；程經理默默抄下了你的招牌；火伯拍拍你的肩：「夠味。」</p>
      <p>從一間小店開始，{cleared.map((d) => DISTRICTS[d].name).join('、')}的街坊都記住了這個名字。</p>
      <h2>本輪回顧</h2>
      <div className="st-panel end-stats">
        <div>營業天數 <b>{r.days}</b> 天</div>
        <div>累計賣出 <b>{r.cups.toLocaleString('en-US')}</b> 杯</div>
        <div>累計營收 <b>{money(r.revenue)}</b></div>
        <div>月排行第一 <b>{r.rankFirst}</b> 次（最長連霸 {honors.bestStreak} 個月）</div>
        <div>比賽與年度獎得獎 <b>{r.awards}</b> 次</div>
        <div>創意獎飲料 <b>{honors.creativeDrinks.length}</b> 杯</div>
        <div>配方冊 <b>{bookSize}</b> 組</div>
        <div>成就 <b>{counts.done}</b> / {counts.open}</div>
        {honors.grand?.firstWin && <div>大賽挑戰 <b>{honors.grand.attempts}</b> 次，首次奪冠 {stampText(honors.grand.firstWin)}</div>}
      </div>
      <p className="dim">故事還沒結束，小店照常營業。記得按「儲存」保留冠軍紀錄。</p>
      <button className="st-primary" onClick={onContinue}>繼續經營</button>
    </div>
  )
}
