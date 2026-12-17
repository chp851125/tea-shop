import { describe, expect, it } from 'vitest'
import { EMPLOYEES, FIT_WAGE_MULT } from '../data/employees'
import { APPLICANTS_PER_DAY, MAX_STAFF } from '../data/recruit'
import { answerCounter, applicantsForDay, askQuestion, fire, hire, totalStaffWage, wageAfter } from './interview'
import { newGame } from './run'
import { parseSave, toSave } from './save'

const withCounter = EMPLOYEES.find((e) => e.questions.some((q) => q.counter))!
const qi = withCounter.questions.findIndex((q) => q.counter)
const withoutCounter = EMPLOYEES.find((e) => e.questions.some((q) => !q.counter))!
const nqi = withoutCounter.questions.findIndex((q) => !q.counter)

describe('應徵者', () => {
  it('同一天結果固定，每天 5 位且不重複', () => {
    const a = applicantsForDay(3, [])
    expect(a.map((e) => e.id)).toEqual(applicantsForDay(3, []).map((e) => e.id))
    expect(a).toHaveLength(APPLICANTS_PER_DAY)
    expect(new Set(a.map((e) => e.id)).size).toBe(APPLICANTS_PER_DAY)
  })
  it('不同天名單不同', () => {
    const ids = (d: number) => applicantsForDay(d, []).map((e) => e.id).join()
    expect(new Set([1, 2, 3, 4, 5, 6].map(ids)).size).toBeGreaterThan(1)
  })
  it('已在職的不會出現，其他人不變', () => {
    const a = applicantsForDay(4, [])
    const h = hire([], a[0].id, 10, 4)
    expect(h.ok).toBe(true)
    if (h.ok) expect(applicantsForDay(4, h.staff).map((e) => e.id)).toEqual(a.slice(1).map((e) => e.id))
  })
})

describe('面試與薪水', () => {
  it('沒有反問：要問完直接得到期望薪水', () => {
    expect(askQuestion(withoutCounter, nqi)?.wage).toBe(withoutCounter.expectedWage)
  })
  it('有反問：問完先不結算，回答後依合不合期望調整', () => {
    expect(askQuestion(withCounter, qi)).toBeUndefined()
    const opts = withCounter.questions[qi].counter!.options
    for (let i = 0; i < opts.length; i++) {
      const r = answerCounter(withCounter, qi, i)!
      expect(r.fit).toBe(opts[i].fit)
      expect(r.wage).toBe(Math.round(withCounter.expectedWage * FIT_WAGE_MULT[opts[i].fit]))
    }
    expect(wageAfter(withCounter, 'good')).toBeLessThan(wageAfter(withCounter, 'ok'))
    expect(wageAfter(withCounter, 'ok')).toBeLessThan(wageAfter(withCounter, 'bad'))
  })
  it('不存在的題目或選項回傳 undefined', () => {
    expect(askQuestion(withCounter, 9)).toBeUndefined()
    expect(answerCounter(withCounter, qi, 9)).toBeUndefined()
    expect(answerCounter(withoutCounter, nqi, 0)).toBeUndefined()
  })
})

describe('錄取與解僱', () => {
  it('錄取、重複錄取、名額已滿', () => {
    let staff = [] as ReturnType<typeof fire>
    for (let i = 0; i < MAX_STAFF; i++) {
      const r = hire(staff, EMPLOYEES[i].id, 20 + i, 1)
      expect(r.ok).toBe(true)
      if (r.ok) staff = r.staff
    }
    expect(totalStaffWage(staff)).toBe(Array.from({ length: MAX_STAFF }, (_, i) => 20 + i).reduce((a, b) => a + b))
    expect(hire(staff, EMPLOYEES[0].id, 20, 1).ok).toBe(false)
    expect(hire(staff, EMPLOYEES[MAX_STAFF].id, 20, 1).ok).toBe(false)
    expect(hire([], 'nobody', 20, 1).ok).toBe(false)
  })
  it('解僱後名額空出', () => {
    const r = hire([], EMPLOYEES[0].id, 20, 1)
    if (!r.ok) throw new Error('hire failed')
    expect(fire(r.staff, EMPLOYEES[0].id)).toEqual([])
    expect(fire(r.staff, 'nobody')).toEqual(r.staff)
  })
})

describe('存檔', () => {
  const base = () => toSave(newGame({ shopName: 'x', startMonth: 1, term: 'year' }, Math.random), 1)
  it('員工名冊可存取；舊存檔沒有欄位視為空', () => {
    const staff = [{ id: EMPLOYEES[0].id, wage: 25, hiredDay: 2 }]
    expect(parseSave(JSON.parse(JSON.stringify({ ...base(), staff })))?.staff).toEqual(staff)
    const { staff: _s, ...old } = base()
    expect(parseSave(old)?.staff).toEqual([])
  })
  it('壞資料不通過', () => {
    const id = EMPLOYEES[0].id
    expect(parseSave({ ...base(), staff: [{ id: 'nobody', wage: 20, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ id, wage: 0, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ id, wage: 20, hiredDay: 0 }, { id, wage: 20, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: 'x' })).toBeUndefined()
  })
})
