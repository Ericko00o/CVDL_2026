from pathlib import Path
import json,base64
def data(file):
    return base64.b64encode(Path(file).read_bytes()).decode()
meta=Path('val_examples.json')
cases=json.loads(meta.read_text(encoding='utf8'))
for sample in cases:sample['image']=data(sample['key']+'.jpg')
dist=Path('package/dist')
s=Path('compare.html').read_text(encoding='utf-8-sig').replace('@CASES@',json.dumps(cases,ensure_ascii=False))
for tag,file in [('V8','yolov8n.onnx'),('V13','yolov13n.onnx'),('V10','yolov10n.onnx'),('WASM',dist/'ort-wasm-simd-threaded.wasm'),('MJS',dist/'ort-wasm-simd-threaded.mjs')]:
    s=s.replace('@'+tag+'@',data(file))
Path('../YOLO-Compare.html').write_text(s.replace('@ORT@',(dist/'ort.wasm.min.js').read_text(encoding='utf8')),encoding='utf8')
