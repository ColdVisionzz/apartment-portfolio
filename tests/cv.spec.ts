import { expect, test } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { projects, TOYS } from '../src/content/content'

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b|mailto:[^\s"']|\btel:[+\d]/i
// Swedish or international shapes only, so years, coordinates, hashes and minified numbers don't match.
const PHONE = /(?<![\w.+#/-])(?:(?:\+|00)[1-9]\d{0,2}[ -]?(?:\(0\)[ -]?)?\d{1,3}(?:[ -]?\d{2,4}){2,4}|0[1-9]\d{0,2}(?:[ -]\d{2,4}){2,4}|07\d{8}|0[1-9]\d{0,2}-\d{5,8})(?![\w.-])/
const findContact = (s: string) => s.match(EMAIL)?.[0] ?? s.match(PHONE)?.[0] ?? null

test('projects go from newest to oldest everywhere: the lists follow the shelf, and only the printed page leaves one out', () => {
  expect(projects.map(p => p.toy)).toEqual(['door', 'player', 'suitcase', 'bouncer', 'padlock', 'light']); expect([...TOYS]).toEqual(projects.map(p => p.toy))
  expect(projects.filter(p => p.notOnPaper).map(p => p.name)).toEqual(["Rustam's Apartment"])
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('everything on /cv is there', async ({ page }) => {
    const response = await page.goto('/cv')
    expect(response!.status()).toBe(200)
    expect(await response!.text()).not.toMatch(/<script(?! type="application\/ld\+json">)|\son\w+=|javascript:/i)

    await expect(page.getByRole('heading', { level: 1, name: 'Rustam Charles Nurgushev' })).toBeVisible()
    for (const name of ['Summary', 'Experience', 'Projects', 'Skills', 'Education and certifications'])
      await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
    for (const name of ['Proposales', 'GlorifyTC', 'Georgisk Vinkällare', 'Ran Trans AB'])
      await expect(page.getByRole('region', { name: 'Experience' }).getByRole('heading', { name })).toBeVisible()
    // Newest first, whatever the order on the shelf.
    expect((await page.getByRole('region', { name: 'Experience' }).getByRole('heading', { level: 3 }).allTextContents()).map(t => t.split(', ').at(-1))).toEqual(['Proposales', 'GlorifyTC', 'Georgisk Vinkällare', 'Ran Trans AB'])
    await expect(page.getByText('Pre Security (June 2025) and Cyber Security 101 (August 2025)')).toBeVisible()
    expect((await page.getByRole('region', { name: 'Projects' }).getByRole('heading', { level: 3 }).allTextContents())).toEqual(["Rustam's Apartment", 'Niche Music Streamer', 'Inbox to Draft', 'Gatekeep', 'Educational Password Tester', 'Greenlight Markdown'])
    for (const name of ["Rustam's Apartment", 'Niche Music Streamer', 'Inbox to Draft', 'Gatekeep', 'Educational Password Tester', 'Greenlight Markdown'])
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/rustam-nurgushev/')
    await expect(page.getByRole('link', { name: 'LinkedIn' })).toBeVisible()
    await expect(page.locator('a[href^="https://github.com/ColdVisionzz/"]')).toHaveCount(6)
    await expect(page.getByRole('link', { name: 'Demo' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to the apartment' })).toHaveAttribute('href', '/')
  })
})

test('no sideways scroll at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/cv')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('the contact search catches planted samples and nothing innocent', () => {
  // Put together here, so that no address or number stands in the code: (at) becomes @ and every O a zero.
  for (const s of ['write to someone(at)example.com today', 'a.b+c(at)mail.example.co.uk', 'href="tel:+467O"', 'href="mailto:x"',
    '+46 7O OOO OO OO', '+467OOOOOOOO', '+46 (O)7O-OOO OO OO', 'OO46 7O OOO OO OO', 'O7O-OOO OO OO', 'O7OOOOOOOO', 'O7O-OOOOOOO', 'O8-OOO OO OO', '"O7O OOO OO OO"'].map(s => s.replace('(at)', '@').replaceAll('O', '0')))
    expect(findContact(s), s).not.toBeNull()
  for (const s of ['2023 to 2026', '2023-2026', 'latitude=59.33&longitude=18.07', 'index-0701234567ab.js', '0.0700000000123', '#070000', '3.14159265358979',
    '1e-07', 'three@0.188.0', '@media print', '4294967296', '[0,1,2,3]', '2026-12-22'])
    expect(findContact(s), s).toBeNull()
})

test('no email address or phone number in the build', () => {
  const files = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && /\.(html|js|css|json|svg|txt|xml|map|webmanifest)$/.test(f.name))
  expect(files.length).toBeGreaterThan(1)
  for (const f of files) {
    const path = join(f.parentPath, f.name)
    expect(findContact(readFileSync(path, 'utf8')), path).toBeNull()
  }
})
