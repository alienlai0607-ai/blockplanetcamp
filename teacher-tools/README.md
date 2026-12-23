# 老師工具

官網首頁「老師工具」與營隊頁「老師系統」都可開啟「照片列印工具」（/teacher-tools/photo-print/）。首頁的小島出發與照片列印工具共用 assets/teacher-access.js 的 sessionStorage 通行密碼；關閉分頁後失效。照片工具直接開網址也會詢問密碼，並提供鎖定工具按鈕。沿用本站既有防誤觸密碼模式，並非伺服器權限系統。小島出發仍保留原站登入與密碼流程。

照片工具照片只在瀏覽器處理，沒有上傳或保存到伺服器。支援 JPG、PNG、WebP，A4 橫式分為四張 148.5 × 105 mm 的紙卡，每格置中一個 127 × 88.9 mm 的照片框。輔助線只畫在紙張中央，先橫剪，將兩半疊齊後再直剪。預覽與列印共用 two-cut.css。

photo-print 為已建置靜態檔，來源位於相鄰 teacher-photo-print 專案的 app/、components/、official-export/。以 Node >=22.13 在該專案執行 `npx vite build --config official-export/vite.config.ts` 可重建此資料夾。重建前請同步官網名稱與兩刀裁切設定，保留 two-cut.css 及其引用，並確認預覽和列印皆為四格置中。官網既有 GitHub Pages 發布流程不變。
