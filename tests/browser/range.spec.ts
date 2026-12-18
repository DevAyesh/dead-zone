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
