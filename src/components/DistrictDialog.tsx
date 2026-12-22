import { useState } from 'react'
import { DISTRICT_IDS, DISTRICTS, type DistrictId } from '../data/districts'
import { DAILY_RENT } from '../data/economy'
import { RIVALS } from '../data/honors'
import ConfirmDialog from './ConfirmDialog'

interface Props {
  current: DistrictId
  cleared: readonly DistrictId[]
  /** 新店開張的月份 */
  openMonth: number
  /** 營業中不能換區 */
  busy: boolean
  onSwitch: (target: DistrictId) => void
  onClose: () => void
}

/** 換區：選地區，確認後搬過去。 */
export default function DistrictDialog({ current, cleared, openMonth, busy, onSwitch, onClose }: Props) {
  const [target, setTarget] = useState<DistrictId | null>(null)
  return (
    <>
      <div className="dialog-back" onClick={onClose}>
        <div className="dialog district-dialog" role="dialog" aria-modal="true" aria-label="換區" onClick={(e) => e.stopPropagation()}>
          <h3>🗺️ 換區</h3>
          {busy && <p className="st-warn">營業中不能換區，打烊後再來。</p>}
          <ul className="district-list">
            {DISTRICT_IDS.map((id) => {
              const d = DISTRICTS[id]
              return (
                <li key={id}>
                  <div>
                    <b>{d.icon} {d.name}</b>
                    {cleared.includes(id) && <span className="district-clear">✓ 已通關</span>}
                    <div className="dim">{d.blurb}</div>
                    <div className="dim">每日租金 ${DAILY_RENT[id]}｜對手店「{RIVALS[id].name}」</div>
                  </div>
                  {id === current ? <span className="dim">目前在這裡</span> : <button disabled={busy} onClick={() => setTarget(id)}>搬到這裡</button>}
                </li>
              )
            })}
          </ul>
          <div className="dialog-actions">
            <button onClick={onClose}>留在原地</button>
          </div>
        </div>
      </div>
      {target && (
        <ConfirmDialog
          title={`搬到${DISTRICTS[target].name}`}
          message={`現金、店鋪等級、知名度、口碑、清潔度、設備、道具、素材、員工、自製飲料與營業紀錄都不會帶走。成就、配方冊、通關紀錄保留。新店 ${openMonth} 月 1 日開張，經營期限重新計算。搬家後無法復原（讀取舊存檔除外），確定嗎？`}
          confirmText="確定搬家"
          onCancel={() => setTarget(null)}
          onConfirm={() => onSwitch(target)}
        />
      )}
    </>
  )
}
