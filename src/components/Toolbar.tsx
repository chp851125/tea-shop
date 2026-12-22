import { Art } from './Art'

export interface ToolItem<P extends string> {
  page: P
  label: string
  /** 圖示的美術路徑 */
  art: string
  badge?: number | string
}

export default function Toolbar<P extends string>({ items, current, onSelect }: { items: ToolItem<P>[]; current: P; onSelect: (page: P) => void }) {
  return (
    <nav className="toolbar">
      {items.map((t) => (
        <button key={t.page} className={current === t.page ? 'tool on' : 'tool'} onClick={() => onSelect(t.page)}>
          <Art path={t.art} className="tool-icon" />
          <span>{t.label}</span>
          {t.badge !== undefined && t.badge !== 0 && <em>{t.badge}</em>}
        </button>
      ))}
    </nav>
  )
}
