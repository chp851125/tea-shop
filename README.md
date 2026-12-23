# 巷口茶舖物語

手搖飲經營遊戲：自己調配飲料、定價、招攬客人，把一台路邊攤車經營成名店。

**線上遊玩**：<https://chp851125.github.io/tea-shop/>（以電腦瀏覽器為主）

## 玩法

1. **調配**：選茶底、材料、份量、糖度與冰熱，上架前可以免費請 4 位試飲員試喝。
2. **定價上架**：價目表會列出成本、利潤與評價，定太貴會影響評分與銷量。
3. **開店招攬**：連點街上的行人，點 2–5 下他才會給答案。每個人都能招攬，但排隊太長客人會走掉。
4. **看評語**：客人的喜好是隱藏的，靠評分與評語推敲，也能藉此找出 80 組經典配方。
5. **升級**：達到月營業額、知名度、口碑與清潔度門檻就能升級店鋪，解鎖新材料與設備。

另外還有商店與道具、行銷與維護、員工面試、隨機事件、流行風潮、定期比賽與成就。
共有住宅區、文教區、商業區、工業區四個地區，四區都達到 LV5 後開放飲料大賽，獲勝即破關。

進度只在按「儲存」時寫入瀏覽器（5 個存檔格），換瀏覽器或清除網站資料後不會保留。

## 開發

使用 Vite、TypeScript、React，建議 Node.js 22（與自動部署相同）。

```sh
npm ci             # 安裝套件
npm run dev        # 開發伺服器
npm test           # 測試
npm run build      # 型別檢查與正式建置
npm run slice-art  # 把 art/ 的原圖去背、切割後輸出到 public/art/
```

合併到 `main` 後，GitHub Actions 會自動測試、建置並部署到 GitHub Pages。

## 專案結構

| 位置 | 內容 |
|---|---|
| `src/data/` | 材料、客群、地區、事件等數值，純資料 |
| `src/game/` | 評分、經濟、營業等規則，與 React 無關的純函式，測試檔放在旁邊 |
| `src/components/` | 畫面 |
| `src/sim/` | 整局平衡模擬 |
| `art/` | 美術原圖 |
| `public/art/` | 切好的遊戲用圖，由 `npm run slice-art` 產生，不要手動修改 |

## 文件

- [CLAUDE.md](CLAUDE.md)：遊戲設計與工作規則
- [docs/balance.md](docs/balance.md)：平衡模擬的方法與結果
- [docs/gemini-art-prompts.md](docs/gemini-art-prompts.md)、[docs/gemini-characters.md](docs/gemini-characters.md)：產圖用的 prompt
- [docs/missing-art.md](docs/missing-art.md)：美術補圖狀態
