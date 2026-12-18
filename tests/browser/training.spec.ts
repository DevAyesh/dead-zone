import { expect, test } from '@playwright/test'
test('loads the training yard and responds to movement and pause', async ({ page }) => {
 const errors: string[] = []
 page.on('console', m=>{if(m.type()==='error')console.error(m.text())})
 page.on('pageerror', e => errors.push(e.message))
 await page.goto('/?legacy=1')
 const view = page.locator('#viewport')
 const start = page.getByRole('button',{name:'Enter training yard'})
 await expect(start).toBeEnabled({timeout:20000})
 await expect(view.locator('canvas')).toBeVisible()
 await start.click()
 await expect(page.locator('#hud')).toBeVisible()
 const initial = Number(await view.getAttribute('data-z'))
 await page.keyboard.down('w')
 try { await expect.poll(async () => Number(await view.getAttribute('data-z')), {timeout:25000}).toBeLessThan(initial-.5) }
 finally { await page.keyboard.up('w') }
 if (process.env.QA_SCREENSHOT) await page.screenshot({ path: process.env.QA_SCREENSHOT })
 await page.keyboard.press('Escape')
 await expect(page.getByRole('button',{name:'Resume training'})).toBeVisible()
 expect(errors).toEqual([])
})
