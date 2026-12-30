import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const html = readFileSync(new URL('../../gh-info/index.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]

function page(choice: string | null, systemDark = true, unreadable = false) {
  let stored = choice
  let dark = false
  let onMediaChange = () => {}
  let onStorage: (event: { key: string | null }) => void = () => {}
  const style = { colorScheme: '' }
  const media = {
    matches: systemDark,
    addEventListener: (_event: string, callback: () => void) => { onMediaChange = callback },
  }
  const setItem = vi.fn()
  if (!script) throw new Error('Theme script not found')
  runInNewContext(script, {
    matchMedia: () => media,
    localStorage: {
      getItem: () => {
        if (unreadable) throw new Error('Storage unavailable')
        return stored
      },
      setItem,
    },
    document: { documentElement: { classList: { toggle: (_name: string, enabled: boolean) => { dark = enabled } }, style } },
    addEventListener: (_event: string, callback: typeof onStorage) => { onStorage = callback },
  })
  return {
    get dark() { return dark },
    style,
    setItem,
    system(value: boolean) { media.matches = value; onMediaChange() },
    storage(value: string | null, key: string | null = 'theme') { stored = value; onStorage({ key }) },
  }
}

describe('static page theme', () => {
  it.each([
    [null, false],
    ['invalid', false],
    ['light', false],
    ['dark', true],
    ['system', true],
  ])('resolves %s with a dark system preference', (choice, expected) => {
    const result = page(choice)
    expect(result.dark).toBe(expected)
    expect(result.style.colorScheme).toBe(expected ? 'dark' : 'light')
    expect(result.setItem).not.toHaveBeenCalled()
  })

  it('defaults to light when storage is unreadable', () => {
    const result = page('dark', true, true)
    expect(result.dark).toBe(false)
    expect(result.style.colorScheme).toBe('light')
    expect(result.setItem).not.toHaveBeenCalled()
  })

  it('follows system changes only for an explicit system choice and reacts to reset', () => {
    const result = page('system', false)
    expect(result.dark).toBe(false)
    result.system(true)
    expect(result.dark).toBe(true)
    result.storage('light')
    expect(result.dark).toBe(false)
    result.system(false)
    result.system(true)
    expect(result.dark).toBe(false)
    result.storage('dark')
    expect(result.dark).toBe(true)
    result.storage(null, null)
    expect(result.dark).toBe(false)
    expect(result.setItem).not.toHaveBeenCalled()
  })
})
