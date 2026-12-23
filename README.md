# YOLOv8-N、YOLOv10-N、YOLOv13-N 物件偵測比較

在同一張圖片上並排比較三個模型的偵測框、精確率、召回率和推論時間。模型使用官方 COCO 預訓練權重，運算在瀏覽器內完成，圖片留在本機。

## 直接執行

1. [下載 YOLO-Compare.html](https://github.com/Ericko00o/CVDL_2026/raw/refs/heads/main/YOLO-Compare.html)（約 60 MB）。若瀏覽器顯示原始碼，請將檔案另存為 HTML。
2. 用 Chrome 或 Edge 開啟下載的檔案，等候模型暖機與第一次測速完成。單一 HTML 已內含模型、推論引擎及五張範例，可離線使用。
3. 切換內建圖片，或按「自選圖片」測試自己的照片。只有內建圖片附有真實標註，可計算精確率及召回率。

![三模型在街頭車流圖片上的偵測結果](comparison.png)

## 如何比較

- 選擇「街頭車流」，保持 35% 信心門檻。勾選「查看 v8、v13 的 NMS 前框」觀察重複候選框。切換只影響顯示，評分仍以最終偵測結果為準。
- 勾選「標註框」查看白色虛線。切換到「夜間公車」並調整信心門檻，觀察誤報與漏檢的變化。
- 選擇各測 3、9 或 18 次，按「重新測速」。按「匯出 CSV」可下載每輪的執行順序、時間及評分。

| 模型 | 框選取方式 | 官方權重 |
| --- | --- | --- |
| YOLOv8-N | 依類別執行 NMS | [Ultralytics v8.2.0](https://github.com/ultralytics/assets/releases/download/v8.2.0/yolov8n.pt) |
| YOLOv10-N | 一對一分支、模型內 Top-K，免 NMS | [THU-MIG v1.1](https://github.com/THU-MIG/yolov10/releases/download/v1.1/yolov10n.onnx) |
| YOLOv13-N | 依類別執行 NMS | [iMoonLab](https://github.com/iMoonLab/yolov13/releases/download/yolov13/yolov13n.pt) |

### 評分和測速

三個模型共用同一份等比例縮放、補邊及正規化的 640 × 640 RGB 輸入。v8 和 v13 的 NMS 門檻為 IoU 0.7，每個模型最多保留 300 個框。

依信心分數由高到低，為每個預測找出同類別、尚未配對且 IoU 最高的真實框。IoU ≥ 0.50 算一次命中。精確率為命中數除以預測數，召回率為命中數除以標註數。框上的百分比是信心分數。五張範例的單圖指標無法代表 COCO 全集的 mAP。

測速使用 ONNX Runtime Web 單執行緒 CPU / WebAssembly。每個模型暖機一次，輪換先後順序。總耗時取各輪模型執行和後處理時間之和的中位數，排除讀圖、共用前處理、評分與繪圖。v10 的 Top-K 計入模型時間，v8 和 v13 的 NMS 計入後處理。不同模型的架構也會影響速度。畫面數字隨設備而變，不能直接對照論文的 GPU 測速。

## 從原始碼重建

下載完整儲存庫後，在根目錄執行以下指令。建置只需 Python 3 標準函式庫，會重新產生根目錄的 HTML。

    cd src
    python compare_build.py

[compare.html](src/compare.html) 包含介面、圖片處理、推論、NMS、評分及 CSV 匯出。[compare_build.py](src/compare_build.py) 將三個 ONNX 模型、五張圖片、標註與推論引擎嵌入單一網頁。若要執行離線瀏覽器測試，需先安裝 Chrome 與 Node.js，在 src 目錄執行以下指令。

    npm install --no-save playwright
    node compare_test.cjs

## 來源與授權

- [YOLOv10 論文](https://arxiv.org/abs/2405.14458) 表 1 包含 v8 和 v10。v13 是本專案額外加入的比較模型。
- v8 使用 [THU-MIG 的 Detect](https://github.com/THU-MIG/yolov10/tree/453c6e38a51e9d1d5a2aa5fb7f1014a711913397) 匯出為 ONNX opset 13，輸出為兩個角點。v13 使用 [iMoonLab 程式](https://github.com/iMoonLab/yolov13/tree/0810acc739d61993e08fbe19b25e134ecd944395) 匯出為 opset 17，輸出為中心點和寬高。兩者的解碼方式不同。模型相關授權見 [Ultralytics](https://github.com/ultralytics/ultralytics/blob/main/LICENSE)、[YOLOv10](LICENSE-yolov10.txt)、[YOLOv13](LICENSE-yolov13.txt)。
- [ONNX Runtime Web 1.20.1](https://www.npmjs.com/package/onnxruntime-web/v/1.20.1) 使用 [MIT 授權](LICENSE-ort.txt)。
- 內建圖片與標註來自 [COCO val2017](https://cocodataset.org/#download)。[val_examples.json](src/val_examples.json) 收錄原圖連結和轉換後的偵測框。圖片權利屬於各原作者。
