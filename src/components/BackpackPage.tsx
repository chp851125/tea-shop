import { useState } from 'react'
import { ITEM_CATEGORY_LABEL } from '../data/economy'
import { backpack, itemById, itemReady, useItem, type ShopState } from '../game/shop'
import './ShopPage.css'

interface Props {
  shop: ShopState
  onChange: (shop: ShopState) => void
}

/** 背包：持有的道具。暫時道具在這裡使用，下次開店生效；永久道具持有就生效。 */
export default function BackpackPage({ shop, onChange }: Props) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>()
  const list = backpack(shop)
  const pending = shop.buffs.map((id) => itemById(id)?.name).filter(Boolean)

  const use = (id: string) => {
    const r = useItem(shop, id)
    if (r.ok) {
      onChange(r.shop)
      setMsg({ ok: true, text: r.message })
    } else setMsg({ ok: false, text: r.error })
  }

  return (
    <div className="shop-page">
      <h1>背包</h1>
      <p className="dim">暫時道具按「使用」後，下次開店生效並消耗；永久道具持有就一直生效。員工與清潔度相關的道具，等員工、維護系統完成後才能使用。</p>
      {pending.length > 0 && <div className="shop-msg ok">下次開店生效：{pending.join('、')}</div>}
      {msg && <div className={msg.ok ? 'shop-msg ok' : 'shop-msg bad'}>{msg.text}</div>}
      {list.length === 0 ? (
        <p className="dim">背包是空的，到商店的「道具」逛逛。</p>
      ) : (
        <div className="shop-grid">
          {list.map(({ item, count }) => (
            <div key={item.id} className="shop-card">
              <div className="shop-name">
                {item.name}　×{count}
              </div>
              <div className="shop-sub">
                {ITEM_CATEGORY_LABEL[item.category]}・{item.kind === 'permanent' ? '永久' : '一次性'}
              </div>
              <div className="shop-desc">{item.effect}</div>
              {item.kind === 'permanent' ? (
                <div className="shop-sub">生效中</div>
              ) : (
                <button disabled={!itemReady(item)} onClick={() => use(item.id)}>
                  {itemReady(item) ? '使用' : '尚未開放（需員工／維護系統）'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
