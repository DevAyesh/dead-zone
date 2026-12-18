import { expect, test, type Locator } from '@playwright/test'

async function bounds(locator: Locator) {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  if (!box) throw new Error('No bounds for ' + locator)
  return box
}

for (const [width, height] of [[1366, 768], [1920, 1080], [1280, 720], [1024, 768]]) {
  test(`training menu and HUD fit at ${width}×${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.goto('/?legacy=1')
    const play = page.getByRole('button', { name: 'Enter training yard' })
    await expect(play).toBeEnabled({ timeout: 20000 })
    await expect(play).toBeInViewport()
    const overflow = await page.locator('#overlay').evaluate(menu => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      menu: menu.scrollWidth - menu.clientWidth
    }))
    expect(overflow.document).toBeLessThanOrEqual(0)
    expect(overflow.menu).toBeLessThanOrEqual(0)
    await testInfo.attach('horizontal-overflow-css-px', {
      body: JSON.stringify(overflow),
      contentType: 'application/json'
    })
    if (width === 1366) {
      const path = testInfo.outputPath('training-menu-1366x768.png')
      await page.screenshot({ path })
      await testInfo.attach('training-menu-1366x768', { path, contentType: 'image/png' })
    }

    await play.click()
    const controls = await bounds(page.locator('#controls'))
    const gear = await bounds(page.locator('#gear-status'))
    for (const [name, box] of Object.entries({ controls, gear })) {
      expect(box.x, `${name} left edge`).toBeGreaterThanOrEqual(0)
      expect(box.y, `${name} top edge`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${name} right edge`).toBeLessThanOrEqual(width)
      expect(box.y + box.height, `${name} bottom edge`).toBeLessThanOrEqual(height)
    }
    expect(controls.x + controls.width <= gear.x || gear.y + gear.height <= controls.y).toBe(true)
    const name = `training-hud-${width}x${height}`
    const path = testInfo.outputPath(name + '.png')
    await page.screenshot({ path })
    await testInfo.attach(name, { path, contentType: 'image/png' })
  })
}
