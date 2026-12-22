import { MAX_LEVEL } from '../data/levels'
import type { DistrictId } from '../data/districts'
import { nextDate, type GameDate } from './calendar'
import { newGame, type GameData } from './run'
import type { Rng } from './scoring'

// 換區：新店從零開始，只帶走紀錄。與 React 無關。

/** 通關紀錄：目前這區已到 LV5 就算進去。 */
export function clearedDistricts(g: Pick<GameData, 'cleared' | 'districtId' | 'level'>): DistrictId[] {
  return g.level >= MAX_LEVEL && !g.cleared.includes(g.districtId) ? [...g.cleared, g.districtId] : g.cleared
}

/** 任一區通關後就能隨時換區。 */
export const canSwitch = (g: Pick<GameData, 'cleared' | 'districtId' | 'level'>): boolean => clearedDistricts(g).length > 0

/** 新店開張日：下一個 1 日。今天還沒營業且剛好是 1 日就用今天。 */
export function openingDate(today: GameDate, dayDone: boolean): GameDate {
  let d = dayDone ? nextDate(today) : today
  while (d.day !== 1) d = nextDate(d)
  return d
}

/**
 * 搬到另一區。錢、店鋪等級、知名度、口碑、清潔度、設備、道具、素材、員工、飲料、熟客、營業紀錄全部重來；
 * 店名、經營期限（從開張月起重算）、成就與榮譽、配方冊、通關紀錄保留。
 * dayDone：今天是否已經打烊。
 */
export function switchDistrict(g: GameData, target: DistrictId, dayDone: boolean, rng: Rng): GameData {
  if (!canSwitch(g)) throw new Error('還沒有任何地區通關，不能換區')
  if (target === g.districtId) throw new Error('已經在這一區')
  const date = openingDate({ month: g.month, day: g.date.day, weekday: g.date.weekday }, dayDone)
  const fresh = newGame({ ...g.config, startMonth: date.month }, rng, target)
  const past = g.honors.carried ?? { cups: 0, revenue: 0 }
  return {
    ...fresh,
    districtId: target,
    cleared: clearedDistricts(g),
    date: { day: date.day, weekday: date.weekday },
    book: [...g.book],
    // 編號接著用，避免和領過創意獎的舊飲料撞號
    nextDrinkId: g.nextDrinkId,
    honors: {
      ...g.honors,
      streak: 0,
      settledMonth: 0,
      carried: {
        cups: past.cups + g.history.reduce((a, r) => a + r.cups, 0),
        revenue: past.revenue + g.history.reduce((a, r) => a + r.revenue, 0),
        days: (past.days ?? 0) + g.history.length,
      },
    },
  }
}
