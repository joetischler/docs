const { chromium } = require('playwright');
(async () => {
 const browser = await chromium.launch({headless:true});
 const base = process.env.SITE_URL || 'http://localhost:3000';
 const failures = [];
 try {
 for (const width of [390,1440]) {
  const page = await browser.newPage({viewport:{width,height:900}});
  for (const route of ['/','/services','/ventures','/about','/contact']) {
   const response = await page.goto(base+route,{waitUntil:'domcontentloaded'});
   if (!response || !response.ok()) failures.push(width+' '+route+' HTTP failure');
   await page.locator('h1').first().waitFor({state:'visible',timeout:15000});
   await page.screenshot({path:'screenshots/'+width+'-'+(route.slice(1)||'home')+'.png',fullPage:true});
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)) failures.push(width+' '+route+' horizontal overflow');
   if(route==='/contact' && await page.locator('form input[type=checkbox]').count()!==9) failures.push(width+' contact selector count');
  }
  await page.close();
 }
 } finally {await browser.close();}
 if(failures.length) throw new Error(failures.join('\n'));
})().catch(e=>{console.error(e);process.exit(1)});
