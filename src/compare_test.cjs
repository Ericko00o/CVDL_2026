const {chromium}=require('playwright'),assert=require('node:assert')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1360,height:860},offline:true})
 p.on('pageerror',e=>console.log(e.message.slice(0,250)))
 p.on('console',m=>console.log(m.text().slice(0,250)))
 await p.goto(require('url').pathToFileURL(require('path').resolve('../YOLO-Compare.html')).href)
 async function check(){
 await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('完成'),null,{timeout:35000})
 const result=await p.evaluate(()=>runs.map(r=>{const a=r[0];return [r.length,a.raw.length,a.boxes.length,a.score?.tp,a.score?.fp,a.score?.fn,median(r.map(v=>v.total))]}))
 console.log(await p.innerText('#source'),result)
 assert.equal(result.length,3)
 for(const [n,raw,num,tp,fp,fn,t] of result){assert(n===3&&t>0&&raw>=num);if(tp!=null)assert(num===tp+fp)}
 }
 await check()
 assert(await p.evaluate(()=>runs.every(r=>r[0].score.tp>=5)))
 assert.equal(await p.locator('#panels article').count(),3)
 assert(await p.evaluate(()=>{
 const a=[0,0,20,20,1,1],b=[0,0,20,20,0,1],s=score([a,a,b],[a])
 return s.tp===1&&s.fp===2&&s.fn===0&&s.recall===1&&score([],[a]).precision===null&&iou(a,a)===1
 }))
 await p.click('#gt');await p.click('#before')
 assert(await p.isChecked('#before'))
 await p.click('#gt');await p.click('#before')
 const dl=p.waitForEvent('download');await p.click('#csv')
 const path=await (await dl).path();const rows=require('fs').readFileSync(path,'utf8').trim().split('\n').slice(1).map(s=>s.split(','))
 assert.equal(rows.length,9)
 for(const model of ['YOLOv8-N','YOLOv10-N','YOLOv13-N'])assert.deepEqual(rows.filter(r=>r[1]===model).map(r=>r[4]).sort(),['1','2','3'])
 for(const id of ['110211','255749','219578','279887']){
 await p.click('button[id="'+id+'"]');await check()
 }
 await p.focus('#threshold');await p.keyboard.press('End');await check()
 await p.setInputFiles('#file','038829.jpg');await check()
 assert(await p.isDisabled('#gt'))
 assert((await p.innerText('#stats0')).includes('無法評分'))
 console.log('PASS')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})

