import { useState } from 'react'
import { DEFAULT_SHOP_NAME, DEFAULT_TERM, SHOP_NAME_MAX, TERMS, type TermId } from '../data/run'
import { newGame, shopNameError, type GameData } from '../game/run'
import { deleteSlot, fromSave, readSlots } from '../game/save'
import { appStorage } from '../game/storage'
import ConfirmDialog from './ConfirmDialog'
import SlotList from './SlotList'
import './Title.css'

interface Props {
  onStart: (game: GameData) => void
  /** 上一局壞掉（畫面出錯）時顯示的提示 */
  notice?: string
}

export default function TitleScreen({ onStart, notice }: Props) {
  const [name, setName] = useState(DEFAULT_SHOP_NAME)
  const [startMonth, setStartMonth] = useState(() => new Date().getMonth() + 1)
  const [term, setTerm] = useState<TermId>(DEFAULT_TERM)
  const [tick, setTick] = useState(0)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [error, setError] = useState('')

  // tick 變動時重讀（刪除後）
  const { slots, problem } = (void tick, readSlots(appStorage))
  const nameErr = shopNameError(name)

  const start = () => {
    if (nameErr) return
    onStart(newGame({ shopName: name, startMonth, term }, Math.random))
  }

  return (
    <div className="title-page">
      <h1>飲料店經營遊戲</h1>
      {notice && <div className="title-warn">{notice}</div>}
      <div className="title-grid">
        <section className="st-panel">
          <h2>新遊戲</h2>
          <label className="field">
            店名
            <input value={name} maxLength={SHOP_NAME_MAX + 8} onChange={(e) => setName(e.target.value)} />
            {nameErr && <span className="st-warn">{nameErr}</span>}
          </label>
          <label className="field">
            起始月份
            <select value={startMonth} onChange={(e) => setStartMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} 月
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            經營期限
            <div className="terms">
              {TERMS.map((t) => (
                <label key={t.id} className={term === t.id ? 'on' : ''}>
                  <input type="radio" name="term" checked={term === t.id} onChange={() => setTerm(t.id)} />
                  {t.label}
                </label>
              ))}
            </div>
            <small className="dim">
              {term === 'infinite' ? '無限：只有破產才會結束。' : '期限內沒達到 LV5 就算失敗；破產也會結束。'}
            </small>
          </div>
          <button className="st-primary" disabled={!!nameErr} onClick={start}>
            開始經營
          </button>
        </section>

        <section className="st-panel">
          <h2>讀取存檔</h2>
          {problem === 'broken' && <div className="title-warn">存檔資料整份損毀，無法讀取；按「儲存」會重新建立。</div>}
          {problem === 'newer' && <div className="title-warn">存檔來自較新版本的遊戲，這個版本不會讀取或覆蓋它。</div>}
          {error && <div className="title-warn">{error}</div>}
          <SlotList
            slots={slots}
            actions={(v, i) => (
              <>
                {v.kind === 'ok' && <button onClick={() => onStart(fromSave(v.data))}>讀取</button>}
                {v.kind !== 'empty' && <button onClick={() => setDeleting(i)}>刪除</button>}
              </>
            )}
          />
        </section>
      </div>
      {deleting !== null && (
        <ConfirmDialog
          title={`刪除存檔 ${deleting + 1}`}
          message="刪除後無法復原，確定要刪除這個存檔嗎？"
          confirmText="刪除"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const r = deleteSlot(appStorage, deleting)
            setError(r.ok ? '' : r.error)
            setDeleting(null)
            setTick((n) => n + 1)
          }}
        />
      )}
    </div>
  )
}
