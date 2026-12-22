import type { DistrictId } from '../data/districts'
import { levelUnlocks } from '../game/upgrade'

interface Props {
  /** 剛升到的等級 */
  level: number
  districtId: DistrictId
  onClose: () => void
  /** 有值時（剛通關這一區）提供換區選項 */
  onSwitch?: () => void
}

/** 升級時顯示解鎖內容。 */
export default function UpgradeDialog({ level, districtId, onClose, onSwitch }: Props) {
  const groups = levelUnlocks(level, districtId)
  return (
    <div className="dialog-back" onClick={onClose}>
      <div className="dialog upgrade-dialog" role="dialog" aria-modal="true" aria-label="店鋪升級" onClick={(e) => e.stopPropagation()}>
        <h3>🎉 店鋪升到 LV{level}！</h3>
        {groups.length === 0 ? (
          <p className="dim">這一級沒有新的解鎖內容。</p>
        ) : (
          <>
            <p>解鎖內容：</p>
            <ul className="unlock-list">
              {groups.map((g) => (
                <li key={g.label}>
                  <b>{g.label}</b>：{g.items.join('、')}
                </li>
              ))}
            </ul>
          </>
        )}
        {onSwitch && <p>這一區通關了！可以換到其他地區從頭挑戰，或留下來繼續經營（之後隨時可以換區）。</p>}
        <div className="dialog-actions">
          {onSwitch && <button onClick={onSwitch}>換區</button>}
          <button className="st-primary" onClick={onClose}>
            {onSwitch ? '繼續經營' : '知道了'}
          </button>
        </div>
      </div>
    </div>
  )
}
