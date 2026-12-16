import { describe, expect, it } from 'vitest'
import { add } from './sanity'

describe('sanity', () => {
  it('add 可正常相加', () => {
    expect(add(1, 2)).toBe(3)
  })
})
