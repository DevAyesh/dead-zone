import { expect,test } from '@playwright/test'
test('loads the original Foundry landmarks into the playable scene',async({page})=>{
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/?legacy=1')
 const viewport=page.locator('#viewport')
 await expect(viewport).toHaveAttribute('data-assets','ready',{timeout:20000})
 const start=page.getByRole('button',{name:'Enter training yard'})
 await expect(start).toBeEnabled()
 await start.click()
 await expect(page.locator('#hud')).toBeVisible()
 const commandBox=await page.locator('#controls').boundingBox(),gearBox=await page.locator('#gear-status').boundingBox()
 expect(gearBox!.y+gearBox!.height).toBeLessThan(commandBox!.y)
 const origin=Number(await viewport.getAttribute('data-z'))
 await page.keyboard.down('w')
 try{await expect.poll(async()=>Number(await viewport.getAttribute('data-z')),{timeout:16000}).toBeLessThan(origin-1)}
 finally{await page.keyboard.up('w')}
 if(process.env.QA_FOUNDRY_SCREENSHOT)await page.screenshot({path:process.env.QA_FOUNDRY_SCREENSHOT})
 expect(errors).toEqual([])
})
