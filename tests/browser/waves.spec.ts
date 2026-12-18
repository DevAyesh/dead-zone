import { expect,test } from '@playwright/test'
test('solo survival starts a real first wave',async({page})=>{
 await page.goto('/?legacy=1')
 const button=page.getByRole('button',{name:'Solo survival'})
 await expect(button).toBeEnabled({timeout:20000})
 await button.click()
 const wave=page.locator('#wave-status')
 await expect(wave).toContainText('NEXT WAVE')
 await expect(wave).toContainText('WAVE 1',{timeout:40000})
})
