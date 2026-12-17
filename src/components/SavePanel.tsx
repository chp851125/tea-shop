import { useState } from 'react'
import { writeSlot, readSlots, type SaveData } from '../game/save'
import { appStorage } from '../game/storage'
import ConfirmDialog from './ConfirmDialog'
import SlotList from './SlotList'

interface Props {
  /** 取得要存的資料（按下「存到此格」當下才組） */
  build: () => SaveData
  onSaved: (index: number) => void
  onClose: () => void
}

export default function SavePanel({ build, onSaved, onClose }: Props) {
  const [tick, setTick] = useState(0)
  const [target, setTarget] = useState<number | null>(null)
  const [error, setError] = useState('')
  const { slots, problem } = (void tick, readSlots(appStorage))

  const doSave = (i: number) => {
    const r = writeSlot(appStorage, i, build())
    setTarget(null)
    if (r.ok) {
      setError('')
      setTick((n) => n + 1)
      onSaved(i)
    } else setError(r.error)
  }

  return (
    <>
    <div className="dialog-back" onClick={onClose}>
      <div className="dialog save-dialog" role="dialog" aria-modal="true" aria-label="儲存遊戲" onClick={(e) => e.stopPropagation()}>
        <h3>儲存遊戲</h3>
        {problem === 'newer' && <div className="title-warn">存檔來自較新版本的遊戲，無法寫入。</div>}
        {error && <div className="title-warn">{error}</div>}
        <SlotList
          slots={slots}
          actions={(v, i) => <button onClick={() => (v.kind === 'empty' ? doSave(i) : setTarget(i))}>存到此格</button>}
        />
        <div className="dialog-actions">
          <button onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>
      {target !== null && (
        <ConfirmDialog
          title={`覆蓋存檔 ${target + 1}`}
          message="這一格已經有存檔，覆蓋後無法復原，確定嗎？"
          confirmText="覆蓋"
          onCancel={() => setTarget(null)}
          onConfirm={() => doSave(target)}
        />
      )}
    </>
  )
}
