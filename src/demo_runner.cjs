const path = require('path')
const { pathToFileURL } = require('url')
const { chromium } = require('playwright')

const args = process.argv.slice(2)
function argVal(flag, fallback) {
  const idx = args.indexOf(flag)
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback
}

const HEADLESS = args.includes('--headless')
const HOLD_END = args.includes('--hold-end')
const SPEED = Math.max(0.1, parseFloat(argVal('--speed', '1.0')) || 1.0)
const COUNTDOWN = Math.max(0, parseInt(argVal('--countdown', '5'), 10) || 0)
const START_CHAP = Math.min(5, Math.max(1, parseInt(argVal('--start', '1'), 10) || 1))
const [vw, vh] = argVal('--viewport', '1440x900').split('x').map(n => parseInt(n, 10) || 900)

const wait = ms => new Promise(r => setTimeout(r, Math.max(20, Math.round(ms * SPEED))))
const smoothSteps = ms => Math.max(8, Math.round((ms * SPEED) / 16))

let curX = vw / 2
let curY = vh / 2

async function moveMouseSmooth(page, tx, ty, durationMs = 550) {
  const steps = smoothSteps(durationMs)
  const sx = curX
  const sy = curY
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const x = sx + (tx - sx) * ease
    const y = sy + (ty - sy) * ease
    await page.mouse.move(x, y)
    await new Promise(r => setTimeout(r, 14))
  }
  curX = tx
  curY = ty
}

async function centerOf(page, selector) {
  const box = await page.locator(selector).first().boundingBox()
  if (!box) throw new Error(`Element not visible: ${selector}`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }
}

async function clickSmooth(page, selector, moveMs = 500) {
  const { x, y } = await centerOf(page, selector)
  await moveMouseSmooth(page, x, y, moveMs)
  await page.mouse.down()
  await wait(80)
  await page.mouse.up()
}

async function scrubSlider(page, selector, targetVal, durationMs = 950) {
  const loc = page.locator(selector)
  const box = await loc.boundingBox()
  if (!box) throw new Error(`Slider not visible: ${selector}`)
  const meta = await loc.evaluate(el => ({
    min: parseFloat(el.min),
    max: parseFloat(el.max),
    step: parseFloat(el.step || '1'),
    val: parseFloat(el.value)
  }))
  const ratioOf = v => (v - meta.min) / (meta.max - meta.min || 1)
  const y = box.y + box.height / 2
  const pad = 7
  const xOf = v => box.x + pad + ratioOf(v) * Math.max(1, box.width - pad * 2)

  await moveMouseSmooth(page, xOf(meta.val), y, 400)
  await page.mouse.down()
  const steps = Math.max(10, Math.round((durationMs * SPEED) / 45))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    const val = meta.min + (meta.val + (targetVal - meta.val) * ease - meta.min)
    const snapped = Math.min(meta.max, Math.max(meta.min, Math.round((val - meta.min) / meta.step) * meta.step + meta.min))
    const tx = xOf(snapped)
    await page.mouse.move(tx, y)
    curX = tx
    curY = y
    await loc.evaluate((el, v) => {
      el.value = String(v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, snapped)
    await new Promise(r => setTimeout(r, Math.max(18, Math.round((durationMs * SPEED) / steps))))
  }
  await loc.evaluate((el, v) => {
    el.value = String(v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, targetVal)
  await page.mouse.up()
}

function logCue(chap, title, cue) {
  console.log(`\n=== ${chap} ｜ ${title} ===`)
  console.log(`口播提示：${cue}`)
}

async function waitIdle(page) {
  await page.evaluate(() => window.__demo.waitForIdle())
}

async function launchBrowser() {
  const launchOpts = {
    headless: HEADLESS,
    args: HEADLESS ? [] : [`--window-size=${vw},${vh + 80}`]
  }
  try {
    return await chromium.launch({ ...launchOpts, channel: 'chrome' })
  } catch {
    return await chromium.launch(launchOpts)
  }
}

;(async () => {
  const targetUrl = pathToFileURL(path.resolve(__dirname, '..', 'YOLO-Compare.html')).href
  console.log(`啟動展示腳本：${targetUrl}`)
  console.log(`模式：${HEADLESS ? 'Headless 預演' : 'Live 視窗（僅操作滑鼠，不自動錄影）'} · Viewport ${vw}x${vh} · Speed ${SPEED}x`)

  const browser = await launchBrowser()
  try {
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, offline: true })
    const page = await context.newPage()
    await page.goto(targetUrl)

    console.log('正在等待三個 ONNX 模型載入並完成初始暖機…')
    await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('完成'), null, { timeout: 60000 })
    await waitIdle(page)

    await page.evaluate(() => window.__demo.enableCursor(true))
    await page.mouse.move(curX, curY)

    if (COUNTDOWN > 0) {
      for (let s = COUNTDOWN; s >= 1; s--) {
        const msg = `準備開始展示：請開啟你的錄影軟體 (${s}s)`
        console.log(msg)
        await page.evaluate(t => window.__demo.setCountdown(t), msg)
        await new Promise(r => setTimeout(r, 1000))
      }
      await page.evaluate(() => window.__demo.setCountdown(''))
    }

    // Chapter 1: 0:00 - 0:25
    if (START_CHAP <= 1) {
      logCue('第 1 章 (0:00–0:25)', '總覽與基準比較', '介紹同圖、同 640×640 輸入與 WASM 離線環境，對比 YOLOv10-N 的 NMS-free 標籤與耗時優勢。')
      await page.evaluate(() => {
        window.__demo.setCaption('第 1 章 · 總覽', '同圖、同 640×640 輸入與離線 WASM 推論，直接比較 v8 / v10 / v13 的框選與耗時', 1, 5)
        window.__demo.spotlight('[data-demo="panel-0"]')
      })
      await clickSmooth(page, '[data-demo="sample-038829"]', 450)
      await waitIdle(page)
      await wait(4500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 1 章 · 架構亮點', 'YOLOv10-N 採用一對一推論（NMS-free），無須傳統 NMS 後處理', 1, 5)
        window.__demo.spotlight('[data-demo="panel-1"]')
      })
      const p1 = await centerOf(page, '[data-demo="panel-1"]')
      await moveMouseSmooth(page, p1.x, p1.y, 700)
      await wait(5500)

      await page.evaluate(() => window.__demo.spotlight('[data-demo="panel-2"]'))
      const p2 = await centerOf(page, '[data-demo="panel-2"]')
      await moveMouseSmooth(page, p2.x, p2.y, 650)
      await wait(4500)
    }

    // Chapter 2: 0:25 - 1:05
    if (START_CHAP <= 2) {
      logCue('第 2 章 (0:25–1:05)', '免 NMS 與 IoU 穩定性', '先在街頭車流開啟 NMS 前候選框觀察重複框；再切到機車展拖動 NMS IoU (0.70→0.25→0.95→0.70)，證明 YOLOv10 完全不受影響。')
      await page.evaluate(() => {
        window.__demo.setCaption('第 2 章 · NMS 前候選框', '勾選查看 v8 與 v13 在 NMS 抑制前的大量重複候選框', 2, 5)
        window.__demo.spotlight('[data-demo="toggle-before"]')
      })
      await clickSmooth(page, '[data-demo="toggle-before"]', 550)
      await wait(4500)
      await clickSmooth(page, '[data-demo="toggle-before"]', 400)
      await wait(1200)

      await page.evaluate(() => {
        window.__demo.setCaption('第 2 章 · 重疊場景切換', '切換至「機車展」，觀察高密度重疊目標下 NMS IoU 超參數的影響', 2, 5)
        window.__demo.spotlight('[data-demo="sample-279887"]')
      })
      await clickSmooth(page, '[data-demo="sample-279887"]', 550)
      await waitIdle(page)
      await wait(2500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 2 章 · IoU = 0.25 過度抑制', 'NMS IoU 降至 0.25：v8 與 v13 誤刪相鄰重疊機車；YOLOv10-N 完全不受影響', 2, 5)
        window.__demo.spotlight('[data-demo="nms-iou"]')
      })
      await scrubSlider(page, '#nmsIou', 0.25, 1100)
      await wait(4500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 2 章 · IoU = 0.95 重複框暴增', 'NMS IoU 拉高至 0.95：v8 與 v13 出現大量重複誤報，YOLOv10-N 依然穩如泰山', 2, 5)
        window.__demo.spotlight('[data-demo="panel-1"]')
      })
      await scrubSlider(page, '#nmsIou', 0.95, 1300)
      await wait(4500)

      await page.evaluate(() => window.__demo.spotlight('[data-demo="nms-iou"]'))
      await scrubSlider(page, '#nmsIou', 0.70, 900)
      await wait(2000)
    }

    // Chapter 3: 1:05 - 1:45
    if (START_CHAP <= 3) {
      logCue('第 3 章 (1:05–1:45)', '誤差分析與即時調參', '切到夜間公車並開啟 TP/FP/FN 誤差檢視，拖動信心門檻展現零延遲重算，並把滑鼠停在框上查看 IoU 檢視卡。')
      await page.evaluate(() => {
        window.__demo.setCaption('第 3 章 · 夜間場景與誤差檢視', '切換至「夜間公車」並開啟 TP (綠) / FP (紅) / FN (黃虛線) 誤差檢視', 3, 5)
        window.__demo.spotlight('[data-demo="sample-255749"]')
      })
      await clickSmooth(page, '[data-demo="sample-255749"]', 550)
      await waitIdle(page)
      await wait(2000)

      await page.evaluate(() => window.__demo.spotlight('[data-demo="toggle-error"]'))
      await clickSmooth(page, '[data-demo="toggle-error"]', 550)
      await wait(3500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 3 章 · 信心門檻 15%（即時重算）', '快取原始輸出達成 60fps 重算：降到 15% 顯示誤報（紅框）如何增加', 3, 5)
        window.__demo.spotlight('[data-demo="threshold"]')
      })
      await scrubSlider(page, '#threshold', 15, 1000)
      await wait(3500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 3 章 · 信心門檻 65%', '拉高至 65%：誤報減少，但遠處行人開始出現漏檢（黃色虛線）', 3, 5)
      })
      await scrubSlider(page, '#threshold', 65, 1100)
      await wait(3500)

      await scrubSlider(page, '#threshold', 35, 850)
      await wait(1500)

      // Hover box inspector on v8 and v10
      const fpPt = await page.evaluate(() => window.__demo.getBoxScreenCoords(0, 'fp'))
      if (fpPt) {
        await page.evaluate(() => {
          window.__demo.setCaption('第 3 章 · 單框 IoU 檢視器', '滑鼠懸停即可檢查各框信心分數與真實標註的 IoU 配對詳情', 3, 5)
          window.__demo.spotlight('[data-demo="panel-0"]')
        })
        await moveMouseSmooth(page, fpPt.x, fpPt.y, 700)
        await wait(3200)
      }
      const tpPt = await page.evaluate(() => window.__demo.getBoxScreenCoords(1, 'tp'))
      if (tpPt) {
        await page.evaluate(() => window.__demo.spotlight('[data-demo="panel-1"]'))
        await moveMouseSmooth(page, tpPt.x, tpPt.y, 700)
        await wait(3200)
      }

      await clickSmooth(page, '[data-demo="toggle-error"]', 450)
      await wait(1000)
    }

    // Chapter 4: 1:45 - 2:30
    if (START_CHAP <= 4) {
      logCue('第 4 章 (1:45–2:30)', '全部 5 張批次評測與圖表', '點選「全部 5 張批次評測」，捲動展示彙總表、延遲拆解圖，並切換本機實測 vs 論文表 1 T4 GPU 帕累托圖表。')
      await page.evaluate(() => {
        window.__demo.setCaption('第 4 章 · 全部 5 張批次評測', '執行全部 5 張 COCO 範例評測，統計共 36 個真實標註的總體準確率與耗時', 4, 5)
        window.__demo.spotlight('[data-demo="batch-run"]')
      })
      await clickSmooth(page, '[data-demo="batch-run"]', 550)
      await waitIdle(page)
      await wait(1800)

      await page.evaluate(() => {
        document.querySelector('#dashboard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      await wait(1200)

      await page.evaluate(() => {
        window.__demo.setCaption('第 4 章 · 批次總表與時間拆解', '總表顯示微平均精確率、召回率與 F1；下圖對比模型前向與 NMS 後處理佔比', 4, 5)
        window.__demo.spotlight('.dash-table-card')
      })
      await wait(6500)

      await page.evaluate(() => window.__demo.spotlight('#latencyChart'))
      const latCenter = await centerOf(page, '#latencyChart')
      await moveMouseSmooth(page, latCenter.x, latCenter.y, 650)
      await wait(5500)

      await page.evaluate(() => {
        window.__demo.setCaption('第 4 章 · 準確度 × 延遲權衡（本機實測）', '本機 WASM 實測：越靠左上角代表速度更快且 F1 越高', 4, 5)
        window.__demo.spotlight('#tradeoffChart')
      })
      const trCenter = await centerOf(page, '#tradeoffChart')
      await moveMouseSmooth(page, trCenter.x, trCenter.y, 650)
      await wait(5000)

      await page.evaluate(() => {
        window.__demo.setCaption('第 4 章 · 論文表 1 帕累托曲線 (T4 GPU)', '對照原論文 COCO val2017 全系列表現：YOLOv10 整體帕累托曲線優於 YOLOv8', 4, 5)
        window.__demo.spotlight('[data-demo="chart-tab-paper"]')
      })
      await clickSmooth(page, '[data-demo="chart-tab-paper"]', 550)
      await page.evaluate(() => window.__demo.spotlight('#tradeoffChart'))
      await wait(6500)
    }

    // Chapter 5: 2:30 - 3:00
    if (START_CHAP <= 5) {
      logCue('第 5 章 (2:30–3:00)', '論文總結與重現性', '回到頂端打開論文表 1 與測試方法視窗收尾，並示意一鍵匯出 CSV。')
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await wait(1100)

      await page.evaluate(() => {
        window.__demo.setCaption('第 5 章 · 論文對照與實驗重現', '點選「論文與測試方法」核對 Table 1 原始數據與公平暖機輪換設計', 5, 5)
        window.__demo.spotlight('[data-demo="paper-modal"]')
      })
      await clickSmooth(page, '[data-demo="paper-modal"]', 550)
      await page.evaluate(() => window.__demo.spotlight(null))
      await wait(6500)

      await clickSmooth(page, '#closePaper', 500)
      await wait(1200)

      await page.evaluate(() => {
        window.__demo.setCaption('第 5 章 · 結語', '可一鍵匯出每輪測速與誤差 CSV 供報告分析 —— 感謝聆聽！', 5, 5)
        window.__demo.spotlight('[data-demo="export-csv"]')
      })
      const csvPos = await centerOf(page, '[data-demo="export-csv"]')
      await moveMouseSmooth(page, csvPos.x, csvPos.y, 500)
      await wait(4500)
      await page.evaluate(() => window.__demo.hideHud())
      await wait(1500)
    }

    console.log('\n✅ 3 分鐘展示腳本執行完成！')
    if (HOLD_END && !HEADLESS) {
      console.log('已啟用 --hold-end，視窗將保持開啟直到你按下 Ctrl+C。')
      await new Promise(() => {})
    }
  } finally {
    await browser.close()
  }
})().catch(err => {
  console.error('❌ 展示腳本執行失敗:', err)
  process.exitCode = 1
})
