import { Art } from './Art'

/** 客人頭像：用客群立繪裁上半身；缺圖時顯示名字第一個字。 */
export default function Portrait({ segmentId, name, size = 52 }: { segmentId: string; name: string; size?: number }) {
  return (
    <span className="portrait" style={{ width: size, height: size }} aria-hidden>
      <Art path={`customers/${segmentId}`} className="portrait-img" fallback={<span className="portrait-ch">{name.slice(0, 1)}</span>} />
    </span>
  )
}
