const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const d=__dirname;
let pg=await b.newPage({viewport:{width:596,height:397},deviceScaleFactor:2400/595.28});
await pg.goto('file://'+d+'/bg.html');await pg.waitForTimeout(500);
await pg.screenshot({path:d+'/bake-bg.png',clip:{x:0,y:0,width:595.28,height:396.85}});
await b.close();})();
