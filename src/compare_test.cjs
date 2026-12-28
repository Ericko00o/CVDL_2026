const { chromium } = require('playwright')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chrome' })
  } catch {
    return await chromium.launch()
  }
}

;(async () => {
  const browser = await launchBrowser()
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 860 }, offline: true })
    p.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0, 250)))
    p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text().slice(0, 250)) })

    await p.goto(pathToFileURL(path.resolve(__dirname, '../YOLO-Compare.html')).href)

    async function check() {
      await p.waitForFunction(() => document.querySelector('#status').textContent.includes('完成'), null, { timeout: 45000 })
      const result = await p.evaluate(() =>
        runs.map(r => {
          const a = r[0]
          return [r.length, a.raw.length, a.boxes.length, a.score?.tp, a.score?.fp, a.score?.fn, a.score?.f1, median(r.map(v => v.total))]
        })
      )
      console.log(await p.innerText('#source'), result)
      assert.equal(result.length, 3)
      for (const [n, raw, num, tp, fp, fn, f1, t] of result) {
        assert(n === 3 && t > 0 && raw >= num)
        if (tp != null) {
          assert(num === tp + fp)
          assert(f1 === null || (f1 >= 0 && f1 <= 1))
        }
      }
      return result
    }

    await check()
    assert(await p.evaluate(() => runs.every(r => r[0].score.tp >= 5)))
    assert.equal(await p.locator('#panels article').count(), 3)
    assert(await p.evaluate(() => {
      const a = [0, 0, 20, 20, 1, 1], b = [0, 0, 20, 20, 0, 1], s = score([a, a, b], [a])
      return s.tp === 1 && s.fp === 2 && s.fn === 0 && s.recall === 1 && Math.abs(s.f1 - 0.5) < 1e-9 && score([], [a]).precision === null && iou(a, a) === 1
    }))

    // Toggle GT, before-NMS, and TP/FP/FN error overlay
    await p.click('#gt'); await p.click('#before'); await p.click('#errorMode')
    assert(await p.isChecked('#before'))
    assert(await p.isChecked('#errorMode'))
    assert(await p.locator('#errorLegend.show').count() === 1)
    await p.click('#gt'); await p.click('#before'); await p.click('#errorMode')

    // CSV export check (including nms_iou and f1 columns)
    const dl = p.waitForEvent('download')
    await p.click('#csv')
    const dlPath = await (await dl).path()
    const rows = fs.readFileSync(dlPath, 'utf8').trim().split('\n').slice(1).map(s => s.split(','))
    assert.equal(rows.length, 9)
    assert.equal(rows[0].length, 16)
    for (const model of ['YOLOv8-N', 'YOLOv10-N', 'YOLOv13-N']) {
      assert.deepEqual(rows.filter(r => r[1] === model).map(r => r[5]).sort(), ['1', '2', '3'])
    }

    // Visit remaining built-in samples, including 279887 for NMS IoU invariance check
    for (const id of ['110211', '255749', '219578', '279887']) {
      await p.click('button[id="' + id + '"]')
      await check()
    }

    // NMS IoU Invariance: YOLOv10-N must stay identical while v8/v13 react to 0.15 vs 0.95
    const v10Before = await p.evaluate(() => JSON.stringify(runs[1].at(-1).boxes))
    await p.evaluate(() => {
      const s = document.querySelector('#nmsIou')
      s.value = '0.95'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const statusAfterNms = await p.innerText('#status')
    assert(statusAfterNms.includes('即時重算'))
    const v10At95 = await p.evaluate(() => JSON.stringify(runs[1].at(-1).boxes))
    assert.equal(v10At95, v10Before)
    const v8At95 = await p.evaluate(() => runs[0].at(-1).boxes.length)

    await p.evaluate(() => {
      const s = document.querySelector('#nmsIou')
      s.value = '0.15'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const v10At15 = await p.evaluate(() => JSON.stringify(runs[1].at(-1).boxes))
    assert.equal(v10At15, v10Before)
    const v8At15 = await p.evaluate(() => runs[0].at(-1).boxes.length)
    assert(v8At95 > v8At15, `Expected YOLOv8 box count at NMS 0.95 (${v8At95}) > NMS 0.15 (${v8At15})`)

    // Restore default NMS IoU
    await p.evaluate(() => {
      const s = document.querySelector('#nmsIou')
      s.value = '0.70'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })

    // Instant confidence threshold scrubbing via End key
    await p.focus('#threshold')
    await p.keyboard.press('End')
    await check()

    // Batch All-5 benchmark + Dashboard SVG charts
    await p.evaluate(() => {
      const s = document.querySelector('#threshold')
      s.value = '35'
      s.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await p.click('#batchRun')
    await p.waitForFunction(() => document.querySelector('#status').textContent.includes('全部 5 張評測完成'), null, { timeout: 60000 })
    assert.equal(await p.locator('#dashboard.show').count(), 1)
    assert.equal(await p.locator('#batchBody tr').count(), 3)
    assert.equal(await p.locator('#latencyChart svg').count(), 1)
    assert.equal(await p.locator('#tradeoffChart svg').count(), 1)
    await p.click('#tabPaper')
    assert((await p.innerText('#tradeoffChart')).includes('T4 GPU'))
    await p.click('#tabLocal')

    // Demo hooks sanity check
    const demoPt = await p.evaluate(() => {
      window.__demo.setCaption('測試章節', '測試字幕', 1, 5)
      window.__demo.spotlight('[data-demo="panel-1"]')
      const pt = window.__demo.getBoxScreenCoords(1, 'tp')
      window.__demo.hideHud()
      return pt
    })
    assert(demoPt && typeof demoPt.x === 'number' && typeof demoPt.y === 'number')

    // Custom upload disables GT & errorMode
    await p.setInputFiles('#file', path.resolve(__dirname, '038829.jpg'))
    await check()
    assert(await p.isDisabled('#gt'))
    assert(await p.isDisabled('#errorMode'))
    assert((await p.innerText('#stats0')).includes('無法評分'))

    console.log('PASS')
  } finally {
    await browser.close()
  }
})().catch(e => {
  console.error(e.message ? e.message.slice(0, 500) : e)
  process.exitCode = 1
})
