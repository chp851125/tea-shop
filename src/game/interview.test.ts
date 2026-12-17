import { describe, expect, it } from 'vitest'
import { EMPLOYEES, FIT_WAGE_MULT } from '../data/employees'
import { MAX_STAFF } from '../data/recruit'
import { answerCounter, availableApplicants, askQuestion, fire, hire, hiredCount, newHired, starterStaff, totalStaffWage, wageAfter } from './interview'
import { newGame } from './run'
import { parseSave, toSave } from './save'

const withCounter = EMPLOYEES.find((e) => e.questions.some((q) => q.counter))!
const qi = withCounter.questions.findIndex((q) => q.counter)
const withoutCounter = EMPLOYEES.find((e) => e.questions.some((q) => !q.counter))!
const nqi = withoutCounter.questions.findIndex((q) => !q.counter)

describe('可面試的人選', () => {
  it('沒有員工時，20 位全部可選', () => {
    expect(availableApplicants([])).toHaveLength(EMPLOYEES.length)
  })
  it('已在職的不會出現，其他人不變；解僱後又出現', () => {
    const h = hire([], EMPLOYEES[0].id, 10, 4)
    expect(h.ok).toBe(true)
    if (!h.ok) return
    expect(availableApplicants(h.staff).map((e) => e.id)).toEqual(EMPLOYEES.slice(1).map((e) => e.id))
    expect(availableApplicants(fire(h.staff, EMPLOYEES[0].id))).toHaveLength(EMPLOYEES.length)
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
    let staff = starterStaff()
    for (let i = 0; i < MAX_STAFF; i++) {
      const r = hire(staff, EMPLOYEES[i].id, 20 + i, 1)
      expect(r.ok).toBe(true)
      if (r.ok) staff = r.staff
    }
    expect(totalStaffWage(staff)).toBe(60 + Array.from({ length: MAX_STAFF }, (_, i) => 20 + i).reduce((a, b) => a + b))
    expect(hiredCount(staff)).toBe(MAX_STAFF)
    expect(hire(staff, EMPLOYEES[0].id, 20, 1).ok).toBe(false)
    expect(hire(staff, EMPLOYEES[MAX_STAFF].id, 20, 1).ok).toBe(false)
    expect(hire([], 'nobody', 20, 1).ok).toBe(false)
  })
  it('基本員工不佔名額、不能解僱', () => {
    const staff = starterStaff()
    expect(hiredCount(staff)).toBe(0)
    expect(fire(staff, 'starter_order')).toEqual(staff)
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
    const staff = [...starterStaff(), newHired(EMPLOYEES[0].id, 25, 2, 'shake')]
    expect(parseSave(JSON.parse(JSON.stringify({ ...base(), staff })))?.staff).toEqual(staff)
    const { staff: _s, ...old } = base()
    expect(parseSave(old)?.staff).toEqual(starterStaff())
  })
  it('壞資料不通過', () => {
    const id = EMPLOYEES[0].id
    expect(parseSave({ ...base(), staff: [{ id: 'nobody', wage: 20, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ id, wage: 0, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ id, wage: 20, hiredDay: 0 }, { id, wage: 20, hiredDay: 0 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: 'x' })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ ...newHired(id, 20, 0), fatigue: 101 }] })).toBeUndefined()
    expect(parseSave({ ...base(), staff: [{ ...newHired(id, 20, 0), post: 'boss' }] })).toBeUndefined()
  })
})
