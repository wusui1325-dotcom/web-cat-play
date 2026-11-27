# web-cat-play

沉浸式線上擼貓模擬網頁，部署於 Cloudflare Pages。

- **線上體驗**：https://cat.wusper.com （備用：https://web-cat-play.pages.dev）
- **開源授權**：MIT License

## 特色

- **極簡沉浸畫面**：全螢幕無干擾互動舞台，只保留必要的功能按鈕、素材來源與版權標識。
- **現代黑白平面流線體 UI**：介面控制列與彈窗採用純黑白平面膠囊設計，每個按鈕與項目均配備獨立線條圖示；貓咪本身與撫摸互動回饋保留自然色彩與溫暖動態。
- **5 大即時貓咪來源與極速預載**：同時串接 TheCatAPI、CATAAS、Wikimedia Commons、iNaturalist 與 Placecats，採多源競速（`Promise.any`）、批次抓取、尺寸最佳化與 3 隻預解碼佇列，大幅縮短載入與換貓等待時間。
- **多手勢互動與視角控制**：
  - **點擊（Tap / Click）**：輕拍彈跳回饋、波紋與愛心粒子，播放純淨真實貓叫錄音。
  - **長按（Hold）**：進入懷抱呼嚕狀態、呼吸脈動與呼嚕波紋，漸入播放真實貓咪呼嚕錄音。
  - **拖動（Drag / Stroke）**：絲滑撫摸光軌、微傾視差與粒子回饋，依撫摸節奏動態調整真實呼嚕音量。
  - **雙指縮放與雙指移動視角（Pinch & Pan）**：原生 Touch Events 支援雙指捏合縮放貓咪大小、雙指同時按住並拖動自由移動視角（桌面端支援滾輪縮放、Shift+拖動／中鍵拖動平移與一鍵重設視角）。
- **AR / Live 實景場景模式**：一鍵開啟裝置相機作為即時實景背景（支援切換前／後鏡頭），可搭配雙指縮放與移動將貓咪擺放於真實空間中互動；相機畫面全程僅於本機瀏覽器即時顯示。
- **100% 純淨真實貓咪錄音（零 Web Audio 合成）**：所有貓叫與呼嚕聲皆來自真實錄音檔並透過原生 HTML5 `<audio>` 播放，完全不使用 Web Audio API 合成聲音。

## 素材來源與授權（Credits）

### 即時影像 API（5 大公開來源）
- [TheCatAPI](https://thecatapi.com/) — 隨機高畫質貓咪圖片與 GIF 動態
- [CATAAS (Cat as a Service)](https://cataas.com/) — 隨機貓咪圖片與 GIF 動態
- [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Felis_silvestris_catus) — 開放授權真實家貓攝影集
- [iNaturalist](https://www.inaturalist.org/taxa/118552-Felis-catus) — 公民科學家真實貓咪觀察影像（Felis catus）
- [Placecats](https://placecats.com/) — 精選極速貓咪寫真集

### 純淨真實貓咪錄音（Wikimedia Commons）
所有音檔已裁切去噪並轉檔為通用 MP3 存放於 `audio/`：
- `audio/cat-meow-1.mp3` — [2015-11-24.νιαούρισμα.Νιάου.noise reduced.flac](https://commons.wikimedia.org/wiki/File:2015-11-24.%CE%BD%CE%B9%CE%B1%CE%BF%CF%8D%CF%81%CE%B9%CF%83%CE%BC%CE%B1.%CE%9D%CE%B9%CE%AC%CE%BF%CF%85.noise_reduced.flac) by Tsester ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/))
- `audio/cat-meow-2.mp3` — [Meow of a Siamese cat - freemaster2.wav](https://commons.wikimedia.org/wiki/File:Meow_of_a_Siamese_cat_-_freemaster2.wav) by freemaster2 ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/))
- `audio/cat-meow-3.mp3` — [Felis silvestris catus meows.ogg](https://commons.wikimedia.org/wiki/File:Felis_silvestris_catus_meows.ogg) by Tobias Puderer ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/))
- `audio/cat-meow-4.mp3` — [Weibliche Britisch Kurzhaar will Futter C1277 MIAUEN.wav](https://commons.wikimedia.org/wiki/File:Weibliche_Britisch_Kurzhaar_will_Futter_C1277_MIAUEN.wav) by PantheraLeo1359531 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))
- `audio/purr-1.mp3` — [Whiskers' purr edit.ogg](https://commons.wikimedia.org/wiki/File:Whiskers%27_purr_edit.ogg) by Adam Cuerden, edited by X! (Public Domain)
- `audio/purr-2.mp3` — [Purring cat bertie.ogg](https://commons.wikimedia.org/wiki/File:Purring_cat_bertie.ogg) by jim_mowatt (Public Domain)
- `audio/purr-3.mp3` — [Purring cat.oga](https://commons.wikimedia.org/wiki/File:Purring_cat.oga) by Mysid (Public Domain)

## 本地預覽

純靜態網站，無需建置步驟：

```bash
python3 -m http.server 8080
```

開啟 `http://localhost:8080` 即可體驗（AR 相機功能需於 `localhost` 或 `https://` 環境下使用）。
