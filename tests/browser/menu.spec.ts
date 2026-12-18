import { expect, test } from '@playwright/test'

test('all launch options fit on a laptop without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?legacy=1')
  await expect(page.getByRole('button', { name: 'Enter training yard' })).toBeEnabled({ timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
  for (const name of ['Solo survival', 'Enter training yard', 'Create room', 'Join room']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1, timeout: 1500 })
  }
})

test('keyboard users can read the controls and return to launch options', async ({ page }) => {
  await page.goto('/?legacy=1')
  const controls = page.locator('summary').filter({ hasText: 'Controls' })
  await controls.press('Enter')
  await expect(page.getByText('Revive teammate')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(controls).toBeFocused()
  await expect(page.getByText('Revive teammate')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Solo survival' })).toBeVisible()
})

test('invalid room entries identify the field before connecting', async ({ page }) => {
  await page.goto('/?legacy=1')
  await page.getByRole('button', { name: 'Create room' }).click()
  await expect(page.getByLabel('Nickname')).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Enter a nickname' })).toBeVisible()
  await page.getByLabel('Nickname').fill('Scout')
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(page.getByLabel('Room code')).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: '10-character room code' })).toBeVisible()
})
