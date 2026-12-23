import { describe, expect, it } from 'vitest'
import { HURRY_MAX } from '../data/business'
import { DISTRICTS, type DistrictId } from '../data/districts'
import { hurriers } from './crowd'
import { startDay } from './day'

const day = (districtId: DistrictId) =>
  startDay({ districtId, month: 5, day: 8, weekday: 3, weather: 'sunny', level: 1, fame: 10, reputation: 20, drinks: [], regulars: [], nextRegularId: 1 }, () => 0.5)

describe('趕路的行人', () => {
  it('同一時間算出來都一樣，走路連續、不會中途換人', () => {
    const s = day('residential')
    let prev = hurriers(s, 9000)
    expect(hurriers(s, 9000)).toEqual(prev)
    for (let t = 9010; t < 20000; t += 10) {
      const cur = hurriers(s, t)
      for (const p of prev) {
        const c = cur.find((x) => x.id === p.id)
        if (c) expect(c.progress).toBeGreaterThan(p.progress)
        if (c) expect(c.segmentId).toBe(p.segmentId)
        else expect(p.progress).toBeGreaterThan(0.99)
      }
      prev = cur
    }
  })

  it('各區街上都有人，不超過上限，只出現該區的客群', () => {
    for (const id of Object.keys(DISTRICTS) as DistrictId[]) {
      const s = day(id)
      let sum = 0
      for (let h = 0; h < 12; h++) {
        const list = hurriers(s, h * 3600 + 1800)
        sum += list.length
        expect(list.length).toBeLessThanOrEqual(HURRY_MAX)
        for (const p of list) expect(DISTRICTS[id].segmentWeights[p.segmentId]).toBeGreaterThan(0)
      }
      expect(sum / 12).toBeGreaterThan(5)
    }
  })
})
