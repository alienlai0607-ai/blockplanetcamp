# 老師工具

「照片列印工具」由官網首頁「老師工具」與營隊頁「老師系統」直接連到 /teacher-tools/photo-print/，不需密碼。首頁的小島出發仍使用 assets/teacher-access.js 的通行碼和原站登入流程。

照片只在瀏覽器處理，沒有上傳或保存到伺服器。支援 JPG、PNG、WebP。A4 橫式分為四張 148.5 × 105 mm 的紙卡，先沿中線橫剪，再疊齊直剪。預覽與列印共用 two-cut.css，照片框一律置中。

- 預設照片框 132 × 92.4 mm，紙卡左右各留 8.25 mm，上下各留 6.3 mm。
- 若試印時邊緣被截掉，可開啟「加寬白邊」使用 127 × 88.9 mm，左右各留 10.75 mm，上下各留 8.05 mm。
- 以上是以 100% 列印計算的設計值。請選 A4 橫向、實際大小，關閉頁首頁尾及無邊界放大。先用一頁確認印表機的可印範圍和進紙偏移。

photo-print 為已建置靜態檔，來源位於相鄰 teacher-photo-print 專案的 app/、components/、official-export/。以 Node >=22.13 在該專案執行 `npx vite build --config official-export/vite.config.ts` 可重建此資料夾。重建前請同步免密碼入口、官網名稱、兩種留白和十字裁切設定，保留 two-cut.css 及其引用，並確認預覽和列印皆為四格置中。官網既有 GitHub Pages 發布流程不變。
