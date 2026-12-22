import { useState } from 'react'
import { DrinkCup } from './Art'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { DRINK_CATEGORIES, NAME_MAX, PRICE_MAX, PRICE_MIN } from '../data/pricing'
import {
  averageRating,
  drinkCategory,
  drinkCost,
  isOnSale,
  isSellable,
  listBlock,
  listedCount,
  maxListed,
  nameError,
  profit,
  type Drink,
  type DrinkCategory,
} from '../game/drinks'
import { signatureBonus, type Signature } from '../game/signature'
import { SIGNATURE_BONUS_MAX } from '../data/trends'
import ConfirmDialog from './ConfirmDialog'
import './PriceListPage.css'

const BASE = new Map(BASE_TEAS.map((t) => [t.id, t.name]))
const ING = new Map(INGREDIENTS.map((i) => [i.id, i.name]))
const METHOD = new Map(METHODS.map((m) => [m.id, m.name]))

interface Props {
  drinks: readonly Drink[]
  level: number
  month: number
  onRename: (id: string, name: string) => void
  onPrice: (id: string, price: number) => void
  onListed: (id: string, listed: boolean) => void
  /** 今天爆紅的飲料類別 */
  trend?: DrinkCategory
  signature: Signature | null
  /** 指定招牌（null 取消） */
  onSignature: (id: string | null) => void
  onRemove: (id: string) => void
}

function recipeText(d: Drink): string {
  const m = d.mix
  const method = m.methodId !== 'normal' ? `・${METHOD.get(m.methodId)}` : ''
  return `${BASE.get(m.baseTeaId)}＋${m.ingredients.map((i) => ING.get(i.id)).join('、') || '無材料'}${method}`
}

/** 名稱欄：輸入時暫存，離開欄位才套用；不合法就還原並提示。 */
function NameField({ drink, drinks, onRename }: { drink: Drink; drinks: readonly Drink[]; onRename: (id: string, name: string) => void }) {
  const [text, setText] = useState(drink.name)
  const [err, setErr] = useState<string | undefined>()
  const commit = () => {
    const e = nameError(text, drinks, drink.id)
    if (e) {
      setErr(e)
      setText(drink.name)
      return
    }
    setErr(undefined)
    if (text.trim() !== drink.name) onRename(drink.id, text)
  }
  return (
    <>
      <input className="pl-name" value={text} maxLength={NAME_MAX} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {err && <div className="pl-err">{err}</div>}
    </>
  )
}

function PriceField({ drink, onPrice }: { drink: Drink; onPrice: (id: string, price: number) => void }) {
  const [text, setText] = useState<string | undefined>()
  const commit = () => {
    if (text !== undefined && text.trim() !== '') onPrice(drink.id, Number(text))
    setText(undefined)
  }
  return (
    <input
      className="pl-price"
      type="number"
      min={PRICE_MIN}
      max={PRICE_MAX}
      value={text ?? String(drink.price)}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

export default function PriceListPage({ drinks, level, month, onRename, onPrice, onListed, trend, signature, onSignature, onRemove }: Props) {
  const [tab, setTab] = useState<DrinkCategory | 'all'>('all')
  const [deleting, setDeleting] = useState<Drink | undefined>()
  const [swapping, setSwapping] = useState<Drink | undefined>()
  const shown = drinks.filter((d) => tab === 'all' || drinkCategory(d.mix) === tab)
  const count = listedCount(drinks, level, month)
  const limit = maxListed(level)

  return (
    <div className="pricelist">
      <header className="pl-head">
        <h1>價目表</h1>
        <div className={'pl-quota' + (count >= limit ? ' full' : '')}>
          上架 {count} / {limit}（店鋪 LV{level}）
        </div>
      </header>
      <p className="muted">
        招牌：{signature ? `「${drinks.find((d) => d.id === signature.drinkId)?.name}」已賣 ${signature.cups} 杯，口碑加成 +${signatureBonus(signature).toFixed(1)}（上限 +${SIGNATURE_BONUS_MAX}；需上架中才生效，更換招牌會重新累積）` : '尚未指定。指定 1 杯，賣越多口碑加成越高。'}
      </p>
      <div className="chips">
        <button className={'chip' + (tab === 'all' ? ' on' : '')} onClick={() => setTab('all')}>
          全部（{drinks.length}）
        </button>
        {DRINK_CATEGORIES.map((c) => (
          <button key={c.id} className={'chip' + (tab === c.id ? ' on' : '')} onClick={() => setTab(c.id)}>
            {c.label}（{drinks.filter((d) => drinkCategory(d.mix) === c.id).length}）
          </button>
        ))}
      </div>

      {drinks.length === 0 ? (
        <p className="muted pl-empty">還沒有飲料。到「調配」頁調好一杯、命名定價後按儲存，就會出現在這裡。</p>
      ) : shown.length === 0 ? (
        <p className="muted pl-empty">這個分類目前沒有飲料。</p>
      ) : (
        <table className="pl-table">
          <thead>
            <tr>
              <th>名稱／配方</th>
              <th>成本</th>
              <th>定價</th>
              <th>利潤</th>
              <th>歷史評價</th>
              <th>狀態</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => {
              const cost = drinkCost(d, month)
              const gain = profit(cost, d.price)
              const rating = averageRating(d)
              const sellable = isSellable(d, level, month)
              const on = isOnSale(d, level, month)
              const block = listBlock(drinks, d, level, month)
              return (
                <tr key={d.id} className={on ? 'on' : ''}>
                  <td>
                    <span className="pl-cup"><DrinkCup mix={d.mix} width={40} /></span>
                    <NameField key={d.name} drink={d} drinks={drinks} onRename={onRename} />
                    {signature?.drinkId === d.id && <span className="pl-on">⭐ 招牌 </span>}
                    {trend && drinkCategory(d.mix) === trend && <span className="pl-on">🔥 流行中</span>}
                    <div className="pl-recipe">{recipeText(d)}</div>
                  </td>
                  <td>${cost.toFixed(1)}</td>
                  <td>
                    $<PriceField key={d.price} drink={d} onPrice={onPrice} />
                  </td>
                  <td className={gain < 0 ? 'neg' : ''}>
                    {gain < 0 ? '-' : ''}${Math.abs(gain).toFixed(1)}
                  </td>
                  <td>{rating === undefined ? <span className="muted">尚無評價</span> : `${rating.toFixed(1)} 分（${d.ratingCount} 杯）`}</td>
                  <td>
                    {!sellable ? (
                      <span className="pl-off" title="材料未解鎖或非產季；配方保留，條件符合後可再上架">
                        {d.listed ? '暫時下架' : '無法上架'}
                      </span>
                    ) : on ? (
                      <span className="pl-on">上架中</span>
                    ) : (
                      <span className="muted">已下架</span>
                    )}
                  </td>
                  <td className="pl-actions">
                    {on ? (
                      <button onClick={() => onListed(d.id, false)}>下架</button>
                    ) : (
                      <button disabled={block !== undefined} title={block === 'cap' ? `已達上架上限 ${limit} 杯` : block === 'unavailable' ? '材料未解鎖或非產季' : ''} onClick={() => onListed(d.id, true)}>
                        上架
                      </button>
                    )}
                    {signature?.drinkId === d.id ? (
                      <button onClick={() => onSignature(null)}>取消招牌</button>
                    ) : (
                      <button onClick={() => (signature && signature.cups > 0 ? setSwapping(d) : onSignature(d.id))}>設為招牌</button>
                    )}
                    <button className="danger" onClick={() => setDeleting(d)}>
                      刪除
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {swapping && (
        <ConfirmDialog
          title="更換招牌"
          message={`改以「${swapping.name}」為招牌後，目前累積的 ${signature?.cups ?? 0} 杯會歸零，重新累積。確定要更換嗎？`}
          confirmText="更換"
          onCancel={() => setSwapping(undefined)}
          onConfirm={() => {
            onSignature(swapping.id)
            setSwapping(undefined)
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="刪除飲料"
          message={`確定要刪除「${deleting.name}」嗎？配方與歷史評價都會消失，無法復原。`}
          confirmText="刪除"
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            onRemove(deleting.id)
            setDeleting(undefined)
          }}
        />
      )}
    </div>
  )
}
