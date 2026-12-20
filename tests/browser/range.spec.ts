import { expect,test } from '@playwright/test'
test('training range shoots, reloads, and switches arcade equipment',async ({page})=>{
 await page.goto('/?legacy=1')
 const start=page.getByRole('button',{name:'Enter training yard'})
 await expect(start).toBeEnabled({timeout:20000})
 await start.click()
 const hud=page.locator('#gear-status')
 await expect(hud).toHaveAttribute('data-ammo','12')
 await page.mouse.move(330,200)
 await page.mouse.down()
 try{await expect.poll(async()=>Number(await hud.getAttribute('data-ammo')),{timeout:12000}).toBeLessThan(12)}
 finally{await page.mouse.up()}
 await page.keyboard.down('r')
 try{await expect(hud).toContainText('RELOADING',{timeout:10000})}finally{await page.keyboard.up('r')}
 await expect(hud).toHaveAttribute('data-ammo','12',{timeout:15000})
 await page.keyboard.press('Digit4')
 await expect(hud).toHaveAttribute('data-active','shotgun')
})

test('right click holds an optic independently of firing',async({page},info)=>{
 await page.goto('/?legacy=1')
 await page.getByRole('button',{name:'Enter training yard'}).click()
 await page.mouse.move(320,200)
 await page.mouse.down({button:'right'})
 const hud=page.locator('#hud')
 await expect(hud).toHaveAttribute('data-optic','reflex')
 await page.keyboard.press('Digit5')
 await expect(hud).toHaveAttribute('data-optic','scope')
 await page.mouse.down()
 await expect.poll(async()=>Number(await page.locator('#gear-status').getAttribute('data-ammo'))).toBeLessThan(8)
 await page.mouse.up()
 await expect(page.locator('.optic')).toBeVisible()
 await page.screenshot({path:info.outputPath('scope.png')})
 await page.mouse.up({button:'right'})
 await expect(page.locator('.optic')).toBeHidden()
})

test('wheel cycles equipment in either direction and wraps',async({page})=>{
 await page.goto('/?legacy=1')
 await page.getByRole('button',{name:'Enter training yard'}).click()
 await page.mouse.move(320,200)
 for(const [delta,item] of [[120,'rifle'],[-120,'pistol'],[-120,'healing']] as const){
  await page.mouse.wheel(0,delta)
  await expect(page.locator('#gear-status')).toHaveAttribute('data-active',item)
 }
})
