// Drives the built app with a real local model: npm run build && node test/e2e.mjs <screenshot-dir>
import { _electron } from 'playwright-core'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const shots = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'forge-shots-'))
const app = await _electron.launch({ ...(process.env.APP_BINARY ? { executablePath: process.env.APP_BINARY } : { args: ['.'] }), env: { ...process.env, CAMPAIGN_FORGE_DATA: mkdtempSync(join(tmpdir(), 'forge-data-')) } })
const page = await app.firstWindow()
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
// The first capture wakes the renderer so animations can finish when the window is in the background.
const shot = async name => {
  await page.screenshot()
  await page.waitForTimeout(1000)
  await page.screenshot({ path: join(shots, `${name}.png`) })
}
const answered = async () => {
  const t = Date.now()
  await page.waitForTimeout(1000)
  await page.locator('.composer button', { hasText: 'Send' }).waitFor({ timeout: 180000 }).catch(async e => { await shot('failure'); console.log('page errors:', errors); await app.close(); throw e })
  await page.waitForTimeout(1500)
  console.log('answer took', Math.round((Date.now() - t) / 1000), 's')
  console.log('reply:', await page.locator('.msg.assistant').last().innerText().catch(() => '(none)'))
  for (const e of await page.locator('.error').allInnerTexts()) console.log('shown error:', e)
}
const offscreen = () => page.evaluate(() => {
  const box = document.querySelector('.react-flow').getBoundingClientRect()
  return [...document.querySelectorAll('.react-flow__node')].filter(n => { const r = n.getBoundingClientRect(); return r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1 }).length
})
const accept = async () => {
  console.log('cards outside the view while suggested:', await offscreen())
  const button = page.getByRole('button', { name: 'Add to campaign' })
  if (await button.count()) { await button.click(); await page.waitForTimeout(1500) } else console.log('NO SUGGESTIONS')
  console.log('cards:', await page.locator('.react-flow__node').count(), 'paths:', await page.locator('.react-flow__edge').count())
}

await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }) }, resolve('samples/drowned-crown.md'))
await page.getByLabel('Name').fill('The Drowned Crown')
await page.getByLabel('Your idea').fill('A sinking port city, a waking drowned king, and a crown that everyone wants. Party of four at level 3.')
await page.locator('.drop').click()
await page.locator('.chip').waitFor()
await shot('1-new')
await page.getByRole('button', { name: 'Begin' }).click()
await answered()
await shot('2-suggested')
await accept()
await shot('3-map')
if (await page.locator('.react-flow__node').count()) {
  await page.locator('.react-flow__node').last().click()
  await shot('4-card')
  await page.getByRole('button', { name: /Branch from here/ }).click()
  await answered()
  await shot('5-branch')
  await accept()
  await shot('6-branched')
  await page.getByRole('button', { name: 'Lore', exact: true }).click()
  await shot('7-lore')
  await page.getByRole('button', { name: 'Guide', exact: true }).click()
  await page.getByRole('button', { name: /(Next step:|Skip to) / }).click()
  await answered()
  await shot('8-next-step')
  console.log('cards outside the view after next step:', await offscreen())
}
console.log('page errors:', errors)
console.log('screenshots:', shots)
await app.close()
