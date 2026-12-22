import { useEffect, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { artUrl } from '../art/paths'
import { drinkLook } from '../game/drinkLook'
import type { MixState } from '../game/mixing'

// 美術載入狀態：同一張圖只載一次；缺圖（404）就一直維持 'missing'，畫面用色塊佔位。
type Status = 'loading' | 'ok' | 'missing'
const status = new Map<string, Status>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function load(path: string) {
  if (status.has(path)) return
  status.set(path, 'loading')
  const img = new Image()
  img.onload = () => {
    status.set(path, 'ok')
    emit()
  }
  img.onerror = () => {
    status.set(path, 'missing')
    emit()
  }
  img.src = artUrl(path)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** 這張圖是否已載入成功（缺圖永遠是 false）。 */
export function useArtOk(path: string | undefined): boolean {
  useEffect(() => {
    if (path) load(path)
  }, [path])
  return useSyncExternalStore(subscribe, () => (path ? status.get(path) === 'ok' : false))
}

interface ArtProps {
  path: string
  alt?: string
  className?: string
  style?: CSSProperties
  /** 缺圖時顯示的佔位 */
  fallback?: ReactNode
}

/** 顯示美術圖；缺圖或載入中顯示 fallback。 */
export function Art({ path, alt = '', className, style, fallback = null }: ArtProps) {
  const ok = useArtOk(path)
  if (!ok) return <>{fallback}</>
  return <img className={className} style={style} src={artUrl(path)} alt={alt} draggable={false} />
}

/** 材料／茶底圖示；缺圖時用傳入的色塊。 */
export function IngredientIcon({ id, size, fallback }: { id: string; size: number; fallback: ReactNode }) {
  return <Art path={`ingredients/${id}`} className="ing-icon" style={{ width: size, height: size }} fallback={fallback} />
}

/** 介面圖示（ui/）。缺圖時不顯示。 */
export function UiIcon({ id, size = 18 }: { id: string; size?: number }) {
  return <Art path={`ui/${id}`} className="ui-icon" style={{ width: size, height: size }} />
}

/** 飲料：杯子 + 液體顏色 + 杯底配料疊出來；缺杯子圖時回傳 fallback。 */
export function DrinkCup({ mix, width = 120, fallback = null }: { mix: MixState; width?: number; fallback?: ReactNode }) {
  const look = drinkLook(mix)
  const cupPath = `cups/${look.cup}`
  const ok = useArtOk(cupPath)
  if (!ok) return <>{fallback}</>
  const url = artUrl(cupPath)
  const hot = look.cup === 'hot' // 熱飲是紙杯，看不到液體
  return (
    <div className="drink-cup" style={{ width, height: width * 1.25 }} aria-hidden>
      <img className="dc-cup" src={url} alt="" draggable={false} />
      {!hot && (
        <div
          className="dc-liquid"
          style={{
            background: look.liquid,
            WebkitMaskImage: `url(${url})`,
            maskImage: `url(${url})`,
            clipPath: `inset(${(1 - look.fill) * 100}% 0 0 0)`,
          }}
        />
      )}
      {!hot && look.foam && <div className="dc-foam" style={{ top: `${(1 - look.fill) * 100 - 2}%` }} />}
      {!hot &&
        look.toppings.map((t, i) => (
          <Art key={t + i} path={`toppings/${t}`} className="dc-topping" style={{ bottom: `${9 + i * 7}%`, zIndex: 10 - i }} />
        ))}
    </div>
  )
}
