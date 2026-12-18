import { expect, test, type Page } from '@playwright/test'

async function moveForward(page: Page) {
 const view=page.locator('#viewport')
 const z=async()=>Number(await view.getAttribute('data-z'))
 const before=await z()
 await page.keyboard.down('w')
 try{await expect.poll(z,{timeout:15000}).toBeLessThan(before-.5)}
 finally{await page.keyboard.up('w')}
}

async function expectFreshTraining(page: Page) {
 await expect(page.locator('#hud')).toBeVisible()
 await expect(page.locator('#gear-status')).toHaveText('PULSE · 12 / 48 · HP 100 · ARMOR 25')
 await expect(page.locator('#wave-status')).toBeEmpty()
 await expect(page.locator('#operation-status')).toBeEmpty()
 await expect(page.locator('#viewport')).toHaveAttribute('data-z','13.000')
 await moveForward(page)
}

test('a real solo defeat returns to a fresh, movable training yard',async({page})=>{
 // Advance the real fixed-step simulation faster; no injected gameplay state.
 await page.addInitScript(()=>{
  const base=performance.now(), raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>raf(time=>cb(base+(time-base)*30))
 })
 await page.goto('/')
 await page.getByLabel('Solo difficulty').selectOption('veteran')
 await page.getByRole('button',{name:'Solo survival'}).click()
 await expect(page.getByRole('heading',{name:'Operation lost'})).toBeVisible({timeout:50000})
 await expect(page.locator('#gear-status')).toContainText('HP 0')
 await page.getByRole('button',{name:'Back to menu',exact:true}).click()
 // Exercise the same primary button that used to revive the stale run.
 await page.locator('#play').click()
 await expectFreshTraining(page)
})

test('pausing retains a healthy session, but going back to menu resets it',async({page})=>{
 await page.goto('/')
 await page.getByRole('button',{name:'Enter training yard'}).click()
 await page.keyboard.press('2')
 const gear=page.locator('#gear-status'), view=page.locator('#viewport')
 await expect(gear).toHaveAttribute('data-active','rifle')
 await moveForward(page)
 await page.keyboard.press('Escape')
 const resumed=page.getByRole('button',{name:'Resume training'})
 const pausedZ=await view.getAttribute('data-z')
 await resumed.click()
 await expect(gear).toHaveAttribute('data-active','rifle')
 await expect(view).toHaveAttribute('data-z',pausedZ!)
 await page.keyboard.press('Escape')
 await page.getByRole('button',{name:'Back to menu',exact:true}).click()
 await page.getByRole('button',{name:'Enter training yard'}).click()
 await expectFreshTraining(page)
})

test('a real room defeat can return to the lobby, restart and leave for solo training',async({page})=>{
 test.setTimeout(100000)
 await page.goto('/')
 await page.getByLabel('Nickname').fill('Host')
 await page.getByRole('button',{name:'Create room'}).click()
 await expect(page.locator('#room-title')).toHaveText(/Room [A-F0-9]{10}/)
 await page.getByLabel('Mode',{exact:true}).selectOption('survival')
 const difficulty=page.locator('#difficulty')
 await difficulty.selectOption('veteran')
 await page.getByRole('button',{name:'Ready',exact:true}).click()
 await page.getByRole('button',{name:'Start match'}).click()
 await page.getByRole('button',{name:'Enter match'}).click()
 await expect(page.getByRole('heading',{name:'Operation lost'})).toBeVisible({timeout:50000})
 await page.getByRole('button',{name:'Back to menu',exact:true}).click()
 await expect(page.locator('#play')).toBeDisabled()
 await page.getByRole('button',{name:'Return to lobby'}).click()
 await expect(page.getByRole('button',{name:'Waiting for host'})).toBeDisabled()
 await expect(page.locator('#results')).toBeHidden()
 await expect(page.locator('#wave-status')).toBeEmpty()
 await expect(page.locator('#operation-status')).toBeEmpty()
 await page.getByLabel('Mode',{exact:true}).selectOption('training')
 await page.getByRole('button',{name:'Ready',exact:true}).click()
 await page.getByRole('button',{name:'Start match'}).click()
 await page.getByRole('button',{name:'Enter match'}).click()
 await expect(page.locator('#gear-status')).toContainText('HP 100 · ARMOR 25')
 await expect(page.locator('#wave-status')).toBeEmpty()
 await moveForward(page)
 await page.keyboard.press('Escape')
 await page.getByRole('button',{name:'Leave room'}).click()
 await expect(page.locator('#room-view')).toBeHidden()
 await expect(page).not.toHaveURL(/\?room=/)
 expect(await page.evaluate(()=>sessionStorage.getItem('deadzone-room-v1'))).toBeNull()
 await expect(page.getByRole('button',{name:'Create room'})).toBeEnabled()
 await page.getByRole('button',{name:'Enter training yard'}).click()
 await expectFreshTraining(page)
})
