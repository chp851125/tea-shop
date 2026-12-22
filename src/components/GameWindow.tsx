import { useEffect, type ReactNode } from 'react'

interface Props {
  title: string
  /** 關著時仍保持掛載（保留內部狀態） */
  open: boolean
  onClose: () => void
  children: ReactNode
}

/** 蓋在營業畫面上的遊戲視窗；按 ✕ 或 Esc 回到營業畫面。 */
export default function GameWindow({ title, open, onClose, children }: Props) {
  useEffect(() => {
    if (!open) return
    // 有確認視窗時，Esc 不關遊戲視窗
    const h = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.dialog-back') && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  return (
    <section className="gwin" hidden={!open} aria-label={title}>
      <header className="gwin-head">
        <h2>{title}</h2>
        <button onClick={onClose}>回營業 ✕</button>
      </header>
      <div className="gwin-body">{children}</div>
    </section>
  )
}
