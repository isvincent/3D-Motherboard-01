# 主機板 3D 互動教室 Motherboard 3D Lab

以「電腦主機板教學」為核心的 3D 互動網頁。學生可以從全景探索主機板、點選零件近距離觀察、動手拆裝，並透過**語音導覽**與**開機流程示範**理解電力、韌體與資料如何在主機板上流動。

- 純前端靜態網站，不需要後端或建置工具
- 支援桌面、平板、手機（RWD），可安裝成 App 並離線使用（PWA）
- 介面與語音皆為繁體中文（臺灣用語）

---

## 功能特色

### 3D 場景
- 依 ATX 規格（30.5 × 24.4 cm）建模的主機板，所有模型、貼圖都由程式即時產生，不需要外部模型檔
- **13 個可互動零件**：CPU 與散熱器、記憶體、VRM 供電模組、24-pin／8-pin 電源接頭、電源供應器、PCIe 與顯示卡、M.2 SSD、晶片組、SATA、後方 I/O、BIOS 與 CMOS 電池、前面板電源鍵、螢幕
- 點選零件：高亮顯示、鏡頭平順移動，並顯示名稱、用途、重點觀念與可操作功能
- **爆炸圖**：可拆零件依安裝層次抬起

### 語音教學
- 導覽員「小晶」會朗讀零件介紹，並同步顯示**字幕**、嘴巴開合動畫
- **導覽課程**：依「電力 → 運算 → 資料 → 輸出」順序講解 13 個零件，講完一個自動走到下一個，最後接著示範完整開機流程
- 開機示範的每個步驟都有語音解說，系統會等解說講完才進入下一步
- 異常狀況（缺記憶體、過熱降頻等）也會語音提醒
- 可調整語速、選擇聲音；優先使用臺灣華語（zh-TW）聲音
- 資訊卡上的「🔊 朗讀」可單獨朗讀任一零件

### 開機流程示範與實驗台
- 8 個步驟：按下電源鍵 → PSU 送電 → VRM 降壓 → 讀取 BIOS → POST 偵測記憶體 → 初始化顯示 → 偵測儲存裝置 → 載入作業系統
- 播放、暫停、重播，可切換鏡頭跟隨
- 不同顏色的粒子代表電力、韌體、資料、畫面、儲存的流向
- 改變一個條件，直接觀察結果：

| 改變的條件 | 觀察到的結果 |
|---|---|
| 拉高 CPU 負載 | 溫度、風扇轉速、時脈、功耗上升，VRM 電感發光變亮 |
| 關閉 CPU 風扇 | 溫度升到 95°C，CPU 自動降頻 |
| 拆下散熱器再開機 | 數秒內過熱保護關機 |
| 記憶體 0 條 | 停在 DRAM 燈號並發出長嗶聲 |
| 記憶體 1／2／4 條 | 單通道／雙通道頻寬變化 |
| 取出 CPU、SSD | 停在 CPU、BOOT 燈號 |
| 拔電源線、關閉 PSU | 按電源鍵沒有反應；開機中拔線立即斷電 |
| 移除顯示卡 | 畫面改由主機板 HDMI（內建顯示）輸出 |
| 取下 CMOS 電池 | 開機畫面提示設定已重置、時間被重設 |

### 儀表板與螢幕
- 右側儀表板與場景中的螢幕同步顯示：CPU 溫度、風扇轉速、時脈、整機功耗、記憶體頻寬、Debug 燈號
- 螢幕會顯示 POST 畫面、系統監控（含溫度歷史曲線）或 BIOS 硬體監控畫面

### 音效
- 風扇聲隨轉速變化、POST 嗶聲與錯誤嗶聲；預設關閉，按「音效」後才播放

> 數值為教學用的簡化模型，用來呈現因果關係，不代表特定產品的實際規格。

---

## 操作方式

| 動作 | 電腦 | 手機／平板 |
|---|---|---|
| 旋轉視角 | 滑鼠左鍵拖曳 | 單指拖曳 |
| 縮放 | 滾輪 | 雙指開合 |
| 平移 | 右鍵拖曳 | 雙指拖曳 |
| 選取零件 | 點選物件或編號標籤 | 點選物件或編號標籤 |
| 回到全景 | 「回到全景」或 `Esc` | 「⌂」按鈕 |
| 播放／暫停開機 | 空白鍵 | 儀表板按鈕 |
| 導覽上一個／下一個 | `←` `→` | 資訊卡按鈕 |

手機版的資訊卡可按「▾」收合，方便觀看模型；儀表板可從底部展開。

---

## 專案結構

```
motherboard-3d-lab/
├── index.html              # 首頁（版面、按鈕、儀表板、PWA 標籤）
├── manifest.webmanifest    # PWA 設定（名稱、圖示、顏色、捷徑）
├── sw.js                   # Service Worker（離線快取）
├── css/
│   └── style.css           # 樣式與 RWD（桌面／平板／手機直橫向／安全區域）
├── js/
│   ├── main.js             # 3D 場景、零件、開機流程、熱模型、介面
│   ├── voice.js            # 語音教學模組（Web Speech API）
│   └── pwa.js              # Service Worker 註冊、安裝按鈕、更新提示
├── icons/
│   ├── favicon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-512.png
│   └── apple-touch-icon.png
├── .nojekyll               # 讓 GitHub Pages 直接提供檔案
├── .gitignore
└── README.md
```

## 使用技術

| 技術 | 用途 |
|---|---|
| [Three.js](https://threejs.org/) 0.160.0 | 3D 繪圖、OrbitControls 鏡頭操作、RoomEnvironment 環境光 |
| Web Speech API（speechSynthesis） | 語音教學朗讀 |
| Web Audio API | 風扇聲與嗶聲（程式合成，不需音檔） |
| Canvas 2D | 主機板走線貼圖、螢幕畫面 |
| Service Worker、Web App Manifest | PWA 安裝與離線使用 |

Three.js 由 jsDelivr CDN 以 ES Module 載入（`index.html` 中的 import map），沒有其他外部套件。

---

## 本機執行

本專案使用 ES Module 與 Service Worker，**必須透過網頁伺服器開啟**（直接雙擊 `index.html` 會被瀏覽器擋下）。

任選一種方式，在專案資料夾執行：

```bash
# Python 3
python -m http.server 8080

# 或 Node.js
npx serve .
```

然後開啟 <http://localhost:8080>。

> 第一次開啟需要連網下載 Three.js；之後 Service Worker 會快取所有檔案，離線也能使用。

---

## 上傳到 GitHub 並發布（GitHub Pages）

1. 在 GitHub 建立新的儲存庫，例如 `motherboard-3d-lab`
2. 在專案資料夾執行：

   ```bash
   git init
   git add .
   git commit -m "主機板 3D 互動教室"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/motherboard-3d-lab.git
   git push -u origin main
   ```

3. 到儲存庫的 **Settings → Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，按 Save
4. 約 1 分鐘後即可從 `https://<你的帳號>.github.io/motherboard-3d-lab/` 開啟

GitHub Pages 使用 HTTPS，PWA 安裝與離線功能都能正常運作。所有路徑都是相對路徑，放在子資料夾也不需要修改。

### 更新網站

網站檔案採「網路優先」，推送後使用者重新整理就會看到新版本。建議同時把 `sw.js` 開頭的 `VERSION`（例如 `mb3d-v3` → `mb3d-v4`）加 1，清除舊的離線快取；已安裝的使用者會看到「有新版本」提示並自動重新整理。

---

## 安裝成 App（PWA）

- **電腦（Chrome／Edge）**：網址列右側的安裝圖示，或頁面上方的「⤓ 安裝」按鈕
- **Android（Chrome）**：選單 →「安裝應用程式」或「加到主畫面」
- **iPhone／iPad（Safari）**：分享 →「加入主畫面」

安裝後長按 App 圖示可使用「開始導覽課程」捷徑（支援的系統）。

---

## 瀏覽器支援

| 功能 | Chrome／Edge | Safari（iOS 16.4+／macOS） | Firefox |
|---|---|---|---|
| 3D 場景 | ✅ | ✅ | ✅ |
| 語音教學 | ✅ | ✅ | ⚠️ 依系統是否安裝中文語音 |
| PWA 安裝 | ✅ | ✅（加入主畫面） | ⚠️ 僅 Android |

### 語音教學沒有聲音？

- 語音需要使用者先點過頁面才能播放，請按上方「語音」按鈕開啟
- 系統需要有中文語音：
  - **Windows**：設定 → 時間與語言 → 語音 → 新增語音 →「中文（台灣）」
  - **macOS／iOS**：設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（台灣）
  - **Android**：設定 → 文字轉語音輸出 → 安裝中文語音資料
- 在「⚙ 說明」中可選擇聲音、調整語速並試聽

---

## 自訂與擴充

- **零件介紹文字**：`js/main.js` 的 `DEFS` 陣列（`name`、`role`、`facts`、`tip`）
- **開機步驟與語音解說**：`js/main.js` 的 `STAGES` 陣列（`name`、`talk`、`dur`）
- **導覽順序**：`js/main.js` 的 `TOUR` 陣列
- **配色**：`css/style.css` 開頭的 CSS 變數
- **除錯**：網址加上 `?debug`，可在主控台使用 `__mb`（例如 `__mb.tick(10)` 快轉模擬 10 秒）
