import type { StorageLike } from './save'

/** 瀏覽器的 localStorage；存取本身被禁止時會丟例外，由 save.ts 接住並當成「無法讀寫」。 */
export const appStorage: StorageLike = {
  getItem: (k) => window.localStorage.getItem(k),
  setItem: (k, v) => window.localStorage.setItem(k, v),
  removeItem: (k) => window.localStorage.removeItem(k),
}
