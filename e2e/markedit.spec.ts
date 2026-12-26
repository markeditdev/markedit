import { expect, test, type Page } from '@playwright/test'

const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

async function typeLines(page: Page, lines: string[]): Promise<void> {
  for (let index = 0; index < lines.length; index += 1) {
    if (index > 0) await page.keyboard.press('Enter')
    if (lines[index]) await page.keyboard.type(lines[index]!)
  }
}

async function openPluginsDialog(page: Page) {
  await page.locator('.plugin-menu > button.topbar-button').click()
  const dialog = page.locator('.popover[role="dialog"]')
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe('markedit playground', () => {
  test('typing in the editor updates preview blocks and stats', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })

    await page.goto('/')
    const preview = page.locator('.markedit-preview')
    await expect(preview).toHaveAttribute('data-preview-mode', 'worker', { timeout: 20_000 })
    await expect(page.locator('.markedit-preview h1').first()).toHaveText('markedit')

    await page.locator('.markedit .cm-content').click()
    await page.keyboard.press(`${mod}+A`)
    await typeLines(page, [
      '# E2E Heading',
      '',
      'Hello **e2e** world',
      '',
      '- [x] task done',
    ])

    await expect(page.locator('.markedit-preview h1')).toHaveText('E2E Heading')
    await expect(page.locator('.markedit-preview strong')).toHaveText('e2e')
    await expect(page.locator('.markedit-preview input[type="checkbox"]')).toHaveCount(1)
    await expect(page.locator('.markedit-preview input[type="checkbox"]')).toBeChecked()
    await expect(preview).toHaveAttribute('data-total-blocks', '3')
    await expect(preview).toHaveAttribute('data-rendered-blocks', '3')
    await expect(page.locator('.statusbar .stats')).toContainText('5 lines')
    await expect(page.locator('.engine-pill')).toContainText('3/3 blocks')

    expect(errors).toEqual([])
  })

  test('switches themes at runtime and persists the choice', async ({ page }) => {
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-markedit-theme', 'light')

    const lightBg = await page.locator('.shell').evaluate((el) => getComputedStyle(el).backgroundColor)

    await page.locator('[aria-label="Dark"]').click()
    await expect(html).toHaveAttribute('data-markedit-theme', 'dark')
    await expect(page.locator('[aria-label="Dark"]')).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => localStorage.getItem('markedit-theme'))).toBe('dark')
    const darkBg = await page.locator('.shell').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(darkBg).not.toBe(lightBg)

    await page.reload()
    await expect(html).toHaveAttribute('data-markedit-theme', 'dark')
    await expect(page.locator('[aria-label="Dark"]')).toHaveAttribute('aria-pressed', 'true')

    await page.locator('[aria-label="Light"]').click()
    await expect(html).toHaveAttribute('data-markedit-theme', 'light')
    expect(await page.evaluate(() => localStorage.getItem('markedit-theme'))).toBe('light')
  })

  test('loads plugins lazily through the table of contents and toggles them off and on', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/')
    const preview = page.locator('.markedit-preview')
    await expect(preview).toHaveAttribute('data-preview-mode', 'worker', { timeout: 20_000 })
    await expect(page.locator('.engine-pill')).toContainText('Worker')

    const tocItems = page.locator('.toc-panel .toc-item')
    await expect(tocItems.first()).toBeVisible()
    expect(await tocItems.count()).toBeGreaterThanOrEqual(7)

    // GFM task lists
    await page.locator('.toc-panel .toc-item', { hasText: '快速体验' }).getByText('快速体验', { exact: true }).click()
    await expect(page.locator('.markedit-preview input[type="checkbox"]').first()).toBeVisible()
    expect(await page.locator('.markedit-preview input[type="checkbox"]').count()).toBeGreaterThanOrEqual(1)

    // Shiki syntax highlighting
    await page.locator('.toc-panel .toc-item', { hasText: '代码高亮' }).getByText('代码高亮', { exact: true }).click()
    await expect(page.locator('.markedit-preview .shiki').first()).toBeVisible({ timeout: 30_000 })

    // KaTeX math
    await page.locator('.toc-panel .toc-item', { hasText: '数学公式' }).getByText('数学公式', { exact: true }).click()
    await expect(page.locator('.markedit-preview .katex').first()).toBeVisible({ timeout: 20_000 })
    const mathCount = await page.locator('.markedit-preview .katex').count()
    expect(mathCount).toBeGreaterThanOrEqual(1)

    // Mermaid diagrams
    await page.locator('.toc-panel .toc-item', { hasText: '流程图' }).getByText('流程图', { exact: true }).click()
    await expect(page.locator('.markedit-preview .markedit-mermaid svg').first()).toBeVisible({ timeout: 30_000 })

    // Scrolling the preview updates the active outline entry.
    await preview.evaluate((el) => {
      el.scrollTop = 0
    })
    await expect(page.locator('.toc-panel .toc-item.active')).toContainText('markedit', { timeout: 10_000 })
    await page.locator('.toc-panel .toc-item', { hasText: '数学公式' }).getByText('数学公式', { exact: true }).click()
    await expect(page.locator('.markedit-preview .katex').first()).toBeVisible({ timeout: 20_000 })

    // Disable the math plugin from the Plugins dialog.
    const dialog = await openPluginsDialog(page)
    await expect(dialog.locator('.popover-count')).toHaveText('7/7 active')
    const mathRow = dialog.locator('.feature-row', { hasText: 'KaTeX' })
    await mathRow.click()
    await expect(dialog.locator('.popover-count')).toHaveText('6/7 active')
    await expect(page.locator('.markedit-preview .katex')).toHaveCount(0)

    // Re-enable it and confirm math renders again.
    await mathRow.click()
    await expect(dialog.locator('.popover-count')).toHaveText('7/7 active')
    await expect(page.locator('.markedit-preview .katex').first()).toBeVisible({ timeout: 20_000 })

    // Escape closes the dialog.
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    // Switching to the main-thread engine and back.
    await page.locator('.worker-control').click()
    await expect(preview).toHaveAttribute('data-preview-mode', 'local')
    await expect(page.locator('.engine-pill')).toContainText('Main thread')
    await page.locator('.worker-control').click()
    await expect(preview).toHaveAttribute('data-preview-mode', 'worker')
    await expect(page.locator('.engine-pill')).toContainText('Worker')

    expect(errors).toEqual([])
  })
})
