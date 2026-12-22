import { artUrl } from '../art/paths'
import { MAP_H, MAP_W, SHOP_FRONT, SHOP_SHAPES } from '../data/map'
import { useArtOk } from './Art'

/** 往右上延伸的牆線斜率（背景建築的另一個方向） */
const BACK_SLOPE = -0.5

/** 地圖上的本店：正面圖斜切成背景的視角，補上側牆、屋頂與影子，店名寫在招牌上。 */
export default function MapShop({ tier, name }: { tier: number; name: string }) {
  const path = `shops/${tier}`
  const ok = useArtOk(path)
  const { w, h, depth, wall, wallColor, roofColor, sign } = SHOP_SHAPES[tier - 1]
  const [x, y] = SHOP_FRONT.at
  const k = SHOP_FRONT.slope
  const right = [x + w, y + w * k] as const
  const wallH = h * wall
  const pts = (...p: (readonly [number, number])[]) => p.map((q) => q.join(',')).join(' ')
  const back = (px: number, py: number) => [px + depth, py + depth * BACK_SLOPE] as const
  const [sx, sy, sw, sh] = sign
  const font = Math.min(h * sh * 0.72, (w * sw * 0.9) / Math.max(1, name.length))
  // 影子落在右後方的地上
  const d = Math.max(depth, 34)
  return (
    <svg className="map-shop" viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ zIndex: Math.round(y) }} aria-label={name}>
      <polygon points={pts([x - 4, y + 2], [right[0], right[1] + 5], [right[0] + d + 16, right[1] + (d + 16) * BACK_SLOPE + 6], [x + d, y - d * 0.4])} fill="rgba(60,40,25,.28)" />
      {depth > 0 && (
        <g stroke="#5a3a26" strokeWidth={1.5} strokeLinejoin="round">
          <polygon points={pts([x + 3, y - wallH], [right[0], right[1] - wallH], back(right[0], right[1] - wallH), back(x + 3, y - wallH))} fill={roofColor} />
          <polygon points={pts([right[0] - 2, right[1] - 1], [right[0] - 2, right[1] - wallH], back(right[0], right[1] - wallH), back(right[0], right[1]))} fill={wallColor} />
        </g>
      )}
      <g transform={`matrix(1 ${k} 0 1 ${x} ${y - h})`}>
        {ok ? (
          <image href={artUrl(path)} width={w} height={h} preserveAspectRatio="none" />
        ) : (
          <rect width={w} height={h} fill="#f4e3c4" stroke="#a8794a" strokeWidth={2} />
        )}
        <text x={w * sx} y={h * sy} fontSize={font} textAnchor="middle" dominantBaseline="central">
          {name}
        </text>
      </g>
    </svg>
  )
}
