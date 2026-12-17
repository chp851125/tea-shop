interface Props {
  title: string
  message: string
  confirmText: string
  onConfirm: () => void
  onCancel: () => void
}

/** 簡單的確認視窗。 */
export default function ConfirmDialog({ title, message, confirmText, onConfirm, onCancel }: Props) {
  return (
    <div className="dialog-back" onClick={onCancel}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="dialog-actions">
          <button onClick={onCancel}>取消</button>
          <button className="danger" onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
