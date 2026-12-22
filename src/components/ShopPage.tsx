import { useState } from 'react'
import { ITEM_ART, equipmentArtPath } from '../art/paths'
import { Art } from './Art'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { EQUIPMENT, ITEM_CATEGORY_LABEL, SHOP_ITEMS, SURVEY_COST, SURVEY_REVEAL_COUNT } from '../data/economy'
import { inSeason } from '../game/mixing'
import { equipmentTierText } from '../game/upgrade'
import { INGREDIENTS } from '../data/ingredients'
import type { Wallet } from '../game/finance'
import {
  TASTE_KEYS,
  buyEquipment,
  buyGoods,
  buyItem,
  districtSegments,
  equipmentTier,
  nextEquipmentTier,
  prefLabel,
  runSurvey,
  surveyDone,
  visibleGoods,
  visibleItems,
  type Goods,
  type ShopResult,
  type ShopState,
  type TasteKey,
} from '../game/shop'
import type { DistrictId } from '../data/districts'
import './ShopPage.css'

type Tab = 'goods' | 'items' | 'equipment' | 'survey'

const KIND_LABEL: Record<Goods['kind'], string> = { baseTea: '茶底', ingredient: '材料', method: '作法' }
const TASTE_LABEL: Record<TasteKey, string> = { sweet: '甜', sour: '酸', bitter: '苦', rich: '濃', aroma: '香' }
const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

interface Props {
  districtId: DistrictId
  wallet: Wallet
  shop: ShopState
  level: number
  month: number
  /** 買賣成功後，把新的現金與商店狀態交回外層 */
  onChange: (wallet: Wallet, shop: ShopState) => void
}

/** 商店：素材、道具、設備三份清單，加上付費市調。 */
export default function ShopPage({ districtId, wallet, shop, level, month, onChange }: Props) {
  const [tab, setTab] = useState<Tab>('goods')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>()
  const [segmentId, setSegmentId] = useState(() => districtSegments(districtId)[0].id)

  const apply = (r: ShopResult) => {
    if (r.ok) {
      onChange(r.wallet, r.shop)
      setMsg({ ok: true, text: r.message })
    } else setMsg({ ok: false, text: r.error })
  }

  const goods = visibleGoods(shop, level)
  const items = visibleItems(shop, level)
  const seg = CUSTOMER_SEGMENTS.find((s) => s.id === segmentId)
  const known = shop.survey[segmentId] ?? []
  const canPay = (price: number) => !wallet.bankrupt && wallet.cash >= price

  return (
    <div className="shop-page">
      <h1>商店</h1>
      <div className="shop-cash">
        現金 <b className={wallet.cash < 0 ? 'neg' : ''}>{money(wallet.cash)}</b>
        <span className="dim">　第 {shop.stock.day} 天的貨色，隔天打烊結算後更新。</span>
      </div>
      <div className="shop-tabs">
        {([['goods', '素材'], ['items', '道具'], ['equipment', '設備'], ['survey', '市調']] as const).map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {msg && <div className={msg.ok ? 'shop-msg ok' : 'shop-msg bad'}>{msg.text}</div>}

      {tab === 'goods' && (
        <section>
          <p className="dim">每天隨機上架 5–7 樣尚未購買、且已達店鋪等級的茶底、材料、作法；買過就永久可用，不會再出現。</p>
          {goods.length === 0 ? (
            <p className="dim">目前沒有可買的素材（買過的不再出現；更高等級會有更多素材）。</p>
          ) : (
            <div className="shop-grid">
              {goods.map((g) => {
                const ing = g.kind === 'ingredient' ? INGREDIENT_BY_ID.get(g.id) : undefined
                const off = ing && !inSeason(ing, month)
                return (
                  <div key={g.key} className="shop-card">
                    <div className="shop-name">
                      {(g.kind === 'ingredient' || g.kind === 'baseTea') && <Art path={`ingredients/${g.id}`} className="shop-icon" />}
                      {g.name}
                    </div>
                    <div className="shop-sub">
                      {KIND_LABEL[g.kind]}・LV{g.level}{g.district && '・本區限定'}
                      {g.seasonMonths && `・限 ${g.seasonMonths.join('、')} 月`}
                      {off && '（現在非產季）'}
                    </div>
                    <button disabled={!canPay(g.price)} onClick={() => apply(buyGoods(wallet, shop, level, g.key))}>
                      購買 {money(g.price)}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'items' && (
        <section>
          <p className="dim">道具不保證出現，可重複購買，買到的放進「背包」使用。永久道具較罕見，有持有上限。</p>
          {items.length === 0 ? (
            <p className="dim">今天沒有道具上架。</p>
          ) : (
            <div className="shop-grid">
              {items.map((it) => (
                <div key={it.id} className="shop-card">
                  <div className="shop-name">
                    {ITEM_ART[it.id] && <Art path={`items/${ITEM_ART[it.id]}`} className="shop-icon" />}
                    {it.name}
                  </div>
                  <div className="shop-sub">
                    {ITEM_CATEGORY_LABEL[it.category]}・LV{it.level}・持有 {shop.items[it.id] ?? 0}
                    {it.maxOwned !== undefined && `／上限 ${it.maxOwned}`}
                  </div>
                  <div className="shop-desc">{it.effect}</div>
                  <button disabled={!canPay(it.price) || (it.maxOwned !== undefined && (shop.items[it.id] ?? 0) >= it.maxOwned)} onClick={() => apply(buyItem(wallet, shop, level, it.id))}>
                    購買 {money(it.price)}
                  </button>
                </div>
              ))}
            </div>
          )}
          {SHOP_ITEMS.some((i) => (shop.items[i.id] ?? 0) > 0) && (
            <p>
              已持有：
              {SHOP_ITEMS.filter((i) => (shop.items[i.id] ?? 0) > 0)
                .map((i) => `${i.name}×${shop.items[i.id]}`)
                .join('、')}
            </p>
          )}
        </section>
      )}

      {tab === 'equipment' && (
        <section>
          <p className="dim">固定清單。一般設備 2 階需 LV2、3 階需 LV4；制服共 5 階，每個店鋪等級解鎖一階。購買後下次開店就生效。</p>
          <div className="shop-grid">
            {EQUIPMENT.map((def) => {
              const tier = equipmentTier(shop, def.id)
              const next = nextEquipmentTier(shop, def)
              const levelOk = next ? level >= next.level : false
              return (
                <div key={def.id} className="shop-card">
                  <div className="shop-name">
                    <Art path={equipmentArtPath(def.id, tier)} className="shop-icon big" />
                    {def.name}　第 {tier} / {def.tiers.length} 階
                  </div>
                  <div className="shop-desc">{def.effect}</div>
                  <div className="shop-sub">目前：{equipmentTierText(def.id, tier)}</div>
                  {next && <div className="shop-sub">下一階：{equipmentTierText(def.id, next.tier)}</div>}
                  {next ? (
                    <button disabled={!levelOk || !canPay(next.price)} onClick={() => apply(buyEquipment(wallet, shop, level, def.id))}>
                      {levelOk ? `升到第 ${next.tier} 階 ${money(next.price)}` : `第 ${next.tier} 階需 LV${next.level}`}
                    </button>
                  ) : (
                    <div className="shop-sub">已是最高階</div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {tab === 'survey' && seg && (
        <section>
          <p className="dim">
            付費市調：每次 {money(SURVEY_COST)}，隨機揭露某個客群 {SURVEY_REVEAL_COUNT} 項尚未掌握的口味喜好（只給程度，不給數字）。
          </p>
          <div className="shop-seg-list">
            {districtSegments(districtId).map((s) => (
              <button key={s.id} className={s.id === segmentId ? 'on' : ''} onClick={() => setSegmentId(s.id)}>
                {s.name}（{shop.survey[s.id]?.length ?? 0}/{TASTE_KEYS.length}）
              </button>
            ))}
          </div>
          <div className="shop-card shop-survey">
            <div className="shop-name">{seg.name}</div>
            <div className="shop-taste">
              {TASTE_KEYS.map((k) => (
                <div key={k}>
                  <span>{TASTE_LABEL[k]}</span>
                  <b>{known.includes(k) ? prefLabel(seg.prefs[k]) : '？'}</b>
                </div>
              ))}
            </div>
            <div className="shop-sub">{seg.noAlcohol ? '不點含酒飲料' : '可點含酒飲料'}</div>
            <button disabled={surveyDone(shop, segmentId) || !canPay(SURVEY_COST)} onClick={() => apply(runSurvey(wallet, shop, segmentId, Math.random))}>
              {surveyDone(shop, segmentId) ? '已全部掌握' : `做一次市調 ${money(SURVEY_COST)}`}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
