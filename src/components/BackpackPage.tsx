import { useState } from 'react'
import { itemArtPath } from '../art/paths'
import { ITEM_CATEGORY_LABEL } from '../data/economy'
import type { HiredStaff } from '../game/interview'
import { backpack, itemById, itemReady, useItem, type ShopState } from '../game/shop'
import { isStaffItem, nameOf, needsTarget, useStaffItem } from '../game/staff'
import { Art } from './Art'
import './ShopPage.css'

interface Props {
  shop: ShopState
  staff: HiredStaff[]
  onChange: (shop: ShopState) => void
  onStaffChange: (staff: HiredStaff[]) => void
}

/** 背包：持有的道具。暫時道具在這裡使用，下次開店生效；永久道具持有就生效。 */
export default function BackpackPage({ shop, staff, onChange, onStaffChange }: Props) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>()
  const list = backpack(shop)
  const pending = shop.buffs.map((id) => itemById(id)?.name).filter(Boolean)

  /** 消除疲勞、治病的道具：立刻對員工生效（需要對象的先選人） */
  const useOnStaff = (id: string, target?: string) => {
    const r = useStaffItem(shop, staff, id, target)
    if (r.ok) {
      onChange(r.shop)
      onStaffChange(r.staff)
      setMsg({ ok: true, text: r.message })
    } else setMsg({ ok: false, text: r.error })
  }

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
      <p className="dim">暫時道具按「使用」後，下次開店生效並消耗；永久道具持有就一直生效。消除疲勞、治病的道具會立刻對員工生效；清潔度、評分相關的道具，等維護系統完成後才能使用。</p>
      {pending.length > 0 && <div className="shop-msg ok">下次開店生效：{pending.join('、')}</div>}
      {msg && <div className={msg.ok ? 'shop-msg ok' : 'shop-msg bad'}>{msg.text}</div>}
      {list.length === 0 ? (
        <p className="dim">背包是空的，到商店的「道具」逛逛。</p>
      ) : (
        <div className="shop-grid">
          {list.map(({ item, count }) => (
            <div key={item.id} className="shop-card">
              <div className="shop-name">
                <Art path={itemArtPath(item.id)} className="shop-icon" />
                {item.name}　×{count}
              </div>
              <div className="shop-sub">
                {ITEM_CATEGORY_LABEL[item.category]}・{item.kind === 'permanent' ? '永久' : '一次性'}
              </div>
              <div className="shop-desc">{item.effect}</div>
              {item.kind === 'permanent' ? (
                <div className="shop-sub">生效中</div>
              ) : isStaffItem(item.id) ? (
                needsTarget(item.id) ? (
                  <div className="shop-targets">
                    {staff.map((m) => (
                      <button key={m.id} onClick={() => useOnStaff(item.id, m.id)}>
                        {nameOf(m.id)}
                        {m.sickDays > 0 ? '（病）' : m.fatigue >= 1 ? `（疲勞 ${Math.round(m.fatigue)}）` : ''}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button onClick={() => useOnStaff(item.id)}>對全體員工使用</button>
                )
              ) : (
                <button disabled={!itemReady(item)} onClick={() => use(item.id)}>
                  {itemReady(item) ? '使用' : '尚未開放（需維護系統）'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
