const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const d=__dirname;
let pg=await b.newPage({viewport:{width:596,height:397},deviceScaleFactor:2400/595.28});
await pg.goto('file://'+d+'/bg.html');await pg.waitForTimeout(500);
await pg.screenshot({path:d+'/bake-bg.png',clip:{x:0,y:0,width:595.28,height:396.85}});
pg=await b.newPage({viewport:{width:320,height:66},deviceScaleFactor:4});
await pg.goto('file://'+d+'/brush.html');await pg.waitForTimeout(300);
await pg.screenshot({path:d+'/bake-brush.png',omitBackground:true});
await b.close();})();
