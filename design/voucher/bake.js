const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const dsf=2400/595.28;
const pg=await b.newPage({viewport:{width:596,height:397},deviceScaleFactor:dsf});
await pg.goto('file://'+__dirname+'/v.html?bake=bg&d=x');await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(300);
await pg.screenshot({path:''+__dirname+'/bake-bg.png',clip:{x:0,y:0,width:595.28,height:396.85}});
await pg.goto('file://'+__dirname+'/v.html?bake=brush&d=x');await pg.waitForTimeout(300);
await pg.screenshot({path:''+__dirname+'/bake-brush.png',omitBackground:true,clip:{x:245,y:240,width:350,height:80}});
await b.close();})();
