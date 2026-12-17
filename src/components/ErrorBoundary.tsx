import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** 出錯時回到標題，並帶一段說明 */
  onFail: (message: string) => void
}

/** 遊戲畫面出錯（例如存檔內容雖通過驗證卻讓畫面當掉）時，退回標題而不是整頁空白。 */
export default class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
    this.props.onFail('遊戲畫面發生錯誤，已回到標題。如果是讀取存檔後出現，該存檔可能有問題。')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
