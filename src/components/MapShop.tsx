import { artUrl } from '../art/paths'
import { MAP_H, MAP_W, SHOP_CORNER, SHOP_SHAPES, SHOP_Z } from '../data/map'
import { useArtOk } from './Art'

/** 地圖上的本店：斜角店面圖對齊底角，微調角度貼合街道，店名寫在招牌上。 */
export default function MapShop({ tier, name }: { tier: number; name: string }) {
  const path = `shops-iso/${tier}`
  const ok = useArtOk(path)
  const { w, h, scale, corner, shear, sign, plate } = SHOP_SHAPES[tier - 1]
  const [cx, cy] = corner
  const [sx, sy, sw, sh, slope] = sign
  const font = Math.min(sh * 0.78, (sw * 0.92) / Math.max(1, name.length))
  // 圖上的點 (px, py) → 地圖：以底角為原點縮放，再垂直斜切
  const place = `translate(${SHOP_CORNER.join(' ')}) matrix(${scale} ${scale * shear} 0 ${scale} 0 0) translate(${-cx} ${-cy})`
  return (
    <svg className="map-shop" viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ zIndex: SHOP_Z }} aria-label={name}>
      <g transform={place}>
        {/* 影子落在右後方的地上 */}
        <polygon points={`${cx},${cy + 2} ${w + 26},${cy - (w - cx) * 0.6 - 4} ${w - 6},${cy - (w - cx) * 0.6 - 26} ${cx},${cy - 30}`} fill="rgba(60,40,25,.28)" />
        {ok ? <image href={artUrl(path)} width={w} height={h} /> : <rect width={w} height={h} fill="#f4e3c4" stroke="#a8794a" strokeWidth={2} />}
        <g transform={`matrix(1 ${slope} 0 1 ${sx} ${sy})`}>
          {plate && <rect x={-sw / 2} y={-sh / 2} width={sw} height={sh} rx={4} fill="#fbeccb" stroke="#7a5230" strokeWidth={2} />}
          <text fontSize={font} textAnchor="middle" dominantBaseline="central">
            {name}
          </text>
        </g>
      </g>
    </svg>
  )
}
