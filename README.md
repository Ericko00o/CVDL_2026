# YOLOv8-N、YOLOv10-N、YOLOv13-N 物件偵測比較

在同一張圖片上並排比較三個模型的偵測框、精確率、召回率、F1 與推論時間。模型使用官方 COCO 預訓練權重，運算在瀏覽器內完成，圖片留在本機。

## 直接執行

1. [下載 YOLO-Compare.html](https://github.com/Ericko00o/CVDL_2026/raw/refs/heads/main/YOLO-Compare.html)（約 60 MB）。若瀏覽器顯示原始碼，請將檔案另存為 HTML。
2. 用 Chrome 或 Edge 開啟下載的檔案，等候模型暖機與第一次測速完成。單一 HTML 已內含模型、推論引擎及五張範例，可離線使用。
3. 切換內建圖片，或按「自選圖片」測試自己的照片。只有內建圖片附有真實標註，可計算精確率、召回率及 F1。

![三模型在街頭車流圖片上的偵測結果](comparison.png)

## 互動比較功能

- **即時滑桿調參（零延遲重算）**：首次推論會快取模型的原始輸出，拖曳 **信心門檻** 或 **NMS IoU** 滑桿時直接重算與重繪，不重複執行 ONNX 推論。
- **NMS IoU 穩定性驗證**：調整 **NMS IoU**（0.10–0.95）觀察 `YOLOv8-N` 與 `YOLOv13-N` 在過度抑制與重複框之間的變化，同時驗證採用一對一分支的 `YOLOv10-N` 完全不受影響；也可勾選「查看 v8、v13 的 NMS 前框」觀察候選框。
- **TP / FP / FN 誤差檢視與單框 IoU 檢查**：勾選「誤差檢視 (TP/FP/FN)」後以綠框（命中 TP）、紅框（誤報 FP）、黃虛線框（漏檢 FN）上色，將滑鼠移至任何框上即可檢視信心分數與最佳 IoU 配對數值。
- **全部 5 張批次評測與圖表總覽**：按「全部 5 張批次評測」統計 5 張 COCO 範例（共 36 個真實標註）的微平均指標、模型與後處理時間拆解圖，並可切換檢視「本機實測」與「YOLOv10 原論文表 1 (T4 GPU)」帕累托權衡曲線。
- **CSV 匯出**：支援單張每輪明細匯出（`匯出 CSV`）及 5 張批次總表匯出（`匯出批次 CSV`）。

| 模型 | 框選取方式 | 官方權重 |
| --- | --- | --- |
| YOLOv8-N | 依類別執行 NMS | [Ultralytics v8.2.0](https://github.com/ultralytics/assets/releases/download/v8.2.0/yolov8n.pt) |
| YOLOv10-N | 一對一分支、模型內 Top-K，免 NMS | [THU-MIG v1.1](https://github.com/THU-MIG/yolov10/releases/download/v1.1/yolov10n.onnx) |
| YOLOv13-N | 依類別執行 NMS | [iMoonLab](https://github.com/iMoonLab/yolov13/releases/download/yolov13/yolov13n.pt) |

### 評分和測速

三個模型共用同一份等比例縮放、補邊及正規化的 640 × 640 RGB 輸入。v8 和 v13 的 NMS 預設門檻為 IoU 0.70（可透過滑桿調整），每個模型最多保留 300 個框。

依信心分數由高到低，為每個預測找出同類別、尚未配對且 IoU 最高的真實框。IoU ≥ 0.50 算一次命中。精確率為命中數除以預測數，召回率為命中數除以標註數，F1 為精確率與召回率的調和平均。五張範例的指標無法代表 COCO 全集的 mAP。

測速使用 ONNX Runtime Web 單執行緒 CPU / WebAssembly。每個模型暖機一次，輪換先後順序。總耗時取各輪模型執行和後處理時間之和的中位數，排除讀圖、共用前處理、評分與繪圖。v10 的 Top-K 計入模型，v8 和 v13 的 NMS 計入後處理。不同模型的架構也會影響速度。畫面數字隨設備而變，不能直接對照論文的 GPU 測速。

## 3 分鐘自動化展示腳本（簡報 Demo 用）

本專案提供可重複執行的 3 分鐘展示劇本與滑鼠操作腳本（[DEMO_SCRIPT.md](DEMO_SCRIPT.md) 與 [src/demo_runner.cjs](src/demo_runner.cjs)），**僅開啟視窗與自動操作滑鼠、不會自行錄影**，方便在錄製簡報影片時同步搭配現場口播：

```bash
cd src
npm install --no-save playwright
node demo_runner.cjs
```

常用參數：`--countdown 5`（開始前倒數秒數）、`--speed 1.0`（調整節奏倍率）、`--start 2`（從指定章節開始）、`--hold-end`（結束後保留視窗）。亦可透過 Antigravity `/browser` 代理依照 `DEMO_SCRIPT.md` 逐步操作。

## 從原始碼重建與測試

下載完整儲存庫後，在 `src` 目錄執行以下指令。建置只需 Python 3 標準函式庫，會重新產生根目錄的 `YOLO-Compare.html`。

```bash
cd src
python3 compare_build.py
```

若要執行離線瀏覽器自動化測試，需先安裝 Node.js 與 Playwright：

```bash
cd src
npm install --no-save playwright
node compare_test.cjs
```

## 來源與授權

- [YOLOv10 論文](https://arxiv.org/abs/2405.14458) 表 1 包含 v8 和 v10（N/S/M/B/L/X）。v13 是本專案額外加入的比較模型。
- v8 使用 [THU-MIG 的 Detect](https://github.com/THU-MIG/yolov10/tree/453c6e38a51e9d1d5a2aa5fb7f1014a711913397) 匯出為 ONNX opset 13，輸出為兩個角點。v13 使用 [iMoonLab 程式](https://github.com/iMoonLab/yolov13/tree/0810acc739d6e38a51e9d1d5a2aa5fb7f1014a711913397) 匯出為 opset 17，輸出為中心點和寬高。兩者的解碼方式不同。模型相關授權見 [Ultralytics](https://github.com/ultralytics/ultralytics/blob/main/LICENSE)、[YOLOv10](LICENSE-yolov10.txt)、[YOLOv13](LICENSE-yolov13.txt)。
- [ONNX Runtime Web 1.20.1](https://www.npmjs.com/package/onnxruntime-web/v/1.20.1) 使用 [MIT 授權](LICENSE-ort.txt)。
- 內建圖片與標註來自 [COCO val2017](https://cocodataset.org/#download)。[val_examples.json](src/val_examples.json) 收錄原圖連結和轉換後的偵測框。圖片權利屬於各原作者。
