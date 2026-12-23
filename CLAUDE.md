# Hulken JP Weekly Report — Project Guide for Claude

## What this project is

A static, single-page-per-week HTML report site (`廣告成效週報`) for Hulken JP, covering Meta / Google / Amazon / Rakuten / KOL ad performance. Each week produces one self-contained HTML file (no build pipeline, no framework — plain HTML/CSS/JS with the week's numbers hardcoded into `<script>` blocks). The site is published two ways:

- **Production (protected):** Cloudflare Pages → `https://hulkenjp.pages.dev`, gated by Cloudflare Access (Zero Trust) so only `@wakazocorp.com` emails can view it.
- **GitHub Pages is intentionally disabled** (Settings → Pages → Source: None). Do not re-enable it without asking the user — it would create an unprotected public mirror of the same content, defeating the Access gate.

Project root on the user's machine:
```
/Users/leo_zen/Documents/Claude/Projects/Hulken Weekly Report/
```

GitHub repo: `leo4help/hulkenjp`, branch `main`. **Account isolation rule (hard constraint):** the user owns a second GitHub account (`leo-mkter`) used for a different client. Never suggest adding `leo-mkter` as a collaborator on this repo, or otherwise cross-permission the two accounts — the user has explicitly rejected this in the past. All auth for this repo should stay scoped to `leo4help` only (fine-grained PAT scoped to just this repo, if a token is needed).

---

## ⭐ 資料來源：KOL 授權金／授權資料／原廠標記／檔期 → 需求 Brief 系統 export（2026-12-02 使用者定案，優先於下方所有段落）

**Bridge 停用的分頁：** `KOL_cost_data`、`KOL授權金`、`Meta 素材表（查看標記用）`（下方提到這三個分頁的舊說明一律作廢）。
**Bridge 仍使用：** `Claude_Analysis_Data`（歷史 Meta／Google 數據）、`Bot_樂天流量`（樂天工作階段備援）。資料不完整要留警示（見下方）。

**下載**（每週一次，存進週資料夾）：
```
B=https://hulken-meta-launch.hulkenjp.workers.dev/export; K=<金鑰>
for f in status kol_daily_cost kol_periods meta_creatives checks; do curl -sf -H "Authorization: Bearer $K" "$B/$f.csv" -o "<週資料夾>/brief_$f.csv" || echo "FAIL $f"; done
```
- 金鑰：**一律讀專案的 `.secrets/hulken_export_key`**（使用者 2026-12-02 確認；gitignored；原檔在 Mac 的 `~/.hulken/export_key`，device_bash 讀不到）。讀法 `K=$(tr -d '\n\r ' < .secrets/hulken_export_key)`。金鑰**絕不印出、不寫進任何其他檔案或報告**。
- 網路允許清單已加 `*.hulkenjp.workers.dev`。
- **任何一支失敗（401＝金鑰錯）就停下來告訴使用者，不要用估計值補。**

**各檔用途：**
1. `kol_daily_cost`（每天一列；欄位 date, ref_row, kol_id, kol_name, ad_name(A:KOL-slug_), ad_name_row, period_id, cost, auth_end, source）
   - 已含全部歷史（source＝legacy：Bridge 舊表凍結；system：系統依期間計算），不再混用 Bridge。
   - 本週 KOL 授權金攤提＝本週 date 的 cost 加總（可加 `?from=YYYY-MM-DD&to=YYYY-MM-DD`）。
   - 對應 Meta 廣告一律用 Row：廣告名稱 `R:<Row>` ＝ ref_row；不再比對 slug 拼法，`license_row_fix`／`name_alias` 等手動對照表不再需要。
   - ref_row 空白的只有 2026/1～2 月、早於需求表的 6 段 → 用 ad_name 對應廣告名稱開頭（例 `A:KOL-Noponopisu_`）。
2. `kol_periods`（每段授權一列：授權／延長／續約／無期限；欄位 period_id, kol_id, kol_name, slug, ref_row, kind, is_primary, start_date, end_date, open_ended, fee, fee_note, cost_start, cost_end, days, daily_cost, state, days_to_end, can_reuse, renew, negotiable, note）
   - all.html 第一波授權金＝每位 KOL `is_primary=1` 的 fee。
   - 續約分析：`days_to_end` 0～10 且 `state=執行中`。
   - state 由期間自動算（待執行／執行中／無期限使用中／結束日未定／已結束），**不要再自己解析授權期間文字**。can_reuse=1 能持續使用素材；negotiable=1 結束後可洽談。
3. `meta_creatives`（row 為唯一鍵）
   - `origin_tag`＝原廠標記（KOL／原廠／wakazo／日廠-Wack 等）；`season`＝檔期（由 Campaign 名稱 Z: 同步，例 黑五、再入荷；取代 build_v2_week_data.py 的 CAMPAIGN_NOTES 字串比對）；`ad_z`＝廣告名稱 Z:。
   - `is_reuse=1`＝「二次利用」：網紅授權影片由我們的 IG 當一般素材 PO 出，沒有新的授權金；分析時可與 KOL 合作廣告分開看。
4. `checks`（資料問題清單，level: error／warn／info）
   - 週報只列 error 和 warn 的筆數，提醒使用者到 KOL 價碼頁「待確認」處理，**不要自己修正**。
   - 已知早期斷點（2026 上半年廣告名稱沒有 R:、早期 KOL 廣告沒有授權資料）是永久 warn，對每週數字與 8 週趨勢沒有影響，不必每週提。
5. `status`（各資料的 data_updated_at）
   - `meta_creatives` 或 `kol_periods` 超過 7 天沒更新 → 報告留一行警示。

**規則：**
- 無期限授權：授權金攤到開始後 30 天（系統已算好）。延長、續約各自一段；無償延長 fee=0，不加授權金。
- 含授權金 ROAS 的計算方式不變，只換資料來源。
- 新 KOL 的 Row 會在 Caro 送出需求時自動補上；本週有授權金但 ref_row 空白的 KOL → 在報告提醒使用者。

**首次照此流程跑時（尚未執行）要回報：** 本週 KOL 授權金攤提總額（legacy／system 各多少）、checks 的 error／warn 筆數、各資料的 data_updated_at，讓使用者核對。
**待改的腳本（✅ W48 已完成）：** `build_mcp_bridge.py`（授權金列改讀 brief_kol_daily_cost、原廠標記改讀 brief_meta_creatives）、`update_kol_license_calc.py`（firstWave 改讀 brief_kol_periods 的 is_primary fee）、`build_v2_week_data.py`（檔期改讀 meta_creatives.season；移除 license_row_fix／name_alias 依賴）、續約分析改用 kol_periods。2026-12-02 已測試 export 可下載（當時為舊版檔名 kol_licenses，實際以本段 kol_periods 為準）。

## ⚠️ W41 起的新流程（2026-10-14，優先於下方舊步驟中衝突的部分）

**⭐ W44 起的每週輸入（2026-11-04 定案，優先於下面所有舊清單；缺任何一項先停下來問使用者，不要做完才說）：**
1. `Hulken_Claude_Bridge.xlsx`（使用者放進週資料夾），需要其中三個分頁（2026-11-04 定案）：　**（2026-12-02 起作廢：這三個分頁改由需求 Brief 系統 export 提供，見上方⭐段落）**
   - `KOL_cost_data`：**授權金攤提以此為準**（Start Date＝當天、AD Name＝`A:KOL-xxx-<Row>_`、Cost＝當天攤提；表內有未來日期，只取本週）。驗證：1/16–11/04 與舊的 Claude_Analysis_Data 攤提列／歷史快取逐日逐人完全一致（差 0）。攤提＝費用 ÷ 實際付費期間天數；「無延長費續約」只延長授權期間不加錢，所以不要用 `KOL授權金` 的授權期間欄自己算。
   - `KOL授權金`：授權金計算機 firstWave、授權到期／待執行追蹤。
   - `Meta 素材表（查看標記用）`：原廠標記對照（MCP 沒有這欄）。
   `Claude_Analysis_Data` 分頁已不需要（有也只會用到 week-start 之前的列）。
2. **Meta、Google 用 MCP 抓**，**Shopify 用 MCP 抓**（做法見下方兩段）。Meta MCP 在雲端可直接用；Google Ads MCP 掛在使用者電腦的 device（`mcp__remote-devices__google-ads__*`），電腦沒連上就抓不到 → 停下來問。
3. **Amazon**：`Sponsored_Products_SearchTerm_*.csv` 一週一檔（Amazon MCP 申請中，拿到之前照舊讀檔）。檔名常是匯出日（例 `..._Nov_4_2026.csv`），確認總額與前幾週同量級後改名 `..._<起>_<迄>.csv`，複製一份到 `amazon_data/`。
4. **樂天**：有投放才需要檔案（格式未定，第一次收到要先看格式、補 loader）；使用者事先說「本週沒有投放」就跳過，建置後把 `#channelNote` 改成「樂天本週未投放」。樂天目前**沒有可用的廣告數據 MCP**（2026-11-04 查過：社群做的 RMS MCP 只有訂單／商品／庫存，RPP 廣告報表官方公開 API 沒有提供），要串接得先確認 RMS WEB SERVICE 契約是否開放 RPP 報表。

**寫建議前先查到期日（使用者 2026-11-04 要求，硬性）：** 用 Meta MCP `ads_get_ad_entities` level=adset、fields name, campaign_name, end_time, effective_status（time_range 近兩週、amount_spent>0）查每支素材廣告組合的結束日，並對照 `KOL授權金` 的授權期間。已到期或活動已暫停的素材，不可建議「恢復／加碼／再看一週」；快到期的要寫出到期日、建議以銜接新素材為主。KOL 素材多半是授權到期才關（例 W44 otona-179 10/29、isuka-180 10/31 到期），不是表現差。

**每週建置順序（W44 起）：** ⚠️ 先推進快取：`update_cache_incremental.py --bridge <上週資料夾>/Hulken_Claude_Bridge_mcp.xlsx --new-cutoff <本週起始日>`（上週的媒體數據只存在上週的 _mcp 檔，Bridge 不再有）→ Meta MCP → `scripts/mcp_to_csv.py meta`（雲端跑）→ Google MCP → `mcp_to_csv.py google` → 兩份 CSV 寫回週資料夾 → `scripts/build_mcp_bridge.py` 合成 `Hulken_Claude_Bridge_mcp.xlsx` → 新素材 Row 沒有原廠標記／命名不合規（例 A:KOL_B:名稱）先問使用者 → Amazon 改名 → Shopify MCP 合併 → `build_weekly_report.py` → `build_shopify_section.py` → 寫 insights.json 後重跑兩支 → all.html 三支腳本 → manifest／weeks → 新 Row 縮圖用 Meta MCP 下載 → 瀏覽器檢查 → 給 push 指令。

**（以下為 W41–W43 舊清單，保留作歷史參考）每週資料夾應有的檔案（缺一就先停下來提醒使用者補上，不要做完分析才說；使用者若事先說「本週沒有 X」才跳過）：**
1. `Hulken_Claude_Bridge.xlsx`（Meta / Google / KOL 授權金，同以往）
2. Amazon：`Sponsored_Products_SearchTerm_*.csv`（Sponsored Products 搜尋字詞報表，**一週一檔**，涵蓋該報告週 週四～週三）。Amazon 後台的 Lifetime 報表沒有日維度，所以使用者改成每週下載一份。收到後改名為 `Sponsored_Products_SearchTerm_<起>_<迄>.csv`，放一份在當週資料夾、一份在 `amazon_data/`（gitignored；跨週累計排除建議要用）。W41 一次補齊了 8/13 起的 9 週歷史。注意：後台匯出上限 300 列（依花費排序，最後一列約 ¥75），與以前 Weekly Report Manual 口徑相同（W40 金額逐元吻合）。
3. Shopify：**W42 起改用 Shopify MCP 抓（見下方），不再需要使用者下載**；舊做法是 `Leo Report - <起> - <迄>.csv`（只含近一個月），與上週的 `SP - 2026-01-01 - ... (merged).csv` 合併（重疊日以新檔為準、排除報告週之後的日期）再跑 `build_shopify_section.py`。
4. 樂天：檔名未定（使用者會放進資料夾）。**第一次收到時要先看格式**，在 `build_weekly_report.py` 的 `_channel_frames_from_data()` 補 loader（目前收到 `--rakuten-cur` 會直接報錯提醒），AD Type 一律寫「無法區隔」。

**W44 起 Meta／Google 改用 MCP（2026-11-04，使用者要求；Amazon 仍讀檔、Shopify 用 MCP、樂天依當週）：**
- **Meta**（帳號 846388628312382「HULKEN Japan」）：`ads_get_ad_entities` level=ad、time_increment="1"、time_range＝本週、filter amount_spent>0、limit 1000；欄位 name, campaign_name, adset_name, amount_spent, impressions, link_click, omni_purchase, offsite_conversion_fb_pixel_purchase_values, purchase_roas, omni_add_to_cart。結果太大會存成檔案，用 scratchpad 的整理腳本轉 CSV（`2026W44/mcp_meta_<起>_<迄>.csv`）。**W43 驗證：逐日花費／購買／營收／點擊／曝光／加購與 Bridge（Ads Manager 匯出）完全一致**（只差晚入帳的少量花費）。
- **Google**（customer 4550430444）：device 上的 google-ads MCP `search_search`，resource=campaign、segments.date 逐日；購買／營收**必須用 `metrics.conversions_by_conversion_date` / `conversions_value_by_conversion_date`**（Bridge 是這個口徑，W43 逐日一致；`metrics.conversions` 對不上）。cost_micros ÷ 1e6。存成 `mcp_google_<起>_<迄>.csv`。
- **Bridge 仍要提供三樣（2026-11-04 改為 `KOL_cost_data` 分頁，見最上方輸入清單）**：原本是 `Claude_Analysis_Data` 裡本週的 KOL 授權金攤提列（goal '-'）、`KOL授權金` 分頁（計算機 firstWave；使用者說明攤提＝費用 ÷ 授權期間天數，W44 用表重算與攤提列相差 ≤¥2，R20、R90、R97、R114、R122 不一致是因為「無延長費續約」：授權期間欄寫的是續約後的總期間（例 R90 6/25~12/16），但費用只攤在原本付費的期間（R90 ¥297,570 攤在 6/25–7/24，之後為 0），所以不能直接用授權期間欄去除，仍以攤提列為準）、`Meta 素材表（查看標記用）`（原廠標記對照，MCP 沒有這欄）。Bridge 裡本週已無媒體列。
- `scripts/build_mcp_bridge.py` 把 Bridge＋兩份 MCP CSV 合成舊格式的 `Hulken_Claude_Bridge_mcp.xlsx`，之後所有腳本照舊用它當 `--bridge`。原廠標記：素材表有寫就照寫；表上空白且廣告名稱 A:KOL 開頭 → KOL（與舊 Bridge 一致）；其他空白 → NULL。
- **素材縮圖**：Meta MCP `ads_get_ad_entities`(object_ids, fields creative_id) → `ads_get_creatives`(thumbnail_url, child_attachments)。輪播用 `ads_get_ad_images`(hashes) 的 url 取原圖、縮成寬 228；影片（KOL 合作貼文）`ads_get_ad_videos` 查不到，只能用 thumbnail_url 的 64×64 縮圖（表格 34×60 顯示可接受，hover 大圖會糊）。fbcdn 網址有時效（oe 參數），一定要下載存成 `AD Images/<Row>.jpg`，不要把網址寫進報告。device 上可直接下載 fbcdn。
- W44 命名例外：Row212/213 廣告名稱原本是 `A:KOL_B:pon…`／`A:KOL_B:runa…`，使用者已在後台改成 `A:KOL-pon…`／`A:KOL-runa…`；NAME_ALIASES 加了 `A:KOL-212→A:KOL-pon-212`、`A:KOL-213→A:KOL-runa-213`（三支腳本都加）。runa-213 授權金 ¥0（使用者確認）。

**Shopify 資料改用 Shopify MCP（2026-10-21 驗證通過，使用者不用再下載 CSV）：** Shopify MCP 連的是 HULKEN® Japan（hulken-japan.myshopify.com，JPY／JST）。`FROM sales SHOW orders, total_sales TIMESERIES day SINCE <起> UNTIL <迄>` ＋ `FROM sessions SHOW sessions TIMESERIES day ...` 與使用者後台匯出的「Leo Report」CSV（日／工作階段數／訂單數／總銷售額）10/08–10/21 共 14 天逐日逐欄 100% 一致（總銷售額 = total_sales）。之後每週：用 MCP 抓「上週最後 7 天＋本週」的日資料（重抓上週，避免當時資料未定），寫成同格式 CSV 併入上週的 `SP - 2026-01-01 - ... (merged).csv`（重疊日以 MCP 新資料為準）→ 存成當週 `SP - 2026-01-01 - <週三> (merged).csv` → 照舊跑 `build_shopify_section.py`。週檢查清單裡的 Shopify 檔案改為「不需要」；只有 MCP 連不上時才請使用者手動下載。

- **W44（2026-11-04）：** 第一次用 MCP 建置（見上方）。 使用者建置後重新標記 TEST：180 → General（isuka 升級常態），187、190、191、201 → TEST。做法：重抓 Meta MCP（名稱是最新的）、重跑 build_mcp_bridge，並比照「重新匯出」把快取 10/22–10/28 這 5 個活動 70 列同步改名、重算 testFlag（備份 `_cache/bak_pre_W44_testfix.pkl.gz`）。以後使用者事後改 TEST 標記都這樣處理。快取推進到 cutoff 10/29（10/22–10/28 來自 W44 Bridge 的媒體列）。Google 11/1 起預算減半；10/29 Pmax 單日點擊 3,810、官網工作階段 9,772（CVR 失真）。
- **W43（2026-10-28）：** 樂天本週未投放（使用者事先告知），`#channelNote` 改寫成「樂天本週未投放」（建置後手動改字，重跑腳本會變回「本週未提供 樂天 資料」）。Shopify 用 MCP 抓 10/15–10/28（重抓的 10/15–10/21 只有 10/20、10/21 工作階段數差 1）。Amazon 匯出檔名是 `Sponsored_Products_SearchTerm_Oct_28_2026.csv`（匯出日，不是週期），總額 ¥83,724 與前幾週同量級，判定為單週後改名。新活動 `Row 195,196,197,198,199,200 | A:原廠_…_D:RT_Z:再入荷`（再入荷 RT，10/23 起，原廠標記 wakazo），一個活動含多個 Row，NameRow 依廣告名稱拆開正常。Google 轉換回填再次確認：W42 Google ROAS 報告時 6.81，W43 建置時（快取已用 W43 Bridge）為 7.31。快取推進：device 不能 rm，改用 `cp` 覆蓋舊檔，暫存的 new.* 移到 `_to_delete/`，舊版備份在 `_cache/bak_pre_W43.*`。
- **W42 TEST/General（2026-10-21）：** W42 Bridge 裡 10/08–10/14 仍是使用者 W41 改名前的舊活動名稱，已比照 W41 修正（90/119/169→General、92/180/184→TEST，91 格）後才併入快取；10/15 起的資料已是新名稱。

**Amazon 投放的是 AUTO Campaign（使用者 2026-10-21 說明）：** 活動層級無法區分品牌／非品牌，也不能分開調整品牌、非品牌的預算或出價。報表中的品牌／非品牌（品牌字、品牌ASIN、非品牌字、非品牌ASIN）是依搜尋字詞**事後分類**，只用來看流量組成與成效。寫 Amazon 建議時：不要寫「品牌預算加／減」「非品牌規模維持」「某品牌字降出價」這種需要手動活動才能做的動作；可行的槓桿是整體 AUTO 活動預算、否定關鍵字、排除產品（ASIN）。

**TEST 表加「原廠標記」欄（2026-10-24）：** Meta TEST 素材表（metaTestKol）比照常態素材表加 `tag` 欄位，`ensure_test_tag()` 會自動補欄（W42 已就地補上）；標記邏輯共用 `creative_tag()`。

**原廠標記顯示規則（使用者 2026-10-24 指定，硬性）：欄位寫什麼就顯示什麼，沒寫才顯示 NULL。** 直接取 Bridge／快取的 `原廠標記` 欄（當週眾數，當週無資料取上週），不可依廣告名稱或 isKOL 推斷、不可把未知值併成 NULL 或其他類別。目前出現過的值：KOL、原廠、原廠-kol、wakazo、wakazo-kol、日廠-COCO、日廠-TORI、日廠-Jeff、日廠-Wack。前端 `tagBadge()` 原本只認「KOL／原廠」，其他值（日廠-Wack、wakazo-kol…）都被顯示成 NULL，2026-10-24 已修成照實顯示，W31–W42 與 all.html 全部補上。

**名稱旁標記＋原廠標記篩選器（2026-11-04，使用者要求，模板永久功能）：** `build_weekly_report.py` 的 `ensure_rownotes_tagfilter()`：① 行銷活動名稱含 `CAMPAIGN_NOTES` 關鍵字的素材，在 Name-Row 旁加小標籤（目前 `再入荷` → 「再入荷」，資料存在 `const ROW_NOTES`，每週依本週＋上週活動名稱重算，三張素材表共用）；② Meta TEST、Meta 常態兩張表上方加「原廠標記」複選篩選器（選項依當週資料自動產生，空值算 NULL，預設全選，有全選／全部取消）；③ 常態表「總計」跟著篩選重算（`ensure_filtered_total()`；metaCreative 每列多帶 rev／pc／pr＝本週營收、上週同 NameRow 的 General 花費／營收，全選時直接用 metaCreativeTotal，數字與原本完全相同）。要加新的標籤只要在 `CAMPAIGN_NOTES` 加一組關鍵字。

**本週 Highlight（2026-11-04，W44 起，使用者要求放在最前面）：** `highlights.json`（key＝週起始日）登錄 title／lead／chart（labels、sublabels、series[{name, values, main}]、band、bandLabel，畫成 inline SVG 線圖）／bullets，`build_weekly_report.py` 透過 `scripts/week_highlight.py` 插在「廣告成效討論 — Overview」之前（nav 第一個），每週先移除舊的，只出現在登錄的那一週；已建好的週報可單獨跑 `python3 scripts/week_highlight.py --html <週報> --week <起始日>`。W44 內容：業績衰退集中在 10/30–11/1 週末三天（Shopify 每日銷售額 W44 vs W43 vs W42，依星期對齊）。Highlight 的**文字（標題、導言、重點）可線上編輯**：`_worker.js` 新增 `GET/PUT/DELETE /api/highlights`（D1 表 `highlights`／`highlights_history`，第一次呼叫自動建立；只有 `ALLOWED_EDITORS` 能寫，與 Insight 相同），頁面有「✎ 編輯文字」「還原原始版本」；圖表依數據產生不開放編輯。線上改過的週以 D1 為準，改 highlights.json 不會生效（同 Insight 的「線上版本優先」）。push 時加 `highlights.json`（改到 worker 時加 `_worker.js`）。

**專題檢討卡片（2026-10-28，W43 起）：** 使用者在其他對話做的專題調查（例：W43「10/28 業績驟降原因檢討」，claude.ai artifact，使用者自行開權限）用 `reports.json`（key = 週起始日）登錄：title／date／source／lead／items（status = find 確認、out 已排除、open 待確認）／url／cta／note。`build_weekly_report.py` 透過 `scripts/special_reports.py` 在 `#insight` 後面插入 `<section id="review">`「專題檢討」卡片＋nav 連結，並先移除模板帶來的舊卡片，所以只出現在登錄的那一週；已建好的週報可單獨跑 `python3 scripts/special_reports.py --html <週報> --week <起始日>` 就地更新。專題結論也要同步寫進當週 Insight（W43 加了「追蹤」列並修正 Meta／Shopify 建議，例：專題已排除商品組合與結帳流程，就不要再寫成缺貨推論）。W43 的專題原本是 claude.ai artifact（組織外無法分享），使用者決定改放在站內：`2026W43/hulken_week43_report-add.html`（從 artifact 原樣複製，只加了「← 回 W43 週報」連結；同受 Cloudflare Access 保護），卡片 url 用相對路徑、同分頁開啟。專題頁面放在對應週資料夾，命名 `hulken_week<N>_report-add.html`。push 時要加 `reports.json` 和專題頁面。 使用者更新 artifact 後要重新同步：讀新版 → 重做 add 頁（同樣只加回連結）→ 同步 reports.json 卡片與當週 Insight（W43 第二版把拆解改成「扣除 Google 廣告後六成轉換率／四成流量」、加入 BT vs RT 受眾差異、晚間流量確認來自 Pmax-260530，並更正「Meta 10/28 會歸因回補」——報表以轉換發生日記錄，不會回溯）。注意：`device_commit_files` 用同一個 stagedPath 再次寫入時曾寫回舊內容，覆蓋檔案要換新的 stagedPath 檔名，寫完用 sha256 核對。

**花費金額異常標記（2026-10-21）：** `build_weekly_report.py` 的 `ensure_cost_anomaly()` 在 Meta TEST／常態／KOL 表的花費欄加「⚠ 異常」標籤，規則：0 < 花費 < ¥1,000 且 ROAS ≥ 20（已暫停的廣告出現小額回溯，例：W42 原廠-92 ¥353、ROAS 203.95）。使用者會口頭說明，洞察不必特別解釋。

**改線上 Insight 的較簡單方式（2026-10-21）：** Chrome 若已通過 Access 登入 hulkenjp.pages.dev，直接在報告頁執行 `fetch('/api/insights')` 讀、`PUT /api/insights` 寫（以 ads@wakazocorp.com 身分），不用進 Cloudflare dashboard（dashboard 登入常會過期）。修改時以線上內容為準、只改需要改的字串，改完把同樣內容同步回 insights.json。

- **W42 uta-176 移出 TEST（使用者 2026-10-21）：** `TEST | Row176｜…` 改成 `Row176｜…`（W42 `_fixed` Bridge 28 格、快取 10/08–10/14 14 列）。線上 Insight 只改受影響的字串：TEST 區塊數字（¥455,203、ROAS 2.64）、移除 TEST 列中 uta-176、常態區塊數字（¥1,052,571、ROAS +2.6%）並在「新進常態」列加 uta-176、整體 Meta 列 TEST 2.64；使用者自己改過的建議與 Action Plan 都保留。

**Weekly Report Manual 分頁不再更新**——`build_weekly_report.py` 預設 `--channel-source data`，全渠道表改由原始資料組出：
- Meta = ad_data Meta AD、`goal != '-'`（含 CPC、不含授權金）→ 全部「非品牌」（與舊 Manual 的 Meta 列逐元吻合）
- Google = ad_data Google AD、`goal != '-'`；**行銷活動名稱含「包含品牌」= 品牌**，其餘 = 非品牌（目前品牌：Pmax-260622-包含品牌字、Shopping-AD-260621-包含品牌字）
- Amazon = `amazon_data/` 本週與上週的搜尋字詞報表，依 `scripts/amazon_search_terms.py` 分類（ASIN 正則 `^b0[a-z0-9]{8}$`；品牌字 hulken／ハルケン／はるけん／フルケン／halken／浩肯；品牌ASIN = `scripts/amazon_own_asins.json` 17 個自家 ASIN；品牌 = 品牌字＋品牌ASIN，其餘非品牌）
- 某渠道本週或上週缺資料 → 兩週都不列入，表格下方 `#channelNote` 自動說明，Grand total / %Δ 維持同口徑。
- W40 以前的週報仍是 Manual 口徑，不回頭改。

**Insight & Suggestion（取代 Weekly Insight 分頁與舊 callout）：** 不再讀 `Weekly Insight` 分頁。Claude 每週自己分析，寫進專案根目錄 `insights.json`（key = 報告週起始日 YYYY-MM-DD；`rows` = {channel 分類, title, insight, suggestion}，`actions` = 下週 Action Plan；格式參考 innodanc 週報，版型維持 Hulken 自己的）。`build_weekly_report.py` 會透過 `scripts/insight_section.py` 在 `#channels` 後面插入 `#insight` 區塊（nav 也加連結），內嵌當週草稿。寫洞察時：數字一律從當週 build 結果核對；連續 2 週以上的趨勢要明講；Amazon 依使用者的 Amazon 分析規則（品牌/非品牌四分類、0 訂單浪費、排除建議門檻：累計 >¥5,000 且 0 訂單，或 >¥10,000 且 ≤1 訂單 → ASIN 排除產品、文字排除關鍵字；追蹤前幾週建議是否生效）。推論要標「推論」。

**Insight & Suggestion 分成五個區塊（2026-10-14 使用者要求，v2）：** ① `#insight`（全渠道表後）＝媒體與整體狀況＋下週 Action Plan；② `#meta-test` 下方＝Meta TEST 素材分析；③ `#meta-creative` 下方＝Meta 常態素材分析；④ `#kol` 下方＝KOL 表現（含授權金，含「只付授權金沒投放」的追蹤）；⑤ `#shopify` 下方＝Shopify 趨勢。`insights.json` 每週格式 `{"blocks": {overall:{rows,actions}, metaTest:{rows}, metaCreative:{rows}, kol:{rows}, shopify:{rows}}}`；②–⑤ 是放在各 section `</section>` **之後**的 div（因為 `build_shopify_section.py` 每次會整段替換 #shopify）。`scripts/insight_section.py` 以 `data-ins-v="2"` 判斷是否已注入；W41 起的報告當模板會直接沿用。`_worker.js` 同步改為接受 `blocks`，舊的 `{rows, actions}` 線上版本前端會當成 ① 顯示。

**線上版本優先：** 使用者若已在線上編輯過某週，頁面顯示的是 D1 的版本，改 insights.json 不會生效。要調整已編輯過的週，先在 D1 Console 讀出 `SELECT data FROM insights WHERE week=...`，以使用者的線上內容為準修改，再用 `UPDATE` 寫回（W41 就是這樣把使用者 v1 的「素材」「KOL」兩列移到對應區塊，並補上 TEST／Shopify 區塊），同時同步 insights.json。dashboard Console 的 input 可用 JS 設值（`HTMLInputElement.prototype` 的 value setter + input 事件）再按 Execute。

**區塊分工要嚴格：** 每個 Insight 區塊只寫該區塊的對象——常態區塊不提 TEST 素材、TEST 區塊不提常態素材（使用者 2026-10-14 指正：常態區塊出現 TEST 的原廠-92、原廠-182）。跨區塊的比較（例如常態 vs TEST ROAS）放在 TEST 區塊或 ① 整體區塊。

**背景（使用者 2026-10-14 告知）：** 品牌目前有嚴重的貨量（庫存）問題，Amazon 轉換率與所有媒體的 ROAS 下滑有相當部分來自供貨端——寫洞察時要把這點納入，不要把轉換下滑全歸因於廣告；貨量恢復前後要特別追蹤 CVR 是否回升。

**線上編輯（Cloudflare，2026-10-14 建立）：**
- 專案根目錄 `_worker.js`（Pages advanced mode）：`GET/PUT/DELETE /api/insights`，驗證 Cloudflare Access JWT，只有 `ALLOWED_EDITORS` 能寫（沒設定時一律不能寫）；其他路徑交給 `env.ASSETS`（/all 等 clean URL 照常）。
- D1 資料庫 `hulken-report`（id `d9257124-3ac0-493d-b0c9-8ecd236954cf`），Pages 專案 `hulkenjp` **Production** 已綁 `DB`，變數 `CF_ACCESS_TEAM_DOMAIN = lucky-sun-db7c.cloudflareaccess.com`、`CF_ACCESS_AUD = 1c845f14…a6bcf`（Access 應用程式 hulkenjp.pages.dev 的 AUD）、`ALLOWED_EDITORS = ads@wakazocorp.com`。Preview 環境沒綁（只部署 main）。
- 線上編輯過的週以 D1 為準（頁面「還原原始版本」= 刪掉 D1 版本、回到 insights.json 草稿）。改 insights.json 只影響沒被線上編輯過的週。
- Cloudflare 帳號用 Chrome 裡登入 ads@wakazocorp.com 的 dashboard（帳號 id `e78d1edeb121ddf12bf1f0016c3e9d57`）。dashboard 內 `fetch('/api/v4/...')` 只能 GET，POST/PATCH 會被 403 擋，寫入要用 UI 操作。
- 本機 file:// 開頁面時 API 讀不到 → 只讀、不顯示編輯鈕，屬正常。

**每週 push 指令要包含：** 當週報告 HTML、`all.html`、`manifest.json`、`weeks.json`、`insights.json`、`AD Images`、CLAUDE.md（有改時）、`scripts`（有改時）、`_worker.js`（有改時）、`.gitignore`（有改時）。原始資料（xlsx、csv、`amazon_data/`）不 push。

**硬性規則（2026-10-24 事故後補）：`git add` 只能列出確切的檔案（例：`2026W42/hulken_week42_report.html`），絕不 add 整個週資料夾。** 2026-10-24 Claude 給的指令用了 `git add 2026W31 … 2026W42`，以為 csv 有被 .gitignore 擋，實際上當時 .gitignore 只有 `*.xlsx`，結果 Shopify／Amazon 原始 csv 和一個 .textClipping 被 commit 並 push（337ce49）。已在 .gitignore 補上 `*.csv`、`*.textClipping`、`Claude outputs/`，並 `git rm --cached` 移出追蹤。給 push 指令前要先確認每個路徑都是成品檔。

**硬性規則（使用者 2026-10-21 要求）：任何一次 push 指令——包括週報做完後的修正、補推、只改 insights 或 scripts 的小修——都一律要包含 `git add "AD Images"`。** 使用者常在週報 push 之後才補放新素材縮圖，只給部分檔案的 git add 會讓新圖片一直留在本機沒上線（W42 的 189–193 就是這樣漏掉）。沒有新圖時 `git add "AD Images"` 也不會出錯，所以不需要判斷，固定加上即可。

---

## Weekly workflow (every week)

### Step 1 — User places the data file
User drops the week's data file into a new week folder, e.g. `2026W33/Hulken_Claude_Bridge.xlsx`. As of W33 the user only sends the lightweight `Hulken_Claude_Bridge.xlsx` (not the full `Halken JP_Mastersheet.xlsx` — note the source filename really is spelled "Halken", not "Hulken"; that's not a typo to fix, it's the user's original file name).

### Step 2 — Read the data
**Full instructions live in `Mastersheet_Tab_Guide.md`** (in the project root, gitignored — it's an internal process doc, never pushed to GitHub). Read that file first, every time, before touching the data — it may have been updated since this guide was written. Summary of the current approach:

1. Read `Hulken_Claude_Bridge.xlsx` → `Claude_Analysis_Data` tab (trailing 28 days, fast).
2. Read `_cache/ad_data_historical_cache.pkl.gz` (everything older than 28 days, already has derived columns like `goal`/`testFlag`/`NameRow`/`Row`/`isKOL`).
3. Concat the two → equivalent to the full `ad_data`, without ever opening the full `Halken JP_Mastersheet.xlsx`.
4. Also read `Datastudio Custom Metrics` from the Bridge file. （⚠️ W41 起已停用，見最上方「W41 起的新流程」） `Weekly Report Manual` and `Weekly Insight` are no longer read from W41 on.
5. Only fall back to the full `Halken JP_Mastersheet.xlsx` if the user actually sends it (e.g. cache needs rebuilding, or checking data older than the cache cutoff).

Known accepted gap: the `成果指標` text column has blanks in the Bridge file vs. the full Mastersheet — already confirmed by the user as ignorable, don't re-raise it. See `Mastersheet_Tab_Guide.md` for the full list of known quirks, the KOL 授權金 formula, and which tabs never need opening.

**Also every week (added 2026-08-26, don't skip):** after reading that week's Bridge file, run `scripts/update_cache_incremental.py` (relocated from `_cache/` to `scripts/` on 2026-08-27 so it's actually tracked in git — see the directory-tree note below) to advance the historical cache's cutoff up to this week's own report-window start date, using only that week's Bridge (no full Mastersheet needed). Full steps and the reasoning are in `Mastersheet_Tab_Guide.md`'s 快取的增量重建 section — do this every single week or the cache silently falls behind and a multi-week gap builds up (this happened once already, between W33 and W34).

### Step 3 — Build the week's HTML report
**As of 2026-09-16, use `scripts/build_weekly_report.py`** — it computes every data const below from the cache+Bridge and templates the new HTML from the previous week's report in one run. Before this script existed, every weekly build had to reverse-engineer the whole methodology from scratch by diffing against last week's published HTML (this is what ate ~30 minutes on the W37 build) — don't repeat that; use the script.

```bash
python3 scripts/build_weekly_report.py \
  --cache _cache/ad_data_historical_cache.pkl.gz \
  --bridge 2026W38/Hulken_Claude_Bridge.xlsx \
  --week-num 38 --week-start 2026-09-17 --week-end 2026-09-23 \
  --prev-week-num 37 --prev-start 2026-09-10 --prev-end 2026-09-16 \
  --template 2026W37/hulken_week37_report.html \
  --out 2026W38/hulken_week38_report.html \
  --manual-week-1st-day 2026-09-17
```

Run `update_cache_incremental.py` first (Step 2), then this script. It raises a clear error rather than guessing if the `Weekly Report Manual` sheet has an ambiguous/duplicate `Week_1st_day` (see the 2026-09-16 Open item below for precedent) — fall back to `--manual-cur-idx`/`--manual-prev-idx` (0-based row ranges) after inspecting the sheet by hand. **Fixed 2026-09-23 (W38):** the check now only raises when a `(Week_1st_day, Channel, AD Type)` triple repeats — the old check looked at `Channel` alone, which always repeats (Google/Amazon/Rakuten each have 品牌/非品牌 rows), so it false-alarmed every week. `--manual-cur-idx`/`--manual-prev-idx` are iloc slices (end-exclusive).

The script's own module docstring and inline comments carry the full methodology reference (which const sources from which sheet, the CPM×1000 rule, population/delta-baseline rules for `metaTestKol`/`metaCreative`/`kolRows`, `NAME_ALIASES`) — read it before modifying the script, and update it in the same commit if the methodology changes. The condensed version of that same methodology is also kept below in "Data-source & computation reference" so it's discoverable from this file without opening the script.

After running it, still **manually verify**: the output HTML in a browser, that the insight-callout block situation is correct for this week (see below — the script only removes a stale one, it never adds a new one), and that `AD Images/` has thumbnails for any new Rows.

Always start from the most recent week's HTML as the template (the script does this for you) — never rebuild the CSS/JS/layout by hand.

What has to change in the new file:
- `<title>` and the `sub` line under the H1 (updater name, date, date range)
- The `const` data blocks in the closing `<script>` block — these are hand-computed from the xlsx data, not fetched at runtime:
  - `const kpis = [...]` — the 6 Overview KPI tiles (花費金額, CPA, ROAS, CTR, CVR, CPM) incl. WoW deltas
  - `const channelRows = [...]` — Overview · 全渠道 breakdown table
  - `const metaTestRows` / `const metaTestKol` — Meta 測試素材 section (General vs TEST split). **W34 onward**, each `metaTestKol` row also carries `cost`/`costD` (花費金額, JPY) — see the 花費金額欄位 note below.
  - `const metaCreative` / `const metaCreativeTotal` — Meta 常態素材 table. **W34 onward**, each `metaCreative` row also carries `costD` (it already had `cost`) and `metaCreativeTotal` also carries `costD` — see the 花費金額欄位 note below.
  - `const kolRows` / `const kolGrand` — KOL 表現＋授權金 table
- （⚠️ W41 起已停用，見最上方「W41 起的新流程」） **The insight callout block (added 2026-08-20-ish, re-affirmed as a hard requirement 2026-09-10 after it went missing for two weeks running).** Inside the `#channels` section, immediately after its `<div class="hint">%Δ 為對比上週...</div>` line, there is (or should be) a `<div class="callout">...</div>` block with one `<div class="row">...</div>` per row of the Bridge/Mastersheet's `Weekly Insight` tab where `Section == '全渠道'` and `Week_1st_day` equals this week's own start date — copy the `Note` text verbatim, don't paraphrase or invent. If there are no such rows for this week, omit the whole `<div class="callout">` block (per Mastersheet_Tab_Guide.md — don't fabricate insights). **This step is easy to miss because copying the previous week's HTML as a template silently carries forward whatever that week did** — it went missing starting W35 (dropped with no one noticing) and stayed missing into W36 until the user caught it and had it restored on 2026-09-10. Explicitly check for this block, every week, even though it's easy to overlook since it's plain HTML rather than one of the `const` data blocks above.
  > **Bug found + fixed 2026-09-16: removing this block with a naive regex silently truncates it instead of deleting it.** The callout div nests one `<div class="row">` per insight line, e.g. `<div class="callout"><div class="row">A</div><div class="row">B</div><div class="row">C</div></div>`. A non-greedy `<div class="callout">.*?</div>` regex stops at the FIRST `</div>` it finds — the close tag of row A — so it only deletes the opening tag and the first row, leaving every other row (and the outer closing `</div>`) dangling in the page as unwrapped, visibly-rendered plain text instead of being removed. This happened on the live W37 report (built with no Weekly Insight data on purpose, but 3 leftover rows from W36's own callout still showed up as bare text under the Overview table) and was only caught because the user spotted the stray text and asked why it was there. `scripts/build_weekly_report.py`'s `_remove_balanced_div()` fixes this by counting nested `<div>`/`</div>` tags to find the true matching close tag — don't reintroduce a plain regex for this removal.
- **Week picker is no longer per-page** (changed 2026-08-26 — see the 週次選單 note below). Do NOT add a `const WEEKS = [...]` array to new report files; instead update the shared `weeks.json` at the project root.
- Footer week/date-range text.

> **花費金額欄位 on Meta 測試/常態素材 tables (added 2026-08-26, W34 onward, permanent template change — do not backport to W31–W33).** Both `renderMetaTestKol()` and `renderMetaCreative()` now render a "花費金額 (JPY)" column (with `%Δ` sub-column) immediately after the Name-Row column (and after 原廠標記 for metaCreative), using the same `fmtInt(r.cost)` + `heat-val` heat-map styling and `deltaChip(r.costD,{size:'sub'})` pattern already used elsewhere (e.g. `renderKolTable`'s cost column). `metaTestKol` row objects need `cost`/`costD` computed the same way `kolRows`/`metaCreative` already compute them (single-week `cost`, `costD` = WoW %Δ vs. the same Name-Row's previous-week cost, `null` if there's no previous-week row to compare against). `metaCreativeTotal` also needs a `costD` field (WoW %Δ of the General-only total cost) so the table footer can show a delta next to its cost total. When adding the column to the `cols` array, insert `{key:'cost', label:'花費金額 (JPY)'},{key:'costD', label:'%Δ'}` right after the `name` (and `tag`, for metaCreative) entry — sortable-head machinery handles the rest automatically. Remember to compute a `costMin`/`costMax` pair (filtering out nulls) for the heat-map, same pattern as the existing `roasMin`/`roasMax`. The `metaCreativeTable`'s `<tfoot>` row's `colspan="6"` for the trailing CTR/CVR/CPM cells does NOT need to change — the new cost/costD cells are added as their own `<td>`s before the roas cells, not folded into the colspan.

> **WoW %Δ baseline for `metaTestKol`/`metaCreative` must ignore testFlag bucket switching (found + fixed 2026-08-26, standing methodology from now on).** The user prefixes a campaign name with `TEST | ` when a creative is being phased out (淘汰) — this is a deliberate, ongoing part of their workflow, not a one-off. Since `testFlag` (TEST vs General) is derived fresh from the campaign name every single week (see Mastersheet_Tab_Guide.md), the *same* Name-Row can be `General` one week and `TEST` the next (or vice versa) purely because of this rename, while still being the same underlying creative with continuous spend. Confirmed example: `A:KOL-key-132`'s campaign was `Row132｜A:KOL_...` (General) in W33, renamed to `TEST | Row132｜A:KOL_...` (TEST) in W34 — real W33 spend was ¥24,981, but the old code only looked up the previous week's row inside the *same* bucket (`test_prev_nr` for `metaTestKol`, `gen_prev_nr` for `metaCreative`), so it found nothing and rendered a blank `%Δ` instead of the true ~-97% drop. 16 of W34's 24 `metaTestKol` rows and 5 of `metaCreative`'s rows were affected this way. **Fix, now standing practice:** when computing `costD`/`roasD`/`ctrD`/`cvrD`/`cpmD` for `metaTestKol` and `metaCreative` rows, always look up the previous week's comparison value from a NameRow grouping over *all* of `meta_prev_media` (i.e. `per_namerow(meta_prev_media)`, not filtered by `testFlag`) — never from a bucket-scoped previous-week grouping. Row *population* (which Name-Rows appear in the table at all) still stays bucket-scoped to that table's own current/previous TEST-or-General union, per the existing 14-day-lookback convention — only the delta *baseline* changes. `kolRows`/`kolGrand` already did this correctly (they group by `isKOL` only, never by `testFlag`) and needed no fix. This does not apply to the `metaTestRows` General-vs-TEST aggregate summary block at the top of the section — that one is *supposed* to show the raw bucket-to-bucket shift (e.g. General total down, TEST total up, because rows migrated), since it's reporting current budget-allocation status, not per-creative trend.
>
> **Separately flagged, not yet fixed (needs the user's call, pre-existing before this session):** `metaCreativeTotal`'s footer row is labeled "總計（Meta 全素材，General＋TEST）" implying it sums General+TEST, but the code (`gen_cur['cost']`, unchanged by the fix above) only ever totals the General bucket — this mismatch predates W34 and appears in W32/W33 too. Don't silently "fix" the number without asking; it changes a previously-published total's meaning.

> **週次選單 is now a shared, decoupled component (changed 2026-08-26).** Previously every report page had its own hardcoded `const WEEKS = [...]` array baked in at build time — this meant navigating to an older week's page showed only the weeks that existed when *that* page was built, silently missing any newer week (e.g. viewing W33 after W34 shipped would not show W34 in the dropdown). Fixed by moving the week list out into a single shared `weeks.json` file at the project root (sibling to `manifest.json`/`all.html`/`index.html`), which every report page now fetches at runtime instead of embedding its own copy:
> ```json
> [
>   {"file": "2026W35/hulken_week35_report.html", "label": "Week 35 · 2026/08/27 – 2026/09/02"},
>   {"file": "2026W34/hulken_week34_report.html", "label": "Week 34 · 2026/08/20 – 2026/08/26"},
>   ...
> ]
> ```
> Each report page now has a `const THIS_REPORT_FILE = '<WeekFolder>/<file>.html';` constant (its own relative path, matching the `file` field above) and an `initWeekPicker()` IIFE that does `fetch('../weeks.json')`, builds the dropdown from the returned list, and marks whichever entry's `file` equals `THIS_REPORT_FILE` as "目前檢視中" (instead of relying on a hardcoded `isCurrent:true` flag). **When shipping a new week: only add one new entry to the top of `weeks.json` — do NOT touch any existing report HTML file's week-picker code.** Keep `isBeta:true` only on entries the user explicitly asked to tag (currently only Week 31). This fetch requires the site to be served over http(s) (works fine on Cloudflare Pages) — it will fail under `file://` (opening the HTML directly from disk) due to browser CORS restrictions on local fetches; that's an accepted limitation, not a bug.

Section IDs/nav: `#overview`, `#channels`, `#meta-test`, `#meta-creative`, `#kol`. Nav labels through W33: Overview 總覽 / 全渠道成效 / Meta 測試素材 / Meta 常態素材 / KOL 表現＋授權金. **W34 onward, the last label changes to "本週 KOL 表現 (含授權金)"** (see the W34+ header CTA note above) — don't carry the old "KOL 表現＋授權金" label forward.

> **KOL calculator moved out as of W34 (decided 2026-08-20, finalized 2026-08-23).** The "KOL 第二波授權金談判計算機" section (`#kol-calc`, its nav link, the `const LIC_ROW_DATA = {...}` block, and the `initLicCalc()` IIFE) is **no longer part of the weekly report template starting with Week 34**. It now lives permanently on its own page — see Step 6 below and "Standalone `/all` page" in the HTML structure reference. `2026W33/hulken_week33_report.html` still has it embedded (left as-is per the user's explicit request, since it was already published) — don't backport the removal to W33, and don't carry the `#kol-calc` section forward when building W34+ from a template that still has it.
>
> **W34+ also adds a header CTA button linking to the standalone page (finalized 2026-08-23).** In the second `.header-inner` row (the one holding `.title-block`), add a sibling `<a class="kol-header-btn" href="https://hulkenjp.pages.dev/all" target="_blank" rel="noopener">完整成效 & KOL 授權計算機 ↗</a>` — a gold-gradient pill button (see CSS below), `align-self:center` so it sits next to the title/sub text (below the week-picker row, beside the title block — not under the date picker). This replaces the old in-report calculator as the way users reach the license-fee tool. There is **no other CTA** for it — no separate card/description block anywhere else on the page (an earlier design draft had one at the bottom of the `#kol` section; the user asked for it removed), and the nav bar must NOT also carry a separate "KOL 授權金計算機 ↗" external link (an earlier draft had one; it duplicated the header button and was removed per user feedback). Nav label for the KOL section also changes: "KOL 表現＋授權金" → **"本週 KOL 表現 (含授權金)"** (wherever it appears — nav link, section `<h2>`, and any cross-reference in hint text). CSS for the button:
> ```css
> .kol-header-btn{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:10px 18px;border-radius:10px;background:linear-gradient(135deg, var(--brand-gold), #c79b3f);color:#fff;font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap;box-shadow:0 3px 10px rgba(169,130,46,0.3);transition:transform .1s, box-shadow .15s;align-self:center;}
> .kol-header-btn:hover{transform:translateY(-1px);box-shadow:0 5px 14px rgba(169,130,46,0.38);}
> @media (max-width:640px){.kol-header-btn{align-self:flex-start;}}
> ```

**Images:** ad creative thumbnails are NOT embedded as base64 — they're referenced as relative paths `../AD Images/<Row>.jpg`, where `<Row>` is extracted from the ad name via the trailing `-<digits>` pattern. If the user adds new creative screenshots this week, they go into `AD Images/` at the project root, named `<Row>.jpg`, and no report file needs to change for them to show up — just make sure that folder gets pushed (see Step 5).

> Known quirk, not a bug to fix proactively: `2026W31/hulken_week31_report.html` is ~1.5MB because it predates the relative-path image approach and still has base64-embedded images baked in. `2026W32/hulken_week32_report.html` (94KB) uses the lighter approach and is the pattern to follow for all future weeks. Don't "fix" W31 unless the user asks — it's already published.

> **Data-source & computation reference (written up 2026-09-16, after having to re-derive all of this from scratch for the W37 build — kept here so it never has to be rediscovered again; `scripts/build_weekly_report.py` implements exactly this).**
>
> - **Two genuinely different KPI scopes — don't conflate them.** (1) The 6 hero `kpis` tiles are computed straight from `ad_data` (Meta+Google combined, historical cache + current Bridge window, `goal not in ['-','CPC']`) — NOT from the Weekly Report Manual sheet. (2) `channelRows`/`channelGrand` (the Overview·全渠道 table and its grand total) come entirely from the **`Weekly Report Manual`** sheet in the Bridge file instead — that's the only place Amazon/Rakuten numbers exist, since `ad_data` itself never includes those two channels.
> - **CPM is always `cost/impressions*1000`** (JPY per 1000 impressions) — every place CPM is computed, double check the `×1000` is actually there; it's the single easiest thing to silently drop.
> - **`metaTestKol` is NOT KOL-only** despite the name (kept for historical continuity, same pattern as `all.html`'s `kolLifetimeRows`/`computeKolAggregate`) — it's every Meta creative (KOL + 原廠) with `testFlag=='TEST'`.
> - **`kolRows`/`kolGrand` group by `isKOL` only** (never by `testFlag`), and their population is the union of: this week's KOL media NameRows, last week's KOL media NameRows, this week's KOL license-ghost NameRows, and last week's KOL license-ghost NameRows — so a KOL with a license ghost row but zero media spend yet (a signed-but-not-yet-live creative) still shows up. `costD` (and every other delta field) must be `None`, not a computed number, when there was **no previous-week MEDIA presence** for that NameRow — even if a previous license-only presence existed, since a %Δ against "license fee, zero media" is meaningless.
> - **KOL license "ghost" rows** (`goal=='-'` restricted to Meta AD + the KOL NameRow regex) are the ONLY source for `kolRows`/`kolGrand`'s `lic` figures — never the separate `KOL授權金` Bridge tab (that tab exists purely for `all.html`'s negotiation-calculator `firstWave` field; see Step 6).
> - **All other WoW %Δ fields** for `metaTestKol`/`metaCreative`/`kolRows` are computed against the previous week's **unified per-NameRow baseline across all buckets/testFlags** — never a bucket-scoped previous value (a creative can flip between `General` and `TEST` week to week purely from a `TEST | ` name-prefix rename, per the 2026-08-26 note above; the baseline must follow the NameRow, not the bucket).
> - **`NAME_ALIASES`** (defined at the top of `scripts/build_weekly_report.py` and `scripts/build_all_lifetime.py` — keep both copies in sync) canonicalizes NameRow spellings that differ between a creative's media-campaign ad name and its license ghost-row ad name. Two entries exist as of 2026-09-16 (Row 25 "Wakazo" duplication, Row 154 "marika" dot-vs-dash). Add a new entry to **both files** the moment a similar duplicate NameRow is spotted for a different creative — it will otherwise silently split one creative's history into two rows.
> - **`Weekly Report Manual` can have an ambiguous/duplicate `Week_1st_day` label** — confirmed on the W37 build (2026-09-16): 7 rows for the actual W37 week were mislabeled with W36's own `2026-09-03` date, so a naive filter by `Week_1st_day` silently pulled the wrong week's numbers. `scripts/build_weekly_report.py` detects this (raises instead of guessing) and falls back to explicit row-index ranges. **Still needs a fix at the source** — flag to whoever maintains the Manual sheet that W37's rows need their `Week_1st_day` corrected, so this stops recurring.

> **Shopify 週數據區塊取代「近期 KOL 表現討論」(W39, 2026-09-30，使用者要求).** W39 起報告最後一段不再放 `#kol-discuss`（W38 手動加的 Lifetime KOL 分析，含 `KOL_CAT_ADS`/`KOL_MONTH_ADS` JS），改放 `#shopify`「Shopify 官網成效（週）」。來源是使用者放在當週資料夾的 Shopify 每日匯出 CSV（例：`2026W39/SP - 2026-01-01 - 2026-09-30.csv`，欄位 日／工作階段數／訂單數／總銷售額）。在 `build_weekly_report.py` 之後執行 **`scripts/build_shopify_section.py`**（可重複執行；若範本已有 `#shopify` 就整段更新數字，若還是 `#kol-discuss` 就把它移除並替換）：
> ```bash
> python3 scripts/build_shopify_section.py --html 2026W39/hulken_week39_report.html \
>   --shopify-csv "2026W39/SP - 2026-01-01 - 2026-09-30.csv" \
>   --cache _cache/ad_data_historical_cache.pkl.gz \
>   --bridge 2026W39/Hulken_Claude_Bridge.xlsx --bridge-cutoff 2026-09-24 --week-num 39
> ```
> 方法論（使用者指定）：Daily 依報告週期週四～週三彙整（W1 = 2026-01-01～01-07，週次 = (日期−2026-01-01)//7+1）。**2026-10-14 更正（使用者）：導向 Shopify 的是 Meta ＋ Google（不是只有 Meta；Amazon／樂天導各自商城）**，所以 **Shopify ROAS = Shopify 總銷售額 ÷ 廣告花費（Meta＋Google）**；花費 = ad_data 中 Meta AD＋Google AD、`goal!='-'`（Meta 含 CPC、不含授權金；Google 品牌＋非品牌）。附「含授權金」ROAS（分母再加 Meta KOL 授權金）與「後台回報 ROAS」（Meta＋Google 購買轉換值 ÷ 同一筆花費）對照。Google 數據 5/30 起才有，之前週次只有 Meta。KPI 下方有「本週增量」卡片：廣告花費 與 Shopify 銷售額 的 WoW 絕對差額＋每多花 ¥1 多帶來多少銷售額（使用者要看「多賺的是否比多花的多」）。W39、W40、W41 的 Shopify 區塊都已用新口徑重跑。任何洞察或文字提到 Shopify ROAS／官網成效時，都要用 Meta＋Google，不要再寫「÷ Meta 花費」。廣告花費 < ¥10,000 的週（W1）不顯示 ROAS。
>
> （⚠️ W41 起已停用，見最上方「W41 起的新流程」） **`build_weekly_report.py` 不會自動加 Weekly Insight callout**（只會移除舊的）：W39 用小段 python 手動把 `Weekly Insight` 當週 `全渠道` 列插到 `#channels` hint 後面。

> **同渠道整合比較 table (added 2026-10-07, W40, 使用者要求).** `#channels` 區塊在原本 Overview·全渠道 表格（與 hint／insight callout）之後，多一張 `#channelMergedTable`「同渠道整合比較」：同樣來自 `Weekly Report Manual`，但依 `Channel` 合併（Google／Amazon 品牌＋非品牌、Rakuten RPP＋TDA），**先加總 Cost／Impression／Click／Purchase／Purchase Value 再算比率**，欄位：Cost、Cost Share、銷售額、購買數、CTR、CVR、CPA、CPM、ROAS（皆含 WoW %Δ），Grand total 與上表一致。由 `build_weekly_report.py` 的 `channelMergedRows`／`channelMergedGrand` 產生；若模板早於 W40，`ensure_channel_merged_block()` 會自動注入 markup＋JS（插在 `#channels` 的 `</section>` 前），W40 之後的模板已內建，只需更新 const。

### Step 4 — Update the root redirect
`index.html` at the project root is a **static, unchanging** file — it fetches `manifest.json` at runtime and redirects to whatever week that points to. Every week, after building the new report, update `manifest.json` (small file, project root):

```json
{
  "latestFolder": "2026W33",
  "latestFile": "hulken_week33_report.html",
  "updated": "2026-08-23"
}
```

Do this automatically as part of finishing a week's build — don't wait for the user to ask.

### Step 5 — Give the user the push commands (Claude never runs `git push` itself)
The user runs all git commands locally themselves — always give a ready-to-paste command block, never run push on their behalf.

**Hard rule, explicitly requested by the user — every single git command block, every time, must:**
1. Start with `cd "/Users/leo_zen/Documents/Claude/Projects/Hulken Weekly Report"` (the full absolute path, quoted — never a relative path, never assume the shell is already there, never omit it because "you already cd'd earlier in the conversation").
2. Be copy-paste-ready as one block — the user wants to paste it without thinking ("無腦貼上"), not assemble commands from separate instructions.

**Every push command block must also explicitly `git add` the new week folder, the `AD Images` folder, `manifest.json`, `weeks.json`, `all.html`, and `scripts/` (only when `scripts/` actually changed — it's tracked in git, unlike `_cache/`, so it doesn't need repeating every week once committed)** (and `index.html` if it changed) — don't just say `git add .`, since a blanket add is fine here (nothing sensitive lives outside the gitignored patterns) but being explicit avoids accidentally missing a folder if the user only copy-pastes part of it. `all.html` changes every week from W33 onward (see Step 6), so include it by default unless the user says it wasn't touched that week. `weeks.json` changes every week too (added 2026-08-26 — see Step 3's 週次選單 note), so include it by default alongside `manifest.json`. Standard block:

```bash
cd "/Users/leo_zen/Documents/Claude/Projects/Hulken Weekly Report"
git add 2026W33 "AD Images" manifest.json index.html all.html
git commit -m "Add W33 weekly report"
git push
```

> **`kol.html` → `all.html` rename (2026-08-23).** The standalone page was renamed from `kol.html` (served at `/kol`) to `all.html` (served at `/all`) — see Step 6 and "Standalone `/all` page" below for what changed content-wise. `kol.html` had never been shared/exposed to anyone, so it was retired outright rather than kept as a redirect. If `kol.html` is still tracked in git from an earlier push, the first push after this rename must also remove it: add `git rm kol.html` to the command block (harmless no-op if it was never committed). Don't reintroduce `kol.html` — the file itself has been moved to `_to_delete/` locally per the usual convention for files the user wants gone.

If the user reports a push error, check these known causes before anything else:
- **`RPC failed; HTTP 400` / unexpected disconnect** — fixed by running once: `git config http.postBuffer 524288000` and `git config http.version HTTP/1.1`, then retry `git push`. This isn't a permissions issue.
- **`Permission denied to <wrong-account>`** — means the wrong GitHub account is cached in credentials. Do NOT suggest adding that account as a collaborator (violates the account-isolation rule above). Instead have the user generate a fine-grained PAT for `leo4help` scoped only to `hulkenjp`, with **Contents: Read and write** permission (this is the specific permission that's easy to forget — token creators often add unrelated permissions like "Repository security advisories" instead), and set it via `git remote set-url origin https://leo4help:<TOKEN>@github.com/leo4help/hulkenjp.git` (repo-scoped, doesn't touch global git credentials).
- After a successful push, confirm on GitHub itself (`https://github.com/leo4help/hulkenjp`) that the new folder and images actually show up — a misleading "Everything up-to-date" can print even after a failed transfer.

### Step 6 — Refresh the standalone `/all` page (added W33 as `/kol` on 2026-08-20; broadened to all-creative `/all` and finalized 2026-08-23)

`all.html` at the project root is a **separate, standalone page** — not part of the week-by-week report chain — published at `https://hulkenjp.pages.dev/all` (Cloudflare Pages' default clean-URL routing serves `/all.html` for a request to `/all`; see "Hosting / Cloudflare setup" below). It exists because the KOL license-fee negotiation calculator no longer lives inside each week's report (see the note in Step 3) — it now has one canonical home instead, alongside a full-scope Lifetime performance table. It contains two things:

- **`#kol-lifetime`** ("Lifetime 全素材表現＋KOL 授權金") — a table covering **all Meta creative** (原廠 ＋ KOL, i.e. `AD_Channel=='Meta AD'` — excludes Google/PMax/Shopping-ad — with `goal not in ['-','CPC']`), computed over the **full all-time `ad_data`** (no time-window filter), grouped per-`NameRow`, with the WoW `%Δ` columns removed (lifetime has no "previous period" to compare against). **This is broader than the weekly report's own `#kol` table**, which stays KOL-only and single-week — don't confuse the two or try to make them match row-for-row. Columns: Name-Row (with thumbnail), 原廠標記 (tag badge, via the same `tagBadge()` used by the weekly report's Meta 常態素材 table), 花費金額 (JPY), CPA, ROAS, CTR, CVR, CPM. Rendered from `const kolLifetimeRows = [...]` (137 rows as of 2026-08-23: ~68 KOL + ~69 原廠 — counts drift week to week as new creative launches) via `computeKolAggregate()` / `renderKolLifetimeTable()` / `renderKolSummary()` (internal function/variable names kept as `kol*` for historical continuity even though the table is no longer KOL-only — don't rename them mid-project, it's cosmetic).
  - Each row carries `isKOL` (bool) and `tag` (raw `原廠標記` value, may be `null`) plus raw components (`mediaCost, lic, revenue, clicks, impressions, purchases`) so the client can recompute weighted aggregates for any filtered subset — **never average the pre-computed per-row ratios**, always re-derive from summed raw components (see `computeKolAggregate()`).
  - Only KOL rows (`isKOL:true`) carry a non-zero `lic` (attributed license fee); their 花費金額 cell shows the attributed-license sub-line and their ROAS cell shows the license-fee-excluded `mediaRoas` sub-line. 原廠 rows show neither sub-line — they have no license fee.
  - **Two-layer filter, above the table:** (1) a category toggle — three mutually-exclusive pill buttons "全部 / KOL / 非 KOL" (`#kolCatAll` / `#kolCatKol` / `#kolCatNonKol`), default 全部 — narrows the row universe first; (2) the existing searchable multi-select dropdown (`#kolFilter`) narrows further by name within whatever category is active. Switching category clears the name selection (selected names may not exist in the new category). Both layers drive the table, the **Summary card** (`#kolSummaryGrid`, tiles: 篩選素材數/花費金額/CPA/ROAS/CTR/CVR/CPM, recomputed live via `computeKolAggregate(getFilteredKolRows())`), and the table's heat-color min/max scaling. The grand/total row reads "Grand total" only when category=全部 AND no names are individually selected; otherwise "Filtered total". Empty-state and grand rows span 8 columns (not 7 — remember the added 原廠標記 column).
  - Design note for future changes: the category filter is deliberately a single-select segmented toggle, not three independent checkboxes, because the three categories are mutually exclusive/partitioning (a row is either KOL or not) — independent checkboxes would allow logically ambiguous states (e.g. all three checked, or none). If asked to add more categories later, keep this same segmented-toggle pattern rather than reverting to checkboxes.
- **`#kol-calc`** ("KOL 第二波授權金談判計算機") — the same calculator markup/CSS/JS that used to be embedded in the weekly report, just relocated here, **unchanged and still KOL-only** (it explicitly rejects lookups where `isKOL===false`). The Lifetime table above broadened to all creative; this calculator did not — don't extend it to 原廠 rows. Still driven by `const LIC_ROW_DATA = {...}` and the `initLicCalc()` IIFE.

**Every week, after finishing the main report, also refresh `all.html`:**
1. Recompute `kolLifetimeRows` by running **`scripts/build_all_lifetime.py`** (added 2026-09-16 — see the note right below; this is the permanent replacement for the never-saved `compute_all_lifetime.py`):
   ```bash
   python3 scripts/build_all_lifetime.py \
     --cache _cache/ad_data_historical_cache.pkl.gz \
     --bridge 2026W38/Hulken_Claude_Bridge.xlsx --bridge-cutoff 2026-09-17 \
     --all-html all.html \
     --updated-date 2026-09-23 --week-label W38
   ```
   `--bridge-cutoff` should match the historical cache's current cutoff (check `_cache/ad_data_cache_meta.json`) so this week's Bridge rows are appended without double-counting. This one script call also does step 3 below (the chip/date-text updates) — no separate manual edit needed. Methodology (for reference / if the script ever needs modifying): for each `NameRow` in Meta creative with spend, media rows are `goal not in ['-','CPC']` restricted to `AD_Channel=='Meta AD'`, license "ghost" rows are `goal=='-'` (also Meta-only), both over the full combined `ad_data` (historical cache + current Bridge, no window filter). Per row: `mediaCost/purchases/revenue/clicks/impressions` summed from media rows, `lic` summed from ghost rows, `cost=mediaCost+lic`, `roas=revenue/cost`, `mediaRoas=revenue/mediaCost`, `cpa=cost/purchases`, `ctr=clicks/impressions*100`, `cvr=purchases/clicks*100`, `cpm=mediaCost/impressions*1000`, `isKOL=mode(sub.isKOL)`, `tag=mode(sub.原廠標記.dropna())` (or `null` if none). Same formulas as the weekly `kolRows` table, just unwindowed and un-restricted to KOL.
   > **Resolved 2026-09-16 (was an open item since W35):** `compute_all_lifetime.py` was never actually saved to disk in an earlier session — it was written and run once in that session's own scratch space and lost when the session ended, which is why the B/C/`LIC_ROW_DATA` refresh silently stopped happening for a couple of weeks. `scripts/build_all_lifetime.py` is the validated, permanent, git-tracked replacement — this should not recur. If a future session ever again computes something ad hoc without saving the script, save it before the session ends, even if it means asking for one extra turn to do so.
2. Recompute `LIC_ROW_DATA`'s `B`/`C`/`activeDays`/`windowCost`/`windowRev`/`firstActive`/`lastActive`/`usedAllTime` fields with **`scripts/update_lic_row_bc.py`** (added 2026-09-23, W38 — before this it had never been scripted, and every Row's B/C had silently stayed frozen at the W33 build, `lastActive` 2026-08-19). Run it **before** `update_kol_license_calc.py` so Rows it newly adds also get their `firstWave`:
   ```bash
   python3 scripts/update_lic_row_bc.py \
     --cache _cache/ad_data_historical_cache.pkl.gz \
     --bridge 2026W38/Hulken_Claude_Bridge.xlsx --bridge-cutoff 2026-09-17 \
     --end-date 2026-09-23 --all-html all.html --out all.html
   ```
   Window (confirmed by the user 2026-09-23, final): **per Row, its most recent 14 days WITH SPEND up to the report week's end date** — not 14 calendar days. The window stretches back per Row as far as needed, so a Row that paused recently still gets B/C from its last 14 active days (e.g. Row 10's are 2026-03-11~03-24) instead of coming up empty. The user tried a 28-day calendar window and then lifetime the same day before settling on this — don't switch without asking. B = media spend over those days ÷ activeDays (日均花費), C = purchase value ÷ media spend (媒體單獨 ROAS); media rows only (Meta AD, goal not in `-`/`CPC`), no license fee. A Row with fewer than 14 spend days in total uses all of them (`usedAllTime: true`, shown as 全期間數據); otherwise the badge reads 「近14個投放日數據」 (the script keeps that label in sync). Default is `--last-spend-days 14`; `--window-days N` / lifetime remain as options only. The calculator's static explanatory text in `all.html` (the `.calc-desc` line under step ① and the B/C `.calc-hint` lines) was rewritten to describe this 14-spend-day rule on 2026-09-23 — the script does NOT regenerate that text, so if the window rule ever changes, update those three strings by hand too.

> **KOL授權金 Bridge tab is now the source for the calculator's `firstWave` reference (added 2026-08-27).** The user maintains a `KOL授權金` tab inside each week's `Hulken_Claude_Bridge.xlsx`, listing every KOL's actually-negotiated license fee per episode: KOL name (with a leading `R<RowNumber>` tag once the Row-Number convention started, e.g. `R116\nyukko`), 費用 (total fee for that episode, JPY, `¥`-formatted or bare `0`), 費用區間 (renewal/extension notes, free text), 授權期間 (one or more `\n`-separated `M/D~M/D` date ranges — a second range is a later extension logged under the same episode, e.g. R97 hadamegu's free one-month extension), 狀態 (執行中／已結束／待執行), 能否持續使用素材, 是否續約廣告. **Scope, per the user's explicit instruction (2026-08-27): this tab's numbers are for the negotiation calculator's display ONLY. They must never replace or feed into the weekly report's own `kolRows`/`kolGrand` 授權金 (`lic`) figures** — those stay sourced from the raw Mastersheet/Bridge ghost rows (`行銷活動名稱=='-'`) exactly as before, because that pipeline amortizes each license fee evenly across its window so week-by-week ROAS stays accurate; the new tab's per-episode *totals* aren't a substitute for that per-week amortization.
>
> Run `python3 scripts/update_kol_license_calc.py --bridge "<WeekFolder>/Hulken_Claude_Bridge.xlsx" --all-html all.html --out all.html` every week as part of this Step 6 refresh (after step 1, before pushing). It reads the tab, and for every Row Number that appears in **both** the tab (with an `R<n>` prefix) **and** already exists in `LIC_ROW_DATA`, overwrites that row's `firstWave = {fee, days, start, end}` with the tab's real total fee and full license-period length (summing every `\n`-separated range's day-count; using the earliest start / latest end for display). If the tab shows a confirmed `¥0` fee or an undated (still-open) range for a Row, it deletes any existing `firstWave` for that row instead — a $0 deal isn't a negotiation benchmark, and a previously-guessed non-zero value there would now be known-wrong. Rows the tab covers but that have no B/C spend data yet (brand-new creative) are intentionally left out of `LIC_ROW_DATA`, since the calculator's Row lookup requires B/C before it would ever reach the `firstWave` display anyway. Rows `LIC_ROW_DATA` has that the tab doesn't cover (pre-Row-number-era KOLs, roughly anything before ~2026-07) are left untouched — no new information to act on there. Confirmed working end-to-end on W34 (e.g. Row 116/yukko: tab shows ¥165,000 over 59 days 2026-07-27~2026-09-23 — now shown correctly, versus previously showing "查無第一波授權金記錄" because `firstWave` had never been populated for that row before this tab existed).
3. Update the header's "最後更新：YYYY/MM/DD（W&lt;N&gt; 資料）" chip (`#lastUpdatedChip`) and the calculator hint's `<b id="calcAsofText">` date to the new week's end date.
4. `AD_IMG_DIR` in `all.html` is `'AD Images/'` (no `../` prefix) since this page lives at the project root, not inside a week subfolder — don't copy the `../AD Images/` path from the weekly report template by mistake.
5. **Apply the `NAME_ALIASES` merge before grouping by `NameRow`** (found + fixed 2026-08-23): one ad's raw `廣告名稱` in the source data has its entire naming string duplicated back-to-back with no separator (`...products_R:25A:原廠-Wakazo_B:輪播_..._R:25_Z:`), which the NameRow regex parses into a garbled `A:原廠-Wakazo-25A:原廠-Wakazo` — really the same ad as `A:原廠-Wakazo-25` (Row 25), just fragmented. Before grouping, do `ad['NameRow'] = ad['NameRow'].replace({'A:原廠-Wakazo-25A:原廠-Wakazo': 'A:原廠-Wakazo-25'})` (see `NAME_ALIASES` dict at the top of `compute_all_lifetime.py`). It's a historical-only glitch (dates 2026-01-01 to 2026-06-24, already fully in the past), so it never affects a single week's own report — only `all.html`'s all-time aggregation. Merged row count is 136 (68 KOL + 68 原廠) as of 2026-08-23, not 137 — don't be surprised if the count looks "off by one" against an earlier session's notes. If a similar duplicated-name glitch turns up for a different ad in the future, add it to the same `NAME_ALIASES` dict rather than special-casing it elsewhere.

Include `all.html` in the same push as the week's report (see Step 5's `git add` list above).

---

## Project structure (current, as of Week 33)

```
Hulken Weekly Report/
├── 2026W31/
│   ├── hulken_week31_report.html      (published; ~1.5MB legacy base64-image version)
│   └── Halken JP_Mastersheet.xlsx     (gitignored, not pushed)
├── 2026W32/
│   ├── hulken_week32_report.html      (published; lightweight relative-image version)
│   ├── Halken JP_Mastersheet.xlsx     (gitignored)
│   └── Hulken_Claude_Bridge.xlsx      (gitignored)
├── 2026W33/
│   ├── hulken_week33_report.html      (published; last week to embed #kol-calc — see Step 3 note)
│   └── Hulken_Claude_Bridge.xlsx      (gitignored)
├── all.html                             ← standalone page, published at /all (clean URL), refresh every week — see Step 6 (renamed from kol.html 2026-08-23; kol.html itself moved to _to_delete/, never published)
├── AD Images/                          ← pushed to GitHub, referenced by relative path from report HTML (and by all.html, bare path — see Step 6.4)
│   └── <Row>.jpg  (e.g. 100.jpg, 101.jpg, ...)
├── _cache/                             (gitignored — historical data DATA only now, no scripts; see scripts/ below)
│   ├── ad_data_historical_cache.pkl.gz
│   ├── ad_data_cache_meta.json
│   └── build_cache.py                  (kept here, not scripts/, since it's only ever run ad hoc against a full Mastersheet — unlike the two scripts/ tools below, it isn't part of the weekly routine; move it too if that changes)
├── scripts/                             ← tracked in git (unlike _cache/), for tooling that must survive across clones/sessions
│   ├── update_cache_incremental.py     ← every week's mandatory cache-extension step (see Step 2 above) — relocated here from _cache/ on 2026-08-27 because _cache/ is gitignored and the script was silently never being pushed
│   ├── update_kol_license_calc.py      ← refreshes all.html's calculator firstWave data from a week's KOL授權金 Bridge tab — see Step 6
│   ├── update_lic_row_bc.py            ← added 2026-09-23: refreshes all.html's calculator B/C (each Row's last 14 spend days up to week end) — see Step 6, run before update_kol_license_calc.py
│   ├── build_weekly_report.py          ← added 2026-09-16: computes all report data consts + templates the new week's HTML — see Step 3
│   └── build_all_lifetime.py           ← added 2026-09-16: recomputes all.html's kolLifetimeRows + date chips — see Step 6 (permanent replacement for the lost compute_all_lifetime.py)
├── _to_delete/                         (gitignored — staging area for files the user wants removed; device_bash on this bridge can't delete files directly, so anything to discard gets moved here for the user to delete themselves)
├── index.html                          ← static redirect, reads manifest.json, don't hand-edit weekly
├── manifest.json                       ← update this every week (see Step 4)
├── weeks.json                           ← shared week-picker data source (added 2026-08-26) — add one new entry to the top every week, see Step 3's 週次選單 note. Every report page fetches this at runtime; don't touch per-page week-picker code.
├── .gitignore                          (*.xlsx, _cache/, _to_delete/, .DS_Store, Mastersheet_Tab_Guide.md)
├── Mastersheet_Tab_Guide.md             (gitignored — internal data-reading instructions, read every week)
└── CLAUDE.md                           (this file)
```

> As of 2026-08-16: the two stray `Xnip*.jpg` screenshots in `AD Images/` (accidental saves) and the `HulkenJP - AD Report - Google 簡報.pdf` at project root (an old collaboration example, never meant to be pushed) have both been deleted by the user locally. If either resurfaces in a future `git status`/`git add`, don't push it — flag it to the user instead of assuming it's intentional.

---

## Report HTML structure reference

- CSS custom properties define the brand palette (`--brand`, `--brand-gold`, `--tan`, etc.) — reuse them, don't hardcode new colors.
- `.week-picker` / `.week-menu` / `.meta-chip` — the top-right week dropdown. **W34+ (changed 2026-08-26):** driven by `fetch('../weeks.json')` inside `initWeekPicker()`, not a per-page `WEEKS` array — see the 週次選單 note in Step 3.
- `.beta-badge` — small gold "BETA" pill, applied via `isBeta:true` on a `weeks.json` entry (both in the dropdown list and, for the current week, next to the static toggle-chip text).
- `.kpi-card.hero` — the ROAS tile gets special gold-gradient styling since ROAS is the headline metric across the whole report; keep that treatment when adding new weeks.
- Nav section IDs, W34 onward: `#overview`, `#channels`, `#meta-test`, `#meta-creative`, `#kol` (no more `#kol-calc` — see Step 3 note). W33's file still has all six; don't use it as the nav-ID reference for W34+.
- Image lightbox (`openLightbox`/`closeLightbox`) and thumbnail fallback (`onerror` → "缺圖" placeholder) already handle missing images gracefully — if an `AD Images/<Row>.jpg` is missing, the page still works, it just shows a placeholder.
- **Cursor spotlight (added 2026-09-16).** `#cursorGlow` — a soft gold radial-gradient div, first child of `<body>`, `position:fixed`, `pointer-events:none`, no explicit `z-index` — plus a small `mousemove` IIFE near the top of the closing `<script>` block that translates it to the cursor position (rAF-throttled, fades out on `mouseleave`). Purely decorative, present on both the weekly report and `all.html`. Relies on DOM order (painted first, so opaque cards/header/nav sit on top of it) rather than z-index — don't reorder it after other body content or add a competing `z-index` without checking it still stays behind cards. Since each new week is cloned from the previous week's HTML (Step 3), this carries forward automatically; no script changes needed to keep it in future weeks.

### Standalone `/all` page

`all.html` (project root; renamed from `kol.html` 2026-08-23 — see Step 6) reuses the weekly report's full CSS block, its `fmtInt`/`fmt2`/`fmtPct1`/`money` helpers, thumbnail/lightbox functions, `sortRows`/`sortableHead`/`bindSortHandlers`/`heatBg`, and `tagBadge()` — kept compatible on purpose so the two pages look and behave similarly. It differs from the weekly report in: no week-picker (single simplified `#lastUpdatedChip` instead), a 2-item nav (`#kol-lifetime`, `#kol-calc`) plus a link back to the main report, `AD_IMG_DIR = 'AD Images/'` (bare, no `../`), no `deltaChip` (unused — lifetime table has no WoW deltas), and its own two-layer filter UI (`.cat-filter` segmented toggle + `.ms-filter` searchable multi-select) with a live-recomputing Summary card (`.summary-card`) that the weekly report doesn't have. Unlike the weekly report's `#kol` table, `tagBadge()` **is** used here since the Lifetime table spans all creative, not just KOL. See Step 6 for the weekly refresh checklist and the full column/filter spec.

---

## Hosting / Cloudflare setup (reference — shouldn't need to touch this weekly)

- **Cloudflare account:** "HulkenJP" account under `leo4help@gmail.com` login (kept separate from the user's other Cloudflare account for a different client — same isolation principle as the GitHub accounts).
- **Cloudflare Pages project:** `hulkenjp`, connected to `leo4help/hulkenjp` on branch `main`, auto-deploys on every push — no action needed after `git push`, just allow ~1-2 min for the new content to appear at `https://hulkenjp.pages.dev`.
- **Clean URLs:** Cloudflare Pages' default "clean URLs" setting serves `/all.html` for a request to `/all` (and would do the same for any other `<name>.html` at the project root) — this is why `all.html` needs no server config to appear at `https://hulkenjp.pages.dev/all`. If it ever stops resolving, check Pages project → Settings → Builds & deployments → "Build output" clean URL toggle before assuming something else broke.
- **Zero Trust team domain:** `lucky-sun-db7c.cloudflareaccess.com`, Free plan (50 seats).
- **Access Application:** protects `hulkenjp.pages.dev`, Policy "HulkenJP Only" → Allow, `Emails ending in @wakazocorp.com`, Session Duration 30 days.
- **Login method:** One-Time PIN (email code) — added under **Integrations → Identity providers** (this was surprisingly hard to find in Cloudflare's current nav; if it moves again, use the Quick Search (⌘K) in the Zero Trust dashboard rather than guessing the sidebar).
- If the user ever reports the login screen showing "Sign in with Cloudflare" instead of an email box, the One-Time PIN identity provider got removed or "Accept all available identity providers" got turned off on the Application — check **Access controls → Applications → hulkenjp.pages.dev → Login methods**.

---

## Amazon 自家 ASIN 清單（2026-10-14）

`scripts/amazon_own_asins.json` 存使用者提供的 17 個自家 ASIN（Amazon 品牌／非品牌分類的「品牌ASIN」依據；比對不分大小寫；若之後使用者提供 `manage_products_data.csv` 且有衝突，以檔案為準並同步更新這個 json）。不需要再向使用者索取商品清單。

---

## Open items / things to double check with the user (not urgent, don't act unilaterally)

- **W40 (2026-10-07): R174 誤名在 W40 Bridge 仍未修正，已比照 W39 處理。** W40 的 `Hulken_Claude_Bridge.xlsx` 裡 09-24~09-30 仍是 `Row174｜…` + mirai R:174 名稱（Meta 匯出沒有回溯反映改名），所以同樣另存 `2026W40/Hulken_Claude_Bridge_fixed.xlsx`（14 列、28 格，改成 `TEST | Row173｜…` + beniko R:173，與 W39 `_fixed` 完全一致），快取推進（cutoff 2026-10-01）與 W40 週報／`all.html` 全部用 `_fixed`。10/1 起 R174 是真正 mirai 素材（在 `TEST | Row174｜…`），未動；另外 10/1 有 ¥1,491 的 beniko R:173 掛在 `TEST | Row174｜…` 行銷活動下，也是原始數據、未動。09-30 以前的資料已進快取，W41 起不會再遇到這段。
- **W40 Shopify 區塊：** 使用者這週給的是 `2026W40/Leo Report - 2026-09-08 - 2026-10-08.csv`（只有近一個月），所以與 W39 的 `SP - 2026-01-01 - 2026-09-30.csv` 合併成 `2026W40/SP - 2026-01-01 - 2026-10-07 (merged).csv`（重疊日以新檔為準——只有 3 天工作階段數差 1~2，訂單/銷售完全一致；10-08 不完整日已排除）再跑 `build_shopify_section.py`。使用者 W40 選擇延續 Shopify 區塊。
- **W41 KOL_cost_data 誤標（2026-10-14）：** mone（R186，¥66,000，10/11~11/9）的授權金攤提列名稱寫成 `A:KOL-mone-185_`（R185 是 toco），已在 `2026W41/Hulken_Claude_Bridge_fixed.xlsx` 改成 `A:KOL-mone-186_`（4 列），並請使用者修正 Mastersheet 來源；W42 若 Bridge 仍是舊名要再改一次。
- **W41 TEST/General 手動校正（使用者 2026-10-14 告知，Meta 匯出前忘了改名，不重新上傳）：** TEST→General：Row 90、119、169；General→TEST：Row 92、180、184。比照 W40 做法：`2026W41/Hulken_Claude_Bridge_fixed.xlsx` 整份改名（273 格），快取中由 W41 Bridge 併入的 10-01~10-07（70 列）同步改名並重算 `testFlag`。另外 R185（toco）有一支廣告誤放在 `Row186｜…` 行銷活動（10/8~10/14 ¥14,687，已暫停）——素材／KOL 統計一律以**廣告名稱**（ad 層級的 NameRow）歸屬，所以已正確算在 toco-185，不需改資料；兩個活動都是 General，TEST 分類也不受影響。
- **W40 TEST/General 手動校正（使用者 2026-10-07 告知，已在 Meta 後台改名但不重新上傳 Bridge）：** Row 90、176、177 應為 TEST（使用者忘了在行銷活動名稱加 `TEST | `），Row 89 改回 General（拿掉 `TEST | `）。處理方式比照「如果重新匯出 Bridge」的結果：`2026W40/Hulken_Claude_Bridge_fixed.xlsx` 整份 154 格行銷活動名稱已改，快取裡由 W40 Bridge 併入的 09-24~09-30 那段（56 列）也同步改名並重算 `testFlag`；09-23 以前的快取維持原名（跟實際歷史一致）。下週 Bridge 匯出應該已經反映新名稱，若沒有再比照處理。
- **W40 R183 授權金幽靈列誤植為 iry（2026-10-07）：** `KOL_cost_data` 裡 R183（haruka，¥132,000，10/6~11/4，日攤 ¥4,400）的幽靈列廣告名稱寫成 `A:KOL-iry-183_`，週報因此多出一列「A:KOL-iry-183」只有授權金。iry 實為 R181（授權金 ¥0），媒體廣告命名無誤。使用者已在 Mastersheet `KOL_cost_data` 把 10/6~11/4 全部改成 `A:KOL-haruka-183_`（來源已修正），本週只把 `_fixed` Bridge 那 2 列（10/6、10/7）同步改名後重建，不需要 `NAME_ALIASES`（曾短暫加過，已移除）。
- **W40 Rakuten RPP 數據補登（2026-10-07）：** 使用者在 Weekly Report Manual 補上 2026-10-01 RPP（Cost 30,000／Impr 110,000／Click 506／Purchase 21／Value 424,977），未重新上傳，已直接寫進 `2026W40/Hulken_Claude_Bridge_fixed.xlsx` 的 Weekly Report Manual 再重建。
- **W39 (2026-09-30): R174 上刊錯誤，已在 W39 資料層修正 —— W40 建置時務必檢查。** 使用者告知 10/1 前名為 `A:KOL-mirai_B:影片_C:親子戶外活動_D:親子戶外活動_E:collections_R:174_Z:` 的廣告，實際投放的是 beniko 素材（應為 `A:KOL-beniko_B:影片_C:畫家推薦_D:畫家推薦_E:collections_R:173_Z:`），所以 R174 在 10/1 前**媒體花費為 0**；使用者已在 Meta 後台改名並從 10/1 起正式投放真正的 R174，並表示不改 Bridge、下週數據會正常。處理方式：保留原始 `2026W39/Hulken_Claude_Bridge.xlsx` 不動，另存 `2026W39/Hulken_Claude_Bridge_fixed.xlsx`（純數值版，只把那 14 列 2026-09-24~09-30 的 `廣告名稱` 改成 R173，其餘 6 個分頁逐格核對一致），W39 週報與 `all.html` 全部改用 `_fixed` 版重建。R174 的 KOL 授權金幽靈列（9/25 起攤提，W39 ¥15,402）**沒有搬動**，仍掛在 R174（已簽約、尚未上線的狀態）。另外 `scripts/update_lic_row_bc.py` 補了一個修正：已存在於 `LIC_ROW_DATA`、但現在完全沒有媒體列的 Row 會把舊的 B/C 清空（以前會殘留舊值）。**W40 請注意：** (1) `update_cache_incremental.py` 會從 W40 Bridge 取 09-24~09-30 併入快取 —— 先確認 W40 Bridge 裡那段日期已經沒有 `R:174` 的媒體列（即 Meta 匯出已反映改名）；如果還有，比照上面把 10/1 前的改成 R173 再併入。(2) 誤名廣告原本掛在 `Row174｜A:KOL_B:HulkenJP_C:CPA_D:BT_Z:`（無 TEST），R173 自己的廣告在 `TEST | Row173｜…`；使用者確認 R173 應整支歸 TEST，所以 `_fixed` 版也把那 14 列的 `行銷活動名稱` 改成 `TEST | Row173｜A:KOL_B:HulkenJP_C:CPA_D:BT_Z:`（General 因此少 ¥27,684、TEST 多 ¥27,684）。W40 若 Bridge 仍有這段舊資料，兩個欄位都要一起改。

- **W37 (2026-09-16): `Weekly Report Manual` sheet has an ambiguous `Week_1st_day` label.** 7 rows that are actually this week's (W37) `Weekly Report Manual` data are tagged with `Week_1st_day = 2026-09-03` (W36's own date), duplicating the label already used by W36's real 7 rows (14 rows total under that one date instead of 7). Worked around this week via explicit row-index ranges (rows 54-60 vs 47-53) rather than filtering by date — see `scripts/build_weekly_report.py`'s `--manual-cur-idx`/`--manual-prev-idx` fallback. Flag to whoever maintains the Manual sheet so the underlying label gets corrected; otherwise every future script run risks silently pulling the wrong week unless someone catches the row-count mismatch (the script does check for this and raises rather than guessing, but the sheet itself is still wrong).
- **W35 (2026-09-02): 6 ad creative rows have no `AD Images/<Row>.jpg` yet** — Row 80, 152, 153, 154, 155, 157 (all referenced in this week's `Claude_Analysis_Data`, several also newly appearing in the `KOL授權金` tab). Page still works via the built-in 缺圖 placeholder, but flag to the user in case screenshots are still pending.
- `_to_delete/` has three old files (`hulken_kol_license_calculator.html`, `hulken_week31_report_copy_for_edit.html`, `kol.html` — the last one moved here 2026-08-23 when it was superseded by `all.html`, never published) waiting for the user to manually delete from Finder (the device bridge cannot delete files on the user's machine).
- After the next successful push, confirm `https://hulkenjp.pages.dev/all` resolves correctly and `https://hulkenjp.pages.dev/kol` is gone (should now 404 or fall through, since `kol.html` is no longer in the repo) — first time this rename is going live.

## 短網址 go.hulken.co.jp（2026-10-22 建立）
- 方案 A：自架在 Cloudflare Pages，獨立專案 **hulken-go**（同 repo leo4help/hulkenjp，Root directory = `golinks`，無 build），程式在 `golinks/_worker.js`。
- 這個專案**公開、不掛 Cloudflare Access**（網紅粉絲要能點），只做「讀 D1 → 302 跳轉 + 記點擊」，不提供任何寫入 API。新增/修改短網址只能從 hulkenjp.pages.dev（有 Access）做。
- D1：與週報共用 `hulken-report`，binding 名稱 `DB`。表：`links`（slug NOCASE 主鍵、url、note、active、clicks、created_by、created_at、last_click_at）、`link_clicks`（每次點擊；is_bot=1 為預覽爬蟲，不計入 clicks）。
- 未知 slug、根目錄、非 http(s) 目標 → 一律導回 https://hulken.co.jp/。robots.txt 禁止爬取。
- DNS：hulken.co.jp 在 **GoDaddy**（ns17/ns18.domaincontrol.com），主網域與 www 指向 Shopify，無 MX。需請 Caro 那邊在 GoDaddy 新增 `CNAME go → hulken-go.pages.dev`，再到 hulken-go 專案 Custom domains 加 `go.hulken.co.jp`。
- push 時要記得 `git add golinks`。
- 2026-10-22 狀態：hulken-go 已建立並部署（D1 binding DB 已設定），go.hulken.co.jp 已加到 Custom domains（等 GoDaddy CNAME，狀態 Initializing）。D1 有一筆測試短網址 `test`（可刪）。尚未做：在 hulkenjp 加 /api/links 與 UTM 頁「產生短網址」按鈕。
- 2026-10-26：GoDaddy CNAME 已加、go.hulken.co.jp 在 hulken-go Custom domains 為 Active。hulkenjp 根目錄 `_worker.js` 新增 `GET/POST/DELETE /api/links`（同樣驗 Access JWT；**2026-10-27 起權限與 Insight 編輯分開**：所有通過 Access 的 @wakazocorp.com 帳號都能看、能建立；刪除限建立者本人或 `ALLOWED_EDITORS`（管理員）；`ALLOWED_EDITORS` 仍只管 Insight 編輯；slug 不分大小寫、不填自動 6 碼（不含 0/o/1/l/i）；保留字 api/robots/favicon/admin/www；刪除只刪 links 列，link_clicks 保留，被刪的 slug 會導回首頁）。`utm/index.html` 仿 innodanc 加「2. 一鍵產生短網址」與「最近建立的短網址」（從 /api/links 讀，含點擊數、原網址、刪除、匯出 CSV），原本存 localStorage 的 UTM 紀錄已拿掉。

**樂天業績改用 RMS WEB SERVICE（2026-11-09 起）：** `scripts/rakuten_orders.py <起日> <迄日> [--json]` 用「楽天ペイ受注API」（searchOrder → getOrder version 7）抓每日訂單數與金額，不用登入 RMS。金鑰在 `.secrets/rakuten.env`（gitignored，**絕不 commit、絕不印出**），licenseKey 最長 3 個月須在 RMS 重新發行。組織允許清單已加 `api.rms.rakuten.co.jp`，可直接用 device_bash 執行。口徑：`goodsPrice`＝`totalPrice`＝R-Karte「売上」（11/1–11/7 逐日比對一致，11/5 差 ¥100）；`requestPrice` 是扣掉點數／優惠券後的請款金額；取消單（orderProgress=900）另計不算業績。訂單日以 orderDatetime（JST）計。R-Karte 的訪客數／轉換率沒有 API，仍需登入後台。

**ChatGPT 廣告（OpenAI Ads，2026-11-08 開始投放，導 Shopify）：** `scripts/openai_ads.py <起日> <迄日> [--json]` 抓每日 impressions／clicks／spend／conversions／sales（唯讀）。金鑰 `.secrets/openai_ads.env`（gitignored，絕不印出）；允許清單已加 `api.ads.openai.com`。API 細節：GET `/v1/ad_account/insights`（time_granularity=daily、aggregation_level=ad_account、date_range+timezone=Asia/Tokyo）；銷售額要 POST `/v1/conversions/insights`，aggregation_level 只能 campaign/ad_group/ad 且**必須帶 entity_ids**（先用 insights aggregation_level=campaign 取 campaign_id）；`order_created_attributed_sales` 是字串。urllib 預設 UA 會被 Cloudflare 擋（error 1010），要帶自訂 User-Agent。2026-11-10 與 Ads Manager 核對一致（點擊 163、轉換 1、¥20,999、花費 ¥19,802、ROAS 1.06）。歸因預設點擊 30 天＋瀏覽 1 天（Meta 是 7 天點擊＋1 天瀏覽），兩者 ROAS 不可直接比較。花費約延遲 7–8 小時、轉換至少延遲 1 天。
**週報待辦（W45 起）：** 全渠道表新增「ChatGPT」列（花費／回報營收／ROAS／點擊）；Shopify ROAS 分母改為 Meta＋Google＋ChatGPT 花費；Overview 花費合計納入 ChatGPT；Insight 註明歸因口徑差異。build_weekly_report.py／build_shopify_section.py 尚未改，W45 製作時一併實作並核對。

## 週報 v2 格式（W45 起，2026-11-11 使用者指定，取代舊版面）
- 建置：`python3 scripts/build_weekly_report_v2.py <週資料夾> <週起始日>`（渲染 JS 在 `scripts/report_v2.js`，CSS 沿用上一週報告的 `<style>`）。舊的 `build_weekly_report.py`／`build_shopify_section.py`／Highlight 不再用於週報本體；all.html 三支腳本照舊（需先跑 `build_mcp_bridge.py` 產生 `_mcp.xlsx`，快取推進流程不變）。
- 組別：(A) Meta＋Google（品牌＝Shopping-260621＋Pmax-260622、非品牌＝Pmax-260530）＋ChatGPT｜Shopify；(B) 樂天 RPP（720h）＋TDA（照報表）｜R-Karte；(C) Amazon SP｜Seller Central。
- Part 1：8 週平台營收堆疊＋廣告花費線、可展開標準表（Google 再展開品牌／非品牌）。Part 2 依 C→B→A：6 張 8 週趨勢圖＋標準表＋空白洞察表；C 含 Amazon 品牌／非品牌＋排除清單；A 含 Meta 素材表（平均＝本週 Meta 帳戶媒體 ROAS，花費 < ¥5,000 歸「樣本不足」，原廠標記篩選，含授權金 ROAS 小字）。Part 3：Recap＋Action Plan（空白，線上編輯）。
- 平台營收／平台 CVR 只放組別層級（全店合計，各廣告平台歸因互相重疊）。(A) 花費不含 KOL 授權金（授權金＝KOL_cost_data 本週列）。
- 洞察 key：groupC／groupB／groupA／recap（recap 帶 actions）；`_worker.js` BLOCK_KEYS 已加入。
- `<週>/_data/`：groupA_weekly.json、groupBC_weekly.json、meta_ads_w<NN>.txt、meta_creatives_w<NN>.json、kol_license_week.json、amazon_platform_daily.json、rakuten_rkarte_daily.txt、rakuten_ads_daily.json（都是原始資料，不 push）。
- 時區：device 的檔案時間是 UTC，寫給使用者前一律換算日本時間（W45 曾把 TDA 下載時間 UTC 22:31 誤寫成當天，實為 JST 11/12 07:31）。
- **Overview 堆疊圖（2026-11-11 使用者要求）：** 資料從 2026 W1（1/1，週四）起，存在 `<週>/_data/overview_ytd.json`（每週 shopify／amazon／rakuten 平台營收＋spendA／B／C），上方時間條（雙把手＋近 8／12／26 週／全部）預設近 8 週。每週只要在檔尾加一週。來源：Shopify MCP、Amazon 業務報告（內建瀏覽器）、樂天受注 API（63 天上限，要分段；樂天店 4/13 開賣）＋R-Karte；花費 Meta MCP 週、Google MCP（5/30 起投放）、Amazon AD（6/27–7/8 Mastersheet、W28 7/9–7/15 = `2026W45/Sponsored_Products_AdGroup_Nov_11_2026.csv` 只有總覽 ¥174,662、W29–W32 Weekly Report Manual、W33 起 SP 搜尋字詞檔）、樂天廣告 RPP／TDA PDF（使用者確認：Amazon AD、RPP、TDA 都是從最早有資料的日期才開始投放；重疊週以 PDF 為準，不用 Manual）。
- **互動功能（2026-11-11）：** Part 1 圖表有組別 A／B／C 複選篩選（長條與花費線一起變）；Part 2 每組 6 張圖各自有時間條（2026 W1 起，預設近 8 週，三組互不連動），資料在 `<週>/_data/groups_ytd.json`（每週每組的渠道 cost／imp／clicks／conv／rev＋平台 sales／orders／sessions；W1–W37 來源見 `early_metrics_w1_w37.json`，樂天 9/17 前アクセス人数用 R-Karte `/access/shop/api/page/1?period=daily&select_date[]=…`（內建瀏覽器，2024-11 起可查），訂單數用受注 API）。表格一律本週 WoW、不受時間條影響；所有表格標題可點擊排序，預設廣告 ROAS 大到小（子列在各自上層內排序，合計列固定在底）。滑鼠移到圖上顯示該週所有數值（長條含合計）。每週新增一週時，要在 overview_ytd.json 與 groups_ytd.json 各加一筆。
- **Amazon 排除執行紀錄（2026-11-11）：** 使用者要求後，Claude 用內建瀏覽器在 Amazon 廣告後台（唯一的廣告活動 Amazon - AUTO Campaign，廣告活動層級「排除投放」）加了 1 個負面關鍵字（排除確切文字）＋7 個負面產品 ASIN。已排除清單存在 `scripts/amazon_excluded.json`（含先前既有的 2 個關鍵字、5 個 ASIN），週報排除清單的「狀態」欄依它顯示「✓ 已執行（日期）」／待執行。之後每次執行排除都要更新這個檔。Meta 素材表：移除「類型」「上週花費」「上週 ROAS」，每個數值下方都有 WoW（W44 同 Row 全部 Meta 媒體成效為基準）。
- **(A) 官網漏斗圖（2026-11-11）：** (A) 第 7 張圖（整列寬）＝加入購物車率（sessions_with_cart_additions ÷ sessions，右軸）＋加購→結帳完成率（sessions_that_completed_checkout ÷ sessions_with_cart_additions，左軸）。資料：Shopify MCP `FROM sessions SHOW sessions, sessions_with_cart_additions, sessions_that_reached_checkout, sessions_that_completed_checkout TIMESERIES day`，週加總存在 groups_ytd.json 的 A.platform.cart／reach／comp。
- **（2026-11-11）** Amazon 品牌／非品牌併入 (C) 標準表：Amazon AD 可展開為「Amazon AD 品牌／非品牌」（比照 Google），獨立的品牌／非品牌表已移除。洞察區塊（groupC／B／A／recap）在非編輯者檢視時，沒內容就整塊隱藏；recap 全空時 Part 3 標題、區塊與導覽連結一起隱藏（編輯者仍看得到空白表可填）。W45 洞察已寫入 insights.json（使用者口述、Claude 潤飾）。
- **(A) 廣告渠道篩選（2026-11-11）：** (A) 時間條旁有 Meta／Google／ChatGPT 篩選（Google＝品牌＋非品牌合併；表格內 Google 仍可展開品牌／非品牌），會連動 (A) 的花費／廣告營收／廣告 ROAS／（平台 ROAS 屬平台指標，分母固定＝(A) 全部渠道花費，不受篩選影響）／CPM／CTR／廣告 CVR 圖與本週成效表；平台營收、平台 CVR 不變；官網漏斗圖會跟著篩選：全選＝全站，篩選後＝所選渠道導流的工作階段（Shopify 參照來源：Meta＝instagram／facebook／threads（含自然社群）、Google＝google／googlesyndication（含自然搜尋）、ChatGPT＝chatgpt（參照常被移除，偏低）），資料在 `_data/funnel_by_source.json`（每週 [sessions, cart, comp]，Shopify MCP `WHERE referrer_name IN (...) TIMESERIES day` 逐日加總成週四起的週）；含授權金 ROAS 只在有選 Meta 時顯示。(A) 的核心洞察放在本週成效表下方，Meta 素材表標為「附錄」放最後（B、C 維持原順序）。Overview 不受此篩選影響。
- **篩選鈕行為（2026-11-11 使用者要求）：** 週報裡全部三個篩選器——Part 1 組別（A · Shopify／B · 樂天／C · Amazon）、(A) 廣告渠道、附錄素材表的原廠標記——都共用 `chipFilter()`（新增篩選器一律用它，不要再用 checkbox 勾選式）：預設全選；全選時點某一個＝只看那一個；之後點擊為加選／取消；全部取消自動回全選；「全選」鈕一鍵回全選。
- **花費佔比欄（2026-11-11）：** 標準表在「廣告花費」右邊有「花費佔比」：Overview 每列 ÷ 三通路合計花費；各組表每列 ÷ 該組合計（(A) 依渠道篩選後的合計）。WoW 同樣用 %。
- **Overview 曲線切換（2026-11-11）：** 堆疊圖上方「曲線」切換鈕：廣告花費（預設）／廣告 ROAS（所選組別的廣告營收 ÷ 廣告花費，不含授權金，右軸倍數；廣告營收取 groups_ytd.json 各組渠道 rev 加總），兩者都跟 A／B／C 篩選連動。
- **檢視者模式（2026-11-11）：** 編輯者在標題列可按「👁 檢視者模式」：隱藏編輯／還原鈕、發佈鈕，空白洞察區塊與空白 Part 3 依檢視者規則隱藏，週次選單隱藏其他封存週；封存中也能預覽。狀態存在 sessionStorage（同分頁重新整理仍維持），按「退出檢視者模式」回來。純前端切換，伺服器權限不變（真正的檢視者仍被 _worker.js 擋在封存週外）。
- **發佈／封存（2026-11-11 使用者要求，W45 起每週）：** `_worker.js` 的 `GATE_FROM = "2026W45"`，此週起的資料夾預設「封存」，只有 ALLOWED_EDITORS 能開；檢視者開到會得到「尚未發佈」頁，`/weeks.json`、`/manifest.json` 也會對檢視者濾掉封存週（首頁自動跳到最新已發佈週）。報告標題列的「發佈／封存」按鈕（只有編輯者看得到）呼叫 `PUT /api/publish {folder, status}`，狀態存在 D1 `publish_state`，每次操作寫 `publish_history`。新週推上線後一律是封存，使用者自己按發佈；不要替他發佈。
- W45 待補：Amazon 11/11 工作階段（業務報告更新後補，目前平台 CVR 用 11/5–11/10）；新 Row 209–211（再入荷 RT）素材表沒有原廠標記，顯示 NULL。
- **W46 起的 v2 每週建置（2026-11-19 定案，取代 W45 的臨時計算）：** ① 快取推進（同前）→ ② Meta MCP → `mcp_to_csv.py meta`、Google MCP → `mcp_to_csv.py google` → `build_mcp_bridge.py` 產生 `_mcp.xlsx` → ③ 非 MCP 數字寫進 `<週>/_data/manual_inputs.json`（chatgpt＝`openai_ads.py`；shopify＝Shopify MCP sales＋sessions（含 cart／reach／comp）週加總；funnel＝`FROM sessions ... GROUP BY referrer_name` 依 Meta＝instagram+facebook+threads、Google＝google+googlesyndication、ChatGPT＝chatgpt 加總；rakuten_ads／rakuten_platform（`rakuten_orders.py`，R-Karte アクセス人数抓不到時 sessions 填 null）；amazon_platform（Seller Central 業務報告 102，內建瀏覽器；改日期要 reload 才會重抓，表格欄位是橫向虛擬捲動，總計列在 innerText 可直接讀）＋note＋cvrLabel；license_row_fix、name_alias）→ ④ `python3 scripts/build_v2_week_data.py <本週> <起始日> <上週>` 產生 `_data/` 全部 JSON（8 週表往前推一週、YTD 加一週、素材表 WoW 基準＝上週素材 JSON）→ ⑤ `build_weekly_report_v2.py` → all.html 三支 → manifest／weeks → 縮圖 → 瀏覽器檢查。
- **W48 起使用者不放任何檔案（2026-11-25 確認）：** 週資料夾 `<年>W<週>/`（含 `_data/`）由 Claude 自己建立；Bridge、Amazon SP 搜尋字詞 CSV、各平台數字都由 Claude 抓。使用者只需在 Chrome 保持登入 Amazon Ads／Seller Central／樂天 RMS（ad.rms 與 R-Karte）；遇到登出就停下來請他登入。
- **Bridge 資料不完整要留警示（2026-12-02 使用者指示）：** 讀 Bridge 任何分頁時，若發現本週該有的資料缺日、缺列、停在舊日期或明顯沒更新，週報照做但要在報告註記（manual_inputs 的 note／rakuten_note 等）並在回報時列出警示，不可默默沿用舊資料。另：歷史媒體數據已存在 `_cache/ad_data_historical_cache.pkl.gz`（2026-01-01 起，每週由前一週的 `_mcp.xlsx` 推進），Bridge 的 Claude_Analysis_Data 原始列實際上已不需要；KOL 授權金與原廠標記預計改由新需求 Brief 系統（Cloudflare Worker export）提供，切換規則待使用者下次製作週報時給。
- **Bridge 改由 Google Sheet 取得（2026-11-26 使用者要求，W48 起）：** 使用者不再手動放 Bridge。每週用 Google Drive MCP（`download_file_content`，匯出 xlsx）下載 https://docs.google.com/spreadsheets/d/17BxdPA2jhVfxpSkzsH1S11gdtL0zUQKgcOQiVB6HMsE ，存成 `<週>/Hulken_Claude_Bridge.xlsx`（KOL授權金 分頁、Mastersheet 的 Row／原廠標記都從這份讀）。Drive MCP 讀不到或分頁結構變了就停下來問。
- **Amazon SP 搜尋字詞 CSV 改由瀏覽器下載（2026-11-25 使用者要求，W47 起）：** 使用者不再自己下載。Chrome 開 https://advertising.amazon.co.jp/campaign-manager/sp/campaigns/A08216252AAQGRWBFGJNI/ad-groups/284176840935564/ads?entityId=ENTITY2MPMU2HMHD647&accountId=amzn1.ads-account.g.apcxgnsievvv6sdtlc2hd1nv1 → 點「Search terms」分頁（直接打 search-terms 網址會被導回，要點分頁）→ 日期選本週起訖 → Apply → Export，檔案會下載到 ~/Downloads 的 `Sponsored_Products_SearchTerm_<Mon>_<D>_2026.csv`（~/Downloads 已授權掛載在 `$HOME/mnt/Downloads`）→ 複製到 `<週>/` 與 `amazon_data/`。注意匯出上限 300 列，合計會比 UI 略低（歷來同基準）。
- **助攻係數參考表（all.html 計算機下方，2026-11-26 使用者要求，W47 起每週更新）：** Caro（KOC 簽約負責人）擔心只看 Meta ROAS 會誤殺助攻好的 KOC。計算機公式不變，下方加一張參考表＋定義說明。每週步驟：① Shopify MCP `run-analytics-query`：`FROM sales SHOW total_sales, orders GROUP BY utm_content WITH FIRST_CLICK_ATTRIBUTION, LAST_CLICK_ATTRIBUTION SINCE 2026-01-01 UNTIL <週末日> ORDER BY total_sales__first_click DESC LIMIT 3000`，結果 JSON 存 `<週>/_data/shopify_first_last_click.json`（utm_content＝Meta 廣告 ID）；② 結果中不在 `_cache/meta_ad_names.json` 的廣告 ID，用 Meta MCP `ads_get_ad_entities`(level ad, object_ids, fields id,name) 補進去（累積檔，不要覆蓋舊的）；③ all.html 三支跑完後執行 `python3 scripts/update_assist_coef.py --bridge <週>/Hulken_Claude_Bridge_mcp.xlsx --bridge-cutoff <起始日> --shopify <週>/_data/shopify_first_last_click.json --end-date <週末日>`（以 `<!-- assist-coef start/end -->` 標記整段替換，可重跑）。定義：首尾營收＝首次×50%＋最後×50%；係數＝(Row 首尾營收÷Row Meta 營收)÷全帳戶平均比例（W47＝0.62）；表中 ROAS 一律含授權金（使用者 2026-11-26 指定）：Meta ROAS（含授權金）＝Meta 營收÷(媒體花費＋期間內攤提授權金 ghost rows)；調整後 ROAS＝Meta ROAS（含授權金）×係數（限 0.6～1.5）；表上方有「Meta ROAS（含授權金）大於/小於 X」「調整後 ROAS 大於/小於 Y」篩選器；門檻維持預設（使用者 2026-11-26：先用現在條件）；入口型 ≥1.2、偏收割 ≤0.8；首次＋最後訂單 <15 筆或上線 <21 天 → 以 Meta 為準；只列累計媒體花費 ≥¥30,000 的 KOL。門檻是 Claude 提的預設值，使用者／Caro 若要改，改腳本頂端常數。輸出若顯示 unmapped ad ids with sales > 0，代表 ②沒補齊。
- **樂天廣告數字取得方式（W47 確認）：** Chrome（使用者已登入 RMS）→ RPP：`https://ad.rms.rakuten.co.jp/rpp/reports` 集計期間「日ごとに表示」→ この条件で検索；**畫面日期會少一天**（瀏覽器時區把 API 回傳的 `effectDate` 往前顯示一天，例如 API 11/19 顯示成 11月18日），要用 XHR hook 讀 `/rpp/api/reports/search` 的 JSON（`effectDate`、`ctr`、`totalUsersReport.clicksValid／adSalesBeforeDiscount／type720H.gms／cv`）才準；RPP 只更新到昨天。imp＝Σ(clicks÷CTR)。TDA：`https://ad.rms.rakuten.co.jp/tda/performanceReport` 日ごとに表示，表格日期正確（含當天即時數），imp 用ビューアブルインプレッション、conv／rev 用ビュースルー含む欄位。新增 manual_inputs `rakuten_note`（Overview 註記「樂天：…」）。**R-Karte アクセス人数（工作階段）優先讀 Bridge**：Bridge Google Sheet 的 `Bot_樂天流量` 分頁（LINE bot 每天台灣 9:51 寫入最近 31 天；維度＝總覽 的 売上／売上件数／アクセス人数／転換率／客単価，另有裝置、新舊客、來源）→ 週加總 アクセス人数 填 `rakuten_platform.sessions`（多天 CVR＝Σ件数÷Σアクセス人数，不要平均每日比率）；業績仍以受注 API 為準。Bridge 沒有時才開 Chrome：`https://datatool.rms.rakuten.co.jp/datatool/top` 分頁內 fetch `/datatool/api/get-sales-index?period=daily&startDate=yyyyMMdd&endDate=yyyyMMdd`（1001 売上、1002 件数、1003 アクセス人数、1004 転換率、1005 客単価；回傳 HTML＝被登出，停下來請使用者登入 RMS；不要讀畫面文字，Chrome 可能自動翻譯）。W47 時 RMS 主選單登出（ad.rms 仍可用），改讀 Bridge 成功。新增 manual_inputs `prev_rakuten_sessions`（補上週 sessions，W47 用來補 W46＝2,902）。
- **本週專題區塊（W47 起）：** `extra_sections.json`（key＝週起始日，值＝區塊陣列）→ `scripts/week_extra.py` 插在 Part 3 Recap 之後、報告最末，nav 加「專題 · …」；`build_weekly_report_v2.py` 結尾自動套用，重建不會遺失。W47＝黑五 EDM（Shopify `FROM sales ... WHERE utm_source IN (email,line,shopify_email) GROUP BY day, utm_source, utm_campaign WITH LAST_CLICK_ATTRIBUTION`＋sessions 同條件；建議中段、最後一天各追加一則）。
- **Amazon Ads API（2026-11-23 審核通過，串接中）：** `scripts/amazon_ads_api.py`（auth-url／exchange／profiles／use-profile／sp-searchterm），JP＝FE region（授權 apac.account.amazon.com、token api.amazon.co.jp、API advertising-api-fe.amazon.com，scope advertising::campaign_management，redirect https://localhost（沿用既有 LWA app「HULKEN JP Ads API」的 Redirect URL））。金鑰 `.secrets/amazon_ads.env`（使用者自己填 client id／secret；refresh token 由 exchange 寫入；絕不印出、絕不 commit）。2026-11-25 狀態：授權完成（LWA app「HULKEN JP Ads API」，refresh token 已存），profile＝766039947029401（JP seller HULKEN Japan，已 use-profile）；api.amazon.co.jp、advertising-api-fe.amazon.com 已在允許清單；報表下載網域 offline-report-storage-us-west-2-prod.s3.us-west-2.amazonaws.com 已加入；W47 試抓成功（607 列，花費 ¥144,310＝後台 UI 一致；CSV 300 列上限版為 ¥128,405），存 `2026W47/_data/amazon_sp_searchterm_api.json`。**使用者 2026-11-25 決定 W47 起改用 API**：`python3 scripts/amazon_ads_api.py sp-searchterm <起> <迄> --out <週>/_data/amazon_sp_searchterm_api.json --csv amazon_data/Sponsored_Products_SearchTerm_<起>_<迄>.csv`（轉成與瀏覽器匯出同格式 8 欄 CSV，build 腳本照舊讀；報表約 1–3 分鐘產生，device_bash 限時 180 秒，逾時就用 `download <reportId>` 續抓）。不再用瀏覽器匯出（上方「Amazon SP 搜尋字詞 CSV 改由瀏覽器下載」那條作廢，瀏覽器匯出版仍留在 2026W47/ 備查）。W47 報告已在 Amazon note 註明口徑切換、WoW 略偏高。完成後取代瀏覽器匯出 Search Term CSV（注意 CSV 有 300 列上限，API 沒有，總數會比舊口徑高）。
- **活動檔期標記（W47 起）：** `build_v2_week_data.py` 的 `CAMPAIGN_NOTES = {'Z:黑五': '黑五', '再入荷': '再入荷'}` 依行銷活動名稱給素材 `camp` 標籤；報告素材表顯示深色徽章，篩選列多一個「活動檔期」（無標籤＝一般）。新檔期活動（例如 Z:聖誕）加到這個 dict 即可。
- **manual_inputs 新欄位（W47 起）：** `rakuten_missing`（字串，例「樂天後台故障」）→ 樂天組別整列顯示「本週未取得（…）」、Overview 註明三通路合計不含樂天；`prev_amazon_platform`（sales／orders／sessions）→ 覆寫上週 Amazon 平台數（上週只抓到 6 天、本週補成 7 天時用）。
- **W47 資料備註：** Amazon 平台 11/25 已於 11/26 補上（7 天：¥1,720,905／93 單／8,886 工作階段）；樂天（使用者 11/25 晚上告知後台恢復後補上）：11/26 補成 7 天完整值（平台 ¥5,789,686／302 單／R-Karte アクセス人数 6,587；RPP ¥58,356→720h 營收 ¥2,275,876；TDA ¥108,672→¥1,336,928），W46 sessions 補 2,902；R-Karte 用 datatool API 抓（重新登入 RMS 後可用）；黑五素材 Row 236–241 原廠標記維持 NULL；R233 sarari、R242 riko.n 授權金 ¥0；R233 是合作夥伴 IG 貼文，MCP 拿不到 thumbnail_url，由使用者提供截圖裁切成 AD Images/233.jpg（這類素材縮圖要請使用者給截圖）。
- **ChatGPT 展開到廣告群組（W46，使用者要求）：** `openai_ads.py <起> <迄> --adgroups`（insights aggregation_level=ad_group＋conversions/insights aggregation_level=ad_group 取營收）；`build_v2_week_data.py` 自動抓本週與上週存成 `_data/chatgpt_adgroups.json`，並把上週 ChatGPT 渠道改成重抓值（轉換回補，讓子列加總與上層一致；W45 營收 ¥37,199→¥53,399）。`report_v2.js` 的 ChatGPT 列可展開（data-g="GPT"），上週有、本週沒投的群組標「本週未投放」。
- **本週 Highlight 接回 v2（W46，使用者要求把討論結論放在 Highlight 當 To Do）：** `build_weekly_report_v2.py` 結尾呼叫 `week_highlight.apply()`，`highlights.json` 有登錄該週才出現，位置在 Part 1 標題之前、nav 第一個；文字一樣可線上編輯（/api/highlights）。push 要加 `highlights.json`。
- **Amazon 平台 CVR 小字**：`report_v2.js` 原本寫死「11/5–11/10」，W46 改為讀 `C[-1].platform.cvrLabel`（W45 資料已補 cvrLabel）。
- W46 資料備註：Amazon 業務報告 11/18 尚未提供（平台以 11/12–11/17 六天計，WoW 偏低）；樂天本週無廣告數據（使用者告知），平台營收用受注 API、工作階段未取得；KOL_cost_data 授權金列命名例外：`A:KOL-natsuki-228`→Row229、`A:KOL-shachi-228`→Row228、`A:KOL-toku218`→Row218（manual_inputs 的 license_row_fix）；Row227 廣告名稱 `A:KOL-d_style_…` 因底線被切成 `KOL-d`，顯示名用 name_alias 改回 `KOL-d_style`（請使用者後台改名成不含底線）。新 Row 220–222、227 原廠標記 wakazo-kol（二次利用）。

## W48（2026-11-26～12-02）腳本更新與資料備註
- `build_mcp_bridge.py --brief-dir <W資料夾>`：授權金攤提改讀 `brief_kol_daily_cost.csv`（ghost row 名稱 = `{A段}-{Row}_`，對齊 Meta NameRow）；原廠標記改讀 `brief_meta_creatives.csv`。
- `update_kol_license_calc.py --brief-periods <W資料夾>/brief_kol_periods.csv`：firstWave 改由 kol_periods（is_primary==1）產生；`--bridge` 改為選填。
- `build_v2_week_data.py`：活動檔期（camp）與再利用（reuse）改讀 brief_meta_creatives 的 season / is_reuse。
- Meta ad-level 一定要「逐日」撈，7 天一次撈會被截斷（W48 少約 22%）；合併後要對帳戶層級日總額。
- Amazon 廣告：`scripts/amazon_ads_api.py sp-searchterm --out --csv`；日別 spCampaigns 存 `_data/amazon_sp_daily_api.json`。
- W48 資料備註：Amazon 平台 12/2、R-Karte 12/2 尚未更新（待補）；樂天 RPP/TDA 11/25 後停投；Google 12/2 轉換延遲為 0；Bridge Bot_樂天流量停在 11/25、Claude_Analysis_Data 停在 11/04（週報未使用）。
- 「待改的腳本」（Brief 切換）已完成。
- **Amazon SB 計入週報（W48 起）：** 每週除 SP 外再跑 `python3 scripts/amazon_ads_api.py sb-searchterm <起> <迄> --out <週>/_data/amazon_sb_searchterm_api.json --csv amazon_data/Sponsored_Brands_SearchTerm_<起>_<迄>.csv`。`build_v2_week_data.py` 的 Amazon AD＝SP＋SB；報告 Amazon AD 展開為「SB 活動／AUTO 活動（SP）」→ 再展開品牌／非品牌（`amzTree`）。SB 為 14 天歸因、SP 為 7 天。品牌字規則加入 fuluken。
- **編輯者專用區塊（W48 起）：** `extra_sections.json` 的區塊加 `"editor": true` → 放在報告最後的「編輯者專用」段落，nav 連結同樣隱藏；只有 API 回傳 canEdit 且非檢視者模式才顯示（html.is-editor）。「本週資料完整性」固定用這個方式。注意只是前端隱藏，內容仍在 HTML 原始碼。
- **本週平台資料不完整時的 WoW（W48 起）：** 在 `manual_inputs.json` 的 `amazon_platform`（或其他平台）加 `prevCmp: {sales, orders, sessions, label}`＝上週同樣天數的值，報告 WoW 的上週平台營收／平台 ROAS／平台 CVR 與三通路合計改用它；8 週趨勢圖仍用上週完整值。資料補齊後拿掉 prevCmp。
- 2026-12-07：Caro 回報 UTM 頁「最近建立的短網址」顯示 `server error: D1_ERROR: Network connection lost.`、看起來紀錄不見（重新整理幾次後恢復；之前也發生過一次）。原因是 D1 偶發的暫時性連線錯誤，資料沒有遺失。修正：`_worker.js` 所有 `/api/*` 改走 `withD1Retry()`（GET 遇到暫時性 D1 錯誤自動重試最多 3 次，150ms／450ms；寫入不重試以免重複；最後仍失敗回 503 + `retryable:true`）；`golinks/_worker.js` 查 slug 也重試 3 次（以前一出錯就把點擊的人導回首頁）；`utm/index.html` GET 失敗會在前端再自動重試 2 次，仍失敗則顯示「暫時讀不到（紀錄沒有遺失）」＋「重新載入」按鈕。
- 2026-12-07（同日，使用者要求「D1 完全故障時也要跳到正確頁面」）：新增 KV 備援。KV namespace `hulken-golinks`，兩個 Pages 專案 Production 都綁成 `LINKS_KV`。hulkenjp `/api/links` 建立時寫 KV（key = 小寫 slug，value = 目標網址）、刪除時刪 KV；GET 列表時會把 KV 還沒有的舊連結補寫進去（`__synced_v1` 記錄已同步的 slug，每次最多 200 筆）。hulken-go 先查 D1（重試 3 次），D1 仍失敗才讀 KV 跳轉；KV 也沒有才導回首頁。KV 來的跳轉不計點擊。所有 KV 操作都是 best-effort，沒綁 KV 時行為與原本相同。KV 有最終一致性，新建的短網址約 1 分鐘內各地才讀得到備援。


## W49（2026-12-03～12-09）備註
- **Seller Central 恢復可用（2026-12-10）：** 12/5–12/7 Chrome／內建瀏覽器都被擋，12/10 起 Chrome 分頁可正常讀。平台數字直接在業務報告頁執行 `fetch('/business-reports/api', POST)`，query `{getReportData(input:{legacyReportId:"102:DetailSalesTrafficByTime",startDate,endDate,granularity:"DAY"}){rows}}`；欄位 x[0]=日期 epoch、x[1]=已訂購商品銷售額、x[5]=訂購商品數、x[23]=工作階段合計。週報製作時（週四早上）通常只有到週二，週三要用 prevCmp。讀不到時照舊用手動下載 URL。
- **Shopify 數字：** run-analytics-query 不能用時，用 `mcp__Shopify__graphql_query` 的 `shopifyqlQuery(query:"FROM sales SHOW ...")`，結果與後台一致。
- **二次運用（二次利用）判斷方式（W49 專題，老闆要求）：** 原本品牌合作的 KOC，走期結束後下載素材改用品牌粉專投放。廣告命名仍是 A:KOL，但 creative 的 `instagram_user_id`＝品牌 IG 17841478118159150（page 1201929692997531）且沒有 `instagram_branded_content`；KOC 合作素材用 KOC 本人帳號並掛品牌合作。需求 Brief 的 meta_creatives `is_reuse=1`（Z:二次利用，Row 219–227，origin_tag wakazo-kol）。分析時要排除快取中 goal '-' 的授權金列，否則花費會灌水。W46–W49 結果（使用者要求排除官網黑五 11/24–12/1 再比較）：二次運用 5 支（R119＝hira R114 的二次利用，命名是 A:原廠，使用者 12/10 確認；Brief 標成原廠）不含黑五 ROAS 2.60、KOC 合作 2.89（含授權金 1.42）、同 5 支原本合作時 4.76。報告另列「已做好二次運用素材」清單（已上架／未上架，含合作時 ROAS 與期間），使用者要求不列「還沒做素材」的走期。kol_periods 可二次運用（can_reuse=1）只有 11／135 個走期。
- **build_weekly_report_v2.py 的「更新日期」用 dt.date.today()，device 是 UTC：** 一律用 `TZ=Asia/Tokyo python3 scripts/build_weekly_report_v2.py ...` 執行，否則日期會少一天。
- W49 資料備註：Amazon 平台 12/9 於 12/10 補上（業務報告 ¥351,981／19 件／1,362 工作階段，七天 ¥15,891,136／980 單／28,703；已移除 prevCmp、重跑 v2 並改 extra_sections.json 資料說明；Bridge Bot_每日平台業績 已補 Amazon 11/28–12/9，來源標「Claude 手動補」）；Google 12/9 轉換可能延遲；樂天 SS 12/4–12/11，TDA 12/4 起、RPP 12/5 起（720h 歸因）；Bridge Bot_樂天流量仍停在 11/25（改用 R-Karte）；Brief checks error 0／warn 9。新素材縮圖 256–261（257 輪播用原圖縮寬 228，其餘 64×64）。
- **extra_sections 表格可強調列（W49 起）：** `table.hl` = 要加底色（#fff4d6）的列索引（0 起算），由 `scripts/week_extra.py` 處理。
- **extra_sections 可展開＋排序表格（W49 起）：** 區塊用 `tree` 取代 `table`：`groups[{cells, v, hl, kids[{row, cells, v}]}]`，`v`＝排序用的原始數值（null 不參與排序）、`sort_from`＝從第幾欄開始可排序。點組別列展開各 Row（含縮圖、#Row），點欄名排序組內素材（再點反向），另有「全部展開」按鈕。W49 二次運用比較表即用此格式（資料由 _cache 的 Meta 逐日資料＋brief_kol_daily_cost 依 ref_row 算授權金）。

## W50（2026-12-10～12-16）備註
- 資料：Amazon 平台 12/16 未提供（prevCmp 12/3–12/8＝¥15,459,960／956／27,341，Seller Central 目前數字，與 W49 當時略有差異）；Amazon SB Ads API 0 筆（黑五 SB 已停）；ChatGPT 只有 12/10–12/11 有花費 ¥2,649；樂天 SS 12/11 結束（TDA 只投 12/10、RPP 到 12/11）；W49 的 RPP／TDA 營收之後成長（RPP ¥1,163,937→¥1,710,907、TDA ¥532,971→¥808,956），W49 報告未回改；Bridge Bot_樂天流量仍停在 11/25；Brief checks warn 13。
- Shopify 本週 ¥8,013,255／467 單（12/8 起單日業績明顯放大）。
- 新 Row 226（Rena 二次利用，W49 建議的優先候選，已上架）、262–273；縮圖 267／268 輪播用原圖縮寬 228，其餘 64×64。Brief 的 origin_tag 對新 KOL Row（266、269、270、271、273）空白，依 A:KOL 自動歸 KOL。
- **shopify_first_last_click.json 格式：** `update_assist_coef.py` 要的 rows 是「list of lists」（欄位順序 utm_content, total_sales__first_click, total_sales__last_click, orders__first_click, orders__last_click），utm_content 空值要存成空字串；graphql shopifyqlQuery 回傳的是 dict rows，存檔前要轉換。
- Meta 逐日撈 7 次（每天一次 ad-level）與帳戶層級日花費完全一致；廣告層級營收加總比帳戶層級略少（¥6,461,015 vs ¥6,494,315），報告用廣告層級。
- **W50 專題：Amazon 黑五 SB 成效（Caro 轉顧問報告，12/17）：** 顧問 ROAS 10.9＝API 重抓全期（¥138,461／¥1,508,734，sb-searchterm 11/26–12/16）；品牌字佔銷售 65%（ROAS 50.3），非品牌 ROAS 4.44。週報當時較低是 SB 14 天歸因尚未補齊（W48＋W49 當時合計 ¥1,228,716）。API 只看到 1 個 SB 活動／1 個廣告群組，顧問的 H1／H2 應是同活動內兩組標題。
- **Highlight 支援圖片（W50 起）：** highlights.json 加 `image`（相對週報資料夾的路徑）、`image_alt`、`image_width`（預設 760），`week_highlight.py` 在導言下方顯示、可點擊放大。W50 Highlight＝使用者新上線的 Meta 自動化預算調整排程流程圖（2026W50/auto_budget_flow.png，只在 W50 出現）。push 要加圖片檔與 highlights.json。

## W51（2026-12-17～12-23）備註
- **Meta MCP「Tool definitions have changed」：** 使用者重連連接器後仍出現時，呼叫 ads_get_ad_entities 時**不要帶 `tool_version_hash`** 就能用（2026-12-24 確認）。
- 資料：Amazon 平台 12/23 未提供（prevCmp 12/10–12/15＝¥2,295,875／125／9,097）；W50 Amazon 12/16 已出，manual_inputs 用 `prev_amazon_platform` 補 W50 七天（¥2,697,853／147／10,563），W50 報告本身未回改；SB 0 筆；ChatGPT 本週 0；樂天 RPP 沒投、TDA 12/19 起恢復；Bot_樂天流量仍停在 11/25；Brief checks warn 19。
- 新 Row 274（maki）、275–282；縮圖都是影片 64×64（URL 存 `_data/thumbs.json`，device 端用 urllib 下載，不用把網址貼進指令）。R276 emma 首週花費 ¥142,898。
