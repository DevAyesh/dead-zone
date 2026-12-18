import { expect, test } from '@playwright/test'

test('the in-game loadout follows the actual equipment slot', async ({ page }) => {
  await page.goto('/?legacy=1')
  await page.getByRole('button', { name: 'Enter training yard' }).click()
  const slots = page.getByRole('list', { name: 'Equipment' })
  await expect(slots.getByRole('listitem')).toHaveCount(7)
  const active = slots.locator('[aria-current="true"]')
  await expect(active).toHaveAccessibleName(/Pulse/i)
  await page.keyboard.press('4')
  await expect(active).toHaveAccessibleName(/Breach/i)
  await expect(page.locator('#gear-status')).toContainText('5 / 20')
})
