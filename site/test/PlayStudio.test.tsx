import React, { act, createContext, useContext, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlayStudio from '../src/components/PlayStudio'
import { encodeRoll } from '../src/lib/roll'

// Isolate the studio state machine from the separately owned shell package.
vi.mock('@chirag127/oriz-shell/ui/alert', () => ({ Alert: Box, AlertDescription: Box }))
vi.mock('@chirag127/oriz-shell/ui/badge', () => ({ Badge: Box }))
vi.mock('@chirag127/oriz-shell/ui/button', () => ({ Button: ({ variant, size, ...props }: ComponentProps<'button'> & { variant?: string; size?: string }) => <button {...props} /> }))
vi.mock('@chirag127/oriz-shell/ui/card', () => ({ Card: Box, CardContent: Box, CardDescription: Box, CardHeader: Box, CardTitle: Box }))
vi.mock('@chirag127/oriz-shell/ui/input', () => ({ Input: (props: ComponentProps<'input'>) => <input {...props} /> }))
vi.mock('@chirag127/oriz-shell/ui/label', () => ({ Label: (props: ComponentProps<'label'>) => <label {...props} /> }))
vi.mock('@chirag127/oriz-shell/ui/tabs', () => ({
  Tabs: ({ value, onValueChange, children }: { value: string; onValueChange: (value: string) => void; children: ReactNode }) => <TabContext.Provider value={{ value, onValueChange }}>{children}</TabContext.Provider>,
  TabsList: Box,
  TabsContent: Box,
  TabsTrigger: ({ value, children }: { value: string; children: ReactNode }) => {
    const tabs = useContext(TabContext)
    return <button role="tab" aria-selected={value === tabs.value} onClick={() => tabs.onValueChange(value)}>{children}</button>
  },
}))
vi.mock('../src/lib/ai', () => ({ expandRoll: vi.fn(), generatePack: vi.fn() }))
import { expandRoll, generatePack } from '../src/lib/ai'

function Box({ children }: { children?: ReactNode }) { return <div>{children}</div> }
const TabContext = createContext({ value: '', onValueChange: (_: string) => {} })
function deferred<T>() {
  return Promise.withResolvers<T>()
}
let root: Root
let host: HTMLDivElement
async function click(label: string) {
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.replace(/^✦\s*/, '') === label)
  expect(button, `button ${label}`).toBeTruthy()
  await act(async () => { button!.click() })
}
async function settleRoll() {
  await click(host.textContent?.includes('Roll again') ? 'Roll again' : 'Roll')
  await act(async () => { vi.advanceTimersByTime(620) })
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('React', React)
  vi.mocked(expandRoll).mockReset()
  vi.mocked(generatePack).mockReset()
  window.history.replaceState(null, '', '/')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => { root.render(<PlayStudio />) })
})
afterEach(async () => {
  await act(async () => { root.unmount() })
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('independent AI requests', () => {
  it.each(['expand-first', 'pack-first'])('both panels finish when %s', async (order) => {
    await settleRoll()
    const expansion = deferred<string>()
    const prompts = deferred<string[]>()
    vi.mocked(expandRoll).mockReturnValue(expansion.promise)
    vi.mocked(generatePack).mockReturnValue(prompts.promise)
    const actions = order === 'expand-first' ? ['Expand with AI', 'Generate 5'] : ['Generate 5', 'Expand with AI']
    for (const label of actions) await click(label)
    await act(async () => {
      expansion.resolve('Synthetic story seed')
      prompts.resolve(['Synthetic prompt'])
    })
    expect(host.textContent).toContain('Synthetic story seed')
    expect(host.textContent).toContain('Synthetic prompt')
    expect(host.querySelector('button:disabled')).toBeNull()
  })

  it.each(['roll', 'mode'])('discards expansion after changing %s', async (change) => {
    await settleRoll()
    const expansion = deferred<string>()
    vi.mocked(expandRoll).mockReturnValue(expansion.promise)
    await click('Expand with AI')
    if (change === 'roll') await settleRoll()
    else await click('Prompt RollerOne-line writing prompt')
    await act(async () => { expansion.resolve('Stale story seed') })
    expect(host.textContent).not.toContain('Stale story seed')
    expect(host.textContent).not.toContain('Weaving a story seed')
  })

  it('aborts both requests on unmount', async () => {
    await settleRoll()
    vi.mocked(expandRoll).mockReturnValue(deferred<string>().promise)
    vi.mocked(generatePack).mockReturnValue(deferred<string[]>().promise)
    await click('Expand with AI')
    await click('Generate 5')
    await act(async () => { root.unmount() })
    expect(vi.mocked(expandRoll).mock.calls[0][1]?.aborted).toBe(true)
    expect(vi.mocked(generatePack).mock.calls[0][1]?.aborted).toBe(true)
  })
})

it('switching modes cancels a pending roll without changing history or hash', async () => {
  await click('Roll')
  await click('Prompt RollerOne-line writing prompt')
  await act(async () => { vi.advanceTimersByTime(620) })
  expect(window.location.hash).toBe('')
  expect(host.textContent).not.toContain('Recent rolls')
  expect(host.textContent).toContain('Nothing rolled yet')
  expect(host.querySelector('button:disabled')).toBeNull()
})

it('unmounting cancels a pending roll before it rewrites the hash', async () => {
  await click('Roll')
  await act(async () => { root.unmount(); vi.advanceTimersByTime(620) })
  expect(window.location.hash).toBe('')
})

it('hydrates and expands the shared roll', async () => {
  await act(async () => { root.unmount() })
  const shared = { mode: 'prompt' as const, text: 'Synthetic shared prompt' }
  window.history.replaceState(null, '', `#r=${encodeRoll(shared)}`)
  root = createRoot(host)
  await act(async () => { root.render(<PlayStudio />) })
  vi.mocked(expandRoll).mockResolvedValue('Shared story')
  await click('Expand with AI')
  expect(host.textContent).toContain(shared.text)
  expect(host.textContent).toContain('Shared story')
  expect(vi.mocked(expandRoll).mock.calls[0][0]).toEqual(shared)
})
