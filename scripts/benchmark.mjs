#!/usr/bin/env node
/**
 * Performance benchmark for markedit.
 *
 * Drives the playground in Microsoft Edge via `playwright-core` and measures,
 * for 1K / 5K / 10K line documents:
 *   - first render: time from page start until the first preview blocks are in
 *     the DOM (`window.__markeditBench.firstRenderAt`);
 *   - input latency: keydown to the preview DOM reflecting the edit.
 *
 * Usage:
 *   npm run dev          # in another terminal (playground on 127.0.0.1:5173)
 *   npm run benchmark
 *
 * Env overrides:
 *   BENCH_SIZES=1000,5000,10000  document sizes in lines
 *   BENCH_KEYS=25                measured keystrokes per size (plus 3 warm-up)
 *   BENCH_URL=http://127.0.0.1:5173
 *   BENCH_WORKER=0               force the local (main-thread) engine
 *   EDGE_PATH=/path/to/msedge    explicit browser executable
 */
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean)

const baseUrl = process.env.BENCH_URL ?? 'http://127.0.0.1:5173'
const sizes = (process.env.BENCH_SIZES ?? '1000,5000,10000')
  .split(',')
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isFinite(value) && value > 0)
const keystrokes = Number(process.env.BENCH_KEYS ?? '25')
const warmup = 3
const workerDisabled = process.env.BENCH_WORKER === '0'

function findExecutable() {
  const found = EDGE_CANDIDATES.find((candidate) => existsSync(candidate))
  if (!found) {
    throw new Error(
      'No Chromium-based browser found. Set EDGE_PATH to an Edge/Chrome executable.',
    )
  }
  return found
}

async function ensureServer() {
  try {
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
  } catch {
    throw new Error(
      `Cannot reach ${baseUrl}. Start the playground first with "npm run dev" (or set BENCH_URL).`,
    )
  }
}

function formatMs(value) {
  return `${value.toFixed(1)} ms`
}

async function measureSize(browser, lines) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  const query = new URLSearchParams({ lines: String(lines) })
  if (workerDisabled) query.set('worker', '0')
  await page.goto(`${baseUrl}/?${query.toString()}`, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__markeditBench?.firstRenderAt != null, null, {
    timeout: 120_000,
  })

  const initial = await page.evaluate(() => {
    const probe = window.__markeditBench
    const preview = document.querySelector('.markedit-preview')
    return {
      firstRenderAt: probe.firstRenderAt,
      editorReadyAt: probe.editorReadyAt,
      mode: preview?.getAttribute('data-preview-mode') ?? 'unknown',
      totalBlocks: Number(preview?.getAttribute('data-total-blocks') ?? '0'),
      renderedBlocks: Number(preview?.getAttribute('data-rendered-blocks') ?? '0'),
    }
  })

  // Latency probe: keydown timestamp in capture phase, resolved when the
  // preview DOM mutates for that edit.
  await page.evaluate(() => {
    const preview = document.querySelector('.markedit-preview')
    const state = { keyAt: 0, pending: false, latencies: [] }
    window.__benchLatency = state
    document.addEventListener(
      'keydown',
      () => {
        state.keyAt = performance.now()
        state.pending = true
      },
      true,
    )
    const observer = new MutationObserver(() => {
      if (!state.pending) return
      state.pending = false
      state.latencies.push(performance.now() - state.keyAt)
    })
    observer.observe(preview, { subtree: true, childList: true, characterData: true })
  })

  await page.click('.markedit .cm-content')
  await page.keyboard.press('Control+Home')

  const totalKeys = warmup + keystrokes
  for (let i = 0; i < totalKeys; i += 1) {
    await page.keyboard.press('KeyX')
    await page.waitForFunction(
      (expected) => (window.__benchLatency?.latencies.length ?? 0) > expected,
      i,
      { timeout: 10_000 },
    )
  }

  const raw = await page.evaluate(() => window.__benchLatency.latencies.slice())
  const measured = raw.slice(warmup).sort((a, b) => a - b)
  const pick = (fraction) =>
    measured[Math.min(measured.length - 1, Math.floor((measured.length - 1) * fraction))]
  const latency = {
    median: pick(0.5),
    p95: pick(0.95),
    max: measured[measured.length - 1],
  }

  await context.close()
  return {
    lines,
    mode: initial.mode,
    totalBlocks: initial.totalBlocks,
    renderedBlocks: initial.renderedBlocks,
    firstRender: initial.firstRenderAt,
    editorReady: initial.editorReadyAt,
    latency,
    errors,
  }
}

async function main() {
  await ensureServer()
  const executablePath = findExecutable()
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--disable-gpu', '--no-first-run'],
  })

  const results = []
  try {
    for (const lines of sizes) {
      process.stdout.write(`Measuring ${lines.toLocaleString('en-US')} lines... `)
      const result = await measureSize(browser, lines)
      results.push(result)
      console.log(
        `first render ${formatMs(result.firstRender)} · input median ${formatMs(result.latency.median)}`,
      )
      if (result.errors.length > 0) {
        console.error(`  page errors: ${result.errors.join(' | ')}`)
      }
    }
  } finally {
    await browser.close()
  }

  console.log('')
  console.log('| Lines | First render | Input latency (median) | Input latency (p95) | Preview blocks |')
  console.log('| ---: | ---: | ---: | ---: | ---: |')
  for (const result of results) {
    console.log(
      `| ${result.lines.toLocaleString('en-US')} | ${formatMs(result.firstRender)} | ${formatMs(result.latency.median)} | ${formatMs(result.latency.p95)} | ${result.renderedBlocks}/${result.totalBlocks} |`,
    )
  }
  console.log('')
  console.log(`Engine: ${results[0]?.mode ?? 'unknown'} · keys per size: ${keystrokes} (+${warmup} warm-up)`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
