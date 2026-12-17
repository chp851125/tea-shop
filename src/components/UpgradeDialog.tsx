import { levelUnlocks } from '../game/upgrade'

interface Props {
  /** 剛升到的等級 */
  level: number
  onClose: () => void
}

/** 升級時顯示解鎖內容。 */
export default function UpgradeDialog({ level, onClose }: Props) {
  const groups = levelUnlocks(level)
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
        <div className="dialog-actions">
          <button className="st-primary" onClick={onClose}>
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
