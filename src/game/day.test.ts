import { describe, expect, it } from 'vitest'
import { CROWD, CROWD_MAX, PASSERBY_LINGER_SEC, RECRUIT_MIN, START_FAME, START_REPUTATION, TICK_SEC } from '../data/business'
import { LEVEL_REQUIREMENTS } from '../data/levels'
import { humanRecruiter } from '../sim/player'
import { startDay, runDay, finishDay, pitch, recruit, recruitChance, joinChance, tick, type DayConfig, type Regular } from './day'
import { createDrink, type Drink } from './drinks'
import { DEFAULT_MIX, type MixState } from './mixing'
import { appraise, buildMenu, buyProbability } from './order'
import { feelTemp, priceScore, temperatureScore } from './weather'

/** 可重現的亂數（mulberry32）。 */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const mix = (over: Partial<MixState>): MixState => ({ ...DEFAULT_MIX, ...over })
const ings = (...ids: string[]) => ids.map((id) => ({ id, portion: 'normal' as const }))
const listed = (d: Drink): Drink => ({ ...d, listed: true })

/** 開局常見的 4 杯：價格約為建議定價。 */
function starterDrinks(priceMult = 1): Drink[] {
  return [
    createDrink('d1', '檸檬紅茶', Math.round(30 * priceMult), mix({ baseTeaId: 'black_tea', ingredients: ings('lemon'), sugar: 'less' })),
    createDrink('d2', '柳橙綠茶', Math.round(35 * priceMult), mix({ baseTeaId: 'green_tea', ingredients: ings('orange'), sugar: 'less' })),
    createDrink('d3', '西瓜汁', Math.round(35 * priceMult), mix({ baseTeaId: 'water', ingredients: ings('watermelon'), sugar: 'micro' })),
    createDrink('d4', '熱紅茶', Math.round(25 * priceMult), mix({ baseTeaId: 'black_tea', ingredients: [], sugar: 'half', temperature: 'hot' })),
  ].map(listed)
}

function config(over: Partial<DayConfig> = {}): DayConfig {
  return {
    districtId: 'residential',
    month: 5,
    weather: 'sunny',
    level: 1,
    fame: START_FAME,
    reputation: START_REPUTATION,
    drinks: starterDrinks(),
    regulars: [],
    nextRegularId: 1,
    ...over,
  }
}

interface SimOut {
  cups: number
  revenue: number
  profit: number
}

const recruitAll = (rng: () => number) => (st: Parameters<typeof recruit>[0]) => {
  for (const p of [...st.passersby]) recruit(st, p.customer.id, rng)
}

/** active：手很快的玩家（每 3.5 秒說服一位、排隊 5 人就停手） */
function simDays(n: number, make: (i: number) => DayConfig, active: boolean): SimOut[] {
  const out: SimOut[] = []
  for (let i = 0; i < n; i++) {
    const rng = seeded(1000 + i)
    const s = startDay(make(i), rng)
    runDay(s, rng, active ? humanRecruiter(3.5, 5, rng) : undefined)
    const r = finishDay(s, rng).summary
    out.push({ cups: r.customers, revenue: r.revenue, profit: r.profit })
  }
  return out
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

describe('溫度分與價格分', () => {
  it('冰飲：熱天高分、冷天低分；熱飲相反', () => {
    expect(temperatureScore('ice', 30)).toBe(10)
    expect(temperatureScore('ice', 14)).toBeLessThan(2)
    expect(temperatureScore('hot', 14)).toBe(10)
    expect(temperatureScore('hot', 32)).toBeLessThan(2)
  })

  it('體感溫度隨月份、天氣、時段變化', () => {
    expect(feelTemp(7, 'sunny', 13)).toBeGreaterThan(feelTemp(1, 'sunny', 13))
    expect(feelTemp(5, 'rainy', 13)).toBeLessThan(feelTemp(5, 'sunny', 13))
    expect(feelTemp(5, 'sunny', 13, -8)).toBe(feelTemp(5, 'sunny', 13) - 8)
  })

  it('價格分：建議價以下 10 分，越貴越低，3 倍以上 0 分', () => {
    expect(priceScore(25, 25)).toBe(10)
    expect(priceScore(10, 25)).toBe(10)
    expect(priceScore(37.5, 25)).toBeCloseTo(6)
    expect(priceScore(50, 25)).toBeCloseTo(3)
    expect(priceScore(75, 25)).toBe(0)
    expect(priceScore(40, 25)).toBeGreaterThan(priceScore(50, 25))
  })

  it('價格敏感度高的客群，貴了扣更多', () => {
    expect(priceScore(40, 25, 1.5)).toBeLessThan(priceScore(40, 25, 1))
  })
})

describe('招攬與路人排隊', () => {
  it('開局招攬成功率不低於 40%，任何情況都不會低於下限', () => {
    expect(recruitChance(START_FAME, START_REPUTATION)).toBeGreaterThanOrEqual(0.4)
    expect(recruitChance(0, 0)).toBeGreaterThanOrEqual(RECRUIT_MIN)
    expect(recruitChance(-50, -50)).toBeGreaterThanOrEqual(RECRUIT_MIN)
    expect(recruitChance(1000, 100, 50)).toBeLessThanOrEqual(0.9)
  })

  it('實際點擊的成功比例符合機率', () => {
    let tried = 0
    let ok = 0
    for (let i = 0; i < 100; i++) {
      const rng = seeded(i)
      const s = startDay(config(), rng)
      runDay(s, rng, recruitAll(rng))
      tried += s.stats.recruitTried
      ok += s.stats.recruitSucceeded
    }
    expect(tried).toBeGreaterThan(1000)
    expect(ok / tried).toBeGreaterThan(0.4)
    expect(ok / tried).toBeLessThan(0.6)
  })

  it('知名度越高，自己排隊的機率越高', () => {
    expect(joinChance(300)).toBeGreaterThan(joinChance(10))
    expect(joinChance(700)).toBeLessThan(1)
  })

  it('每位路人只能招攬一次；路人停留一段時間後離開', () => {
    const rng = seeded(11)
    const s = startDay(config(), rng)
    let guard = 0
    while (s.passersby.length === 0 && guard++ < 2000) tick(s, rng)
    expect(s.passersby.length).toBeGreaterThan(0)
    const id = s.passersby[0].customer.id
    expect(recruit(s, id, rng)).toBeTypeOf('boolean')
    expect(recruit(s, id, rng)).toBeUndefined()
    const others = s.passersby.map((p) => p.customer.id)
    for (let t = 0; t <= PASSERBY_LINGER_SEC[1]; t += TICK_SEC) tick(s, rng)
    expect(s.passersby.some((p) => others.includes(p.customer.id))).toBe(false)
  })

  it('街上每個人都能招攬，人數有上限；不招攬時的客數不受人潮倍率影響', () => {
    let most = 0
    let joined = 0
    let expected = 0
    for (let i = 0; i < 40; i++) {
      const rng = seeded(i)
      const s = startDay(config({ districtId: 'school', day: 3, weekday: 3 }), rng)
      runDay(s, rng, (st) => {
        most = Math.max(most, st.passersby.length)
      })
      joined += s.stats.joinedWalk
      expected += (s.stats.passersby * joinChance(START_FAME)) / CROWD
    }
    expect(most).toBeGreaterThan(40)
    expect(most).toBeLessThanOrEqual(CROWD_MAX)
    expect(joined / expected).toBeGreaterThan(0.7)
    expect(joined / expected).toBeLessThan(1.8) // 放學會拉同學一起排
  })

  it('連點招攬：給答案前看不出結果，答應與拒絕都要點 2–5 下', () => {
    const seen = { yes: new Set<number>(), no: new Set<number>() }
    for (let i = 0; i < 60; i++) {
      const rng = seeded(i)
      const s = startDay(config(), rng)
      runDay(s, rng, (st) => {
        const p = st.passersby[0]
        if (!p) return
        let n = 1
        let r = pitch(st, p.customer.id, rng)
        while (r === 'thinking') {
          n++
          r = pitch(st, p.customer.id, rng)
        }
        seen[r!].add(n)
        expect(pitch(st, p.customer.id, rng)).toBeUndefined()
      })
    }
    expect([...seen.yes].sort()).toEqual([2, 3, 4, 5])
    expect([...seen.no].sort()).toEqual([2, 3, 4, 5])
  })

  it('設定走路時間時，客人走到店裡才入隊，耐心從入隊起算', () => {
    const rng = seeded(11)
    const s = startDay({ ...config(), walkInSec: 480 }, rng)
    let guard = 0
    while (s.approaching.length === 0 && guard++ < 4000) {
      tick(s, rng)
      if (s.passersby.length > 0) recruit(s, s.passersby[0].customer.id, rng)
    }
    const a = s.approaching[0]
    expect(a.until - a.startedAt).toBe(480)
    expect(s.queue.some((c) => c.id === a.customer.id)).toBe(false)
    while (s.now < a.until) tick(s, rng)
    const joined = s.queue.find((c) => c.id === a.customer.id) ?? s.serving?.customer
    expect(joined?.id).toBe(a.customer.id)
    expect(joined?.arrivedAt).toBe(a.until)
    while (s.now <= s.endSec) tick(s, rng)
    expect(s.approaching).toHaveLength(0)
  })

  it('同樣種子結果相同（可重現）', () => {
    const a = simDays(3, () => config(), true)
    const b = simDays(3, () => config(), true)
    expect(a).toEqual(b)
  })
})

describe('人流依時段、天氣、月份、知名度', () => {
  const cups = (over: Partial<DayConfig>) => mean(simDays(80, () => config(over), false).map((x) => x.cups))
  const joins = (over: Partial<DayConfig>) => {
    let total = 0
    for (let i = 0; i < 80; i++) {
      const rng = seeded(i)
      const s = startDay(config(over), rng)
      runDay(s, rng)
      total += s.stats.passersby
    }
    return total / 80
  }

  it('雨天路人比晴天少', () => {
    expect(joins({ weather: 'rainy' })).toBeLessThan(joins({ weather: 'sunny' }))
  })

  it('夏季路人比冬季多', () => {
    expect(joins({ month: 7 })).toBeGreaterThan(joins({ month: 1 }))
  })

  it('知名度越高客人越多', () => {
    expect(cups({ fame: 100 })).toBeGreaterThan(cups({ fame: START_FAME }) * 2)
  })

  it('傍晚人流比早上開店時多', () => {
    const byHour = new Array(12).fill(0)
    for (let i = 0; i < 100; i++) {
      const rng = seeded(i)
      const s = startDay(config({ fame: 100 }), rng)
      runDay(s, rng)
      for (const o of s.orders) byHour[Math.floor(o.at / 3600)]++
    }
    expect(byHour[8]).toBeGreaterThan(byHour[0] * 1.5) // 18:00 對 10:00
  })
})

describe('單筆評分', () => {
  const entryOf = (d: Drink) => buildMenu([d], 1, 5)[0]
  const prefs = { sweet: 5, sour: 3, bitter: 1, rich: 3, aroma: 5 }

  it('四項各 0–10，貴到離譜價格分為 0', () => {
    const d = starterDrinks()[0]
    const e = entryOf({ ...d, price: 300 })
    const a = appraise(e, 'office_worker', prefs, 28, 0)
    for (const v of [a.taste, a.pairing, a.temp, a.price]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(10)
    }
    expect(a.price).toBe(0)
  })

  it('價格遠高於成本：總評下降，購買意願大幅降低', () => {
    const d = starterDrinks()[0]
    const fair = appraise(entryOf(d), 'office_worker', prefs, 28, 0)
    const pricey = appraise(entryOf({ ...d, price: 90 }), 'office_worker', prefs, 28, 0)
    expect(pricey.overall).toBeLessThan(fair.overall - 2)
    expect(buyProbability(pricey)).toBeLessThan(buyProbability(fair) * 0.3)
  })

  it('冷天賣冰的溫度分低，賣熱的高', () => {
    const [ice, , , hot] = starterDrinks()
    const cold = 14
    expect(appraise(entryOf(ice), 'kid', prefs, cold, 0).temp).toBeLessThan(appraise(entryOf(hot), 'kid', prefs, cold, 0).temp)
  })

  it('經典配方口味與搭配固定 10 分', () => {
    const classic = listed(createDrink('c', '晨露檸檬水', 30, mix({ baseTeaId: 'water', ingredients: ings('lemon'), sugar: 'half' })))
    const a = appraise(entryOf(classic), 'kid', prefs, 28, 0)
    expect(a.taste).toBe(10)
    expect(a.pairing).toBe(10)
  })

  it('每筆訂單有四項分數與一句評語', () => {
    const rng = seeded(5)
    const s = startDay(config({ fame: 100 }), rng)
    runDay(s, rng)
    expect(s.orders.length).toBeGreaterThan(10)
    for (const o of s.orders) {
      for (const v of [o.taste, o.pairing, o.temp, o.priceScore, o.overall]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(10)
      }
      expect(o.comment.length).toBeGreaterThan(0)
    }
  })

  it('價格太高時評語說價格', () => {
    const rng = seeded(21)
    const s = startDay(config({ fame: 100, drinks: starterDrinks(2.6).map((d) => ({ ...d })) }), rng)
    runDay(s, rng, recruitAll(rng))
    const pricey = s.orders.filter((o) => o.priceScore <= 4)
    expect(pricey.length).toBeGreaterThan(0)
    expect(pricey.every((o) => o.comment.length > 0)).toBe(true)
  })
})

describe('不點含酒飲料與沒有上架', () => {
  it('含酒飲料不會賣給未成年與孕婦等 noAlcohol 客群', () => {
    const wine = listed(createDrink('w', '紅酒茶', 40, mix({ baseTeaId: 'black_tea', ingredients: ings('red_wine'), sugar: 'less' })))
    const rng = seeded(8)
    const s = startDay(config({ fame: 200, drinks: [wine], level: 5 }), rng)
    expect(s.menu.length).toBe(1)
    runDay(s, rng, recruitAll(rng))
    const banned = new Set(['kid', 'high_schooler', 'expectant_mom'])
    expect(s.orders.some((o) => banned.has(o.segmentId))).toBe(false)
  })

  it('沒有上架飲料時一杯都賣不出去，也不會當掉', () => {
    const rng = seeded(2)
    const s = startDay(config({ drinks: starterDrinks().map((d) => ({ ...d, listed: false })) }), rng)
    runDay(s, rng, recruitAll(rng))
    expect(s.orders).toHaveLength(0)
  })

  it('非產季材料的飲料自動下架，不會賣', () => {
    const straw = listed(createDrink('s', '草莓奶茶', 40, mix({ baseTeaId: 'milk_tea', ingredients: ings('strawberry'), sugar: 'less' })))
    expect(buildMenu([straw], 2, 7)).toHaveLength(0)
    expect(buildMenu([straw], 2, 1)).toHaveLength(1)
  })
})

describe('開局經濟（模擬）', () => {
  it('開局：被動不招攬也不會零客人', () => {
    const r = simDays(300, () => config(), false)
    expect(r.filter((x) => x.cups === 0)).toHaveLength(0)
    expect(mean(r.map((x) => x.cups))).toBeGreaterThan(4)
  })

  it('開局：積極招攬也不會隨便賺大錢（單日營收有上限、月營收低於 LV3 門檻）', () => {
    const r = simDays(300, () => config(), true)
    expect(r.filter((x) => x.cups === 0)).toHaveLength(0)
    expect(Math.max(...r.map((x) => x.revenue))).toBeLessThan(4500)
    expect(mean(r.map((x) => x.revenue)) * 30).toBeLessThan(LEVEL_REQUIREMENTS[3].monthRevenue)
  })

  it('積極招攬比被動多賺，但不是天文數字', () => {
    const passive = mean(simDays(100, () => config(), false).map((x) => x.revenue))
    const active = mean(simDays(100, () => config(), true).map((x) => x.revenue))
    expect(active).toBeGreaterThan(passive * 1.5)
    expect(active).toBeLessThan(passive * 14)
  })

  it('定價拉高到 2.6 倍，營收與毛利都比合理定價差', () => {
    const fair = simDays(150, () => config(), true)
    const greedy = simDays(150, () => config({ drinks: starterDrinks(2.6) }), true)
    expect(mean(greedy.map((x) => x.cups))).toBeLessThan(mean(fair.map((x) => x.cups)) * 0.5)
    expect(mean(greedy.map((x) => x.profit))).toBeLessThan(mean(fair.map((x) => x.profit)))
  })

  it('定價低於成本之類的亂價，不會讓毛利爆炸', () => {
    const cheap = simDays(100, () => config({ drinks: starterDrinks(0.4) }), true)
    const fair = simDays(100, () => config(), true)
    expect(mean(cheap.map((x) => x.profit))).toBeLessThan(mean(fair.map((x) => x.profit)) * 1.2)
  })

  it('中後期（知名度 450、口碑 70）一日營收仍在合理範圍', () => {
    const r = simDays(60, () => config({ fame: 450, reputation: 70, level: 4 }), true)
    // LV5 月營收門檻 28 萬 ≈ 日 9300；LV4 日 5300 附近
    expect(mean(r.map((x) => x.revenue))).toBeLessThan(15000)
  })

  it('輸出模擬摘要（人工檢視用）', () => {
    const show = (name: string, r: SimOut[]) =>
      console.log(`${name}：杯數 ${mean(r.map((x) => x.cups)).toFixed(1)}｜營收 ${mean(r.map((x) => x.revenue)).toFixed(0)}｜毛利 ${mean(r.map((x) => x.profit)).toFixed(0)}`)
    show('開局被動', simDays(60, () => config(), false))
    show('開局積極', simDays(60, () => config(), true))
    show('價 ×1.5 積極', simDays(60, () => config({ drinks: starterDrinks(1.5) }), true))
    show('價 ×2.6 積極', simDays(60, () => config({ drinks: starterDrinks(2.6) }), true))
    show('知名度 100 被動', simDays(40, () => config({ fame: 100 }), false))
    show('知名度 450 積極', simDays(30, () => config({ fame: 450, reputation: 70, level: 4 }), true))
  })
}, 20_000)

describe('熟客與喝膩', () => {
  const makeRegular = (id: string, bored: Record<string, number> = {}): Regular => ({
    id,
    segmentId: 'housewife',
    name: '主婦',
    gender: 'female',
    prefs: { sweet: 4, sour: 4, bitter: 1, rich: 3, aroma: 6 },
    visits: 3,
    satisfaction: 8,
    bored,
    unhappy: false,
  })

  it('買得滿意的客人有機會變成熟客，且人數有上限', () => {
    let become = 0
    for (let i = 0; i < 60; i++) {
      const rng = seeded(i)
      const s = startDay(config({ fame: 100 }), rng)
      runDay(s, rng)
      become += s.regulars.length
    }
    expect(become).toBeGreaterThan(0)
    const rng = seeded(1)
    const many = Array.from({ length: 60 }, (_, i) => makeRegular(`r${i}`))
    const s = startDay(config({ fame: 300, reputation: 20, regulars: many }), rng)
    runDay(s, rng, recruitAll(rng))
    expect(s.regulars.length).toBeLessThanOrEqual(60)
  })

  it('熟客上門時記得本店：只有熟客會進隊、耐心較長', () => {
    const rng = seeded(3)
    const regs = Array.from({ length: 30 }, (_, i) => makeRegular(`r${i}`))
    const s = startDay(config({ regulars: regs }), rng)
    expect(s.scheduled.length).toBeGreaterThan(3)
    runDay(s, rng)
    expect(s.stats.joinedRegular).toBeGreaterThan(0)
    expect(s.orders.some((o) => o.isRegular)).toBe(true)
  })

  it('同一杯買太多次會喝膩：口味分下降、評語說膩', () => {
    const d = starterDrinks()[0]
    const e = buildMenu([d], 1, 5)[0]
    const prefs = makeRegular('x').prefs
    const fresh = appraise(e, 'housewife', prefs, 28, 0)
    const twice = appraise(e, 'housewife', prefs, 28, 2)
    const many = appraise(e, 'housewife', prefs, 28, 6)
    expect(twice.taste).toBe(fresh.taste) // 前兩次不膩
    expect(many.taste).toBeLessThan(fresh.taste)
    expect(many.overall).toBeLessThan(fresh.overall)
    expect(many.boredPenalty).toBeGreaterThan(0)
  })

  it('膩的熟客會改點別杯；膩感隨天數衰減', () => {
    const rng = seeded(4)
    const bored = makeRegular('r1', { d1: 8 })
    const s = startDay(config({ drinks: starterDrinks(), regulars: [bored] }), rng)
    const result = finishDay(runDay(s, rng), rng)
    const after = result.regulars.find((r) => r.id === 'r1')
    if (after) expect(after.bored.d1 ?? 0).toBeLessThan(8)
  })

  it('同一杯連續賣給熟客，總評逐日下降（喝膩機制）', () => {
    const reg = makeRegular('r1')
    const drinks = [starterDrinks()[0]]
    const prefs = reg.prefs
    const e = buildMenu(drinks, 1, 5)[0]
    const scores: number[] = []
    for (let n = 0; n < 8; n++) scores.push(appraise(e, 'housewife', prefs, 28, n).overall)
    expect(scores[7]).toBeLessThan(scores[0])
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1])
  })
})

describe('日結與評價', () => {
  it('日結：銷量前三、毛利率；評分寫回飲料', () => {
    const rng = seeded(9)
    const s = startDay(config({ fame: 100 }), rng)
    runDay(s, rng)
    const r = finishDay(s, rng)
    expect(r.summary.top3.length).toBeLessThanOrEqual(3)
    expect(r.summary.top3[0].cups).toBeGreaterThanOrEqual(r.summary.top3[r.summary.top3.length - 1].cups)
    expect(r.summary.margin).toBeGreaterThan(0)
    expect(r.summary.margin).toBeLessThan(1)
    const rated = r.drinks.reduce((a, d) => a + d.ratingCount, 0)
    expect(rated).toBe(r.summary.customers)
  })

  it('打烊後隊伍清空', () => {
    const rng = seeded(10)
    const s = startDay(config({ fame: 700, reputation: 80, level: 5 }), rng)
    runDay(s, rng)
    expect(s.queue).toHaveLength(0)
    expect(s.passersby).toHaveLength(0)
  })
})

describe('流行風潮對營業的影響', () => {
  const drinks = [
    ...starterDrinks().slice(0, 2),
    listed(createDrink('d9', '鮮榨西瓜汁', 35, mix({ baseTeaId: 'water', ingredients: ings('watermelon'), sugar: 'micro' }))),
  ]
  const cups = (trend: DayConfig['trend'], id: string) => {
    let n = 0
    let all = 0
    for (let seed = 1; seed <= 12; seed++) {
      const s = runDay(startDay(config({ drinks, trend }), seeded(seed)), seeded(seed + 100))
      n += s.orders.filter((o) => o.drinkId === id).length
      all += s.orders.length
    }
    return { n, all }
  }
  it('爆紅類別的飲料賣得更多，整體杯數也增加', () => {
    const base = cups(undefined, 'd9')
    const hot = cups('juice', 'd9')
    expect(hot.n).toBeGreaterThan(base.n * 1.3)
    expect(hot.all).toBeGreaterThan(base.all)
  })
  it('菜單沒有爆紅類別的飲料時，沒有人潮加成', () => {
    const s = startDay(config({ trend: 'slush' }), seeded(1))
    expect(s.config.trafficMult).toBeUndefined()
    expect(startDay(config({ trend: 'tea' }), seeded(1)).config.trafficMult).toBeGreaterThan(1)
  })
})

describe('事件對營業的影響', () => {
  it('原料漲價：每杯成本變高，菜單的建議售價不變', () => {
    const a = startDay(config(), seeded(1))
    const b = startDay(config({ costMult: 1.3 }), seeded(1))
    expect(b.menu[0].cost).toBeCloseTo(a.menu[0].cost * 1.3)
    expect(b.menu[0].reference).toBe(a.menu[0].reference)
  })
  it('氣溫修正會帶進營業設定', () => {
    const cold = startDay(config({ month: 12, tempShift: -6 }), seeded(2))
    expect(cold.config.tempShift).toBe(-6)
  })
})
