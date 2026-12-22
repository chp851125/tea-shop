import type { TastingOutcome } from '../game/tasting'
import Portrait from './Portrait'

interface Props {
  outcome?: TastingOutcome
  /** 這次試喝是否剛發現新的經典配方 */
  newlyFound: boolean
  onTaste: () => void
}

export default function TastingPanel({ outcome, newlyFound, onTaste }: Props) {
  return (
    <div className="tasting">
      <button className="taste-btn" onClick={onTaste}>
        再請 4 位試喝（免費、不限次數）
      </button>
      {outcome?.classic && (
        <div className="taste-classic">
          {newlyFound ? '發現經典配方：' : '這是已記錄的經典配方：'}
          <strong>{outcome.classic.name}</strong>
          {newlyFound && '，已收進配方冊'}
        </div>
      )}
      {outcome?.entries.map((e) => (
        <div key={e.segmentId} className="taster">
          <Portrait segmentId={e.segmentId} name={e.name} size={60} />
          <div className="taster-body">
            <div className="taster-head">
              <span>{e.name}</span>
              <span className="taster-score">{e.result.score} 分</span>
            </div>
            <div className="taster-sub">
              口味 {e.result.taste.toFixed(1)}・搭配 {e.result.pairing.toFixed(1)}
            </div>
            <div className="taster-comment">「{e.comment}」</div>
          </div>
        </div>
      ))}
      {!outcome && <p className="muted">按下試喝，會隨機請 4 位不同客群給評分與評語。試喝只看口味與搭配，不計天氣、溫度與價格。</p>}
    </div>
  )
}
