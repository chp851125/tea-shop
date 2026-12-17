// 實際營業時，價格、溫度、喝膩的評語（口味與搭配沿用 comments.ts）。每種至少 2 句。

export type OrderCommentKind = 'priceHigh' | 'tempTooCold' | 'tempTooHot' | 'bored' | 'leak'

export const ORDER_COMMENTS: Record<OrderCommentKind, readonly string[]> = {
  priceHigh: [
    '這個價錢也太敢開了吧。',
    '好喝是好喝，但這價格有點心痛。',
    '貴了點，下次可能會猶豫。',
  ],
  // 冰飲遇到冷天
  tempTooCold: [
    '這種天氣還給我冰的，手都凍僵了。',
    '好冷……早知道點熱的。',
    '天氣這麼涼，喝冰的有點受不了。',
  ],
  // 熱飲遇到熱天
  tempTooHot: [
    '這麼熱的天喝熱飲，整個人都冒汗了。',
    '太熱了，應該點冰的才對。',
    '大熱天還喝熱的，我自找的。',
  ],
  bored: [
    '又是這杯……有點喝膩了。',
    '最近天天喝這個，想換換口味。',
    '還是好喝，只是新鮮感沒了。',
  ],
  // 封膜沒封好
  leak: [
    '杯子漏了，沾了我一手。',
    '封膜沒封好，飲料灑出來了。',
    '拿起來才發現杯底在滴水……',
  ],
}
