import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatRequest } from '@chirag127/oriz-ai'
import { expandRoll, generatePack } from '../src/lib/ai'

const { chat, createAiClient } = vi.hoisted(() => ({ chat: vi.fn(), createAiClient: vi.fn() }))
vi.mock('@chirag127/oriz-ai', () => ({ createAiClient }))
beforeEach(() => {
  chat.mockReset()
  createAiClient.mockReset().mockReturnValue({ chat })
})

describe('native AI completion contract', () => {
  it('keeps story framing and trims the complete answer', async () => {
    chat.mockReturnValue({ text: Promise.resolve('  A door opens.  ') })
    const ac = new AbortController()
    await expect(expandRoll({ mode: 'prompt', text: 'A lost key' }, ac.signal)).resolves.toBe('A door opens.')
    expect(chat.mock.calls[0][0]).toEqual({
      messages: [
        { role: 'system', content: expect.stringContaining('60-110 words') },
        { role: 'user', content: 'Fuse these ingredients into one story opening: A lost key' },
      ],
      signal: ac.signal,
    })
  })

  it('normalizes and bounds a generated prompt pack', async () => {
    chat.mockReturnValue({ text: Promise.resolve('1. First\n- Second\n* Third\n4) Fourth\nFifth\nSixth') })
    await expect(generatePack('  oceans  ')).resolves.toEqual(['First', 'Second', 'Third', 'Fourth', 'Fifth'])
    expect(chat.mock.calls[0][0].messages[1].content).toBe('Theme: oceans. Write 5 prompts.')
  })

  it('propagates a provider failure rather than fabricating content', async () => {
    const failure = new Error('providers unavailable')
    chat.mockImplementation(() => ({ text: Promise.reject(failure) }))
    await expect(generatePack('')).rejects.toBe(failure)
  })

  it('passes cancellation to the request and propagates its AbortError', async () => {
    const ac = new AbortController()
    chat.mockImplementation((request: ChatRequest) => {
      const { promise, reject } = Promise.withResolvers<string>()
      request.signal!.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')), { once: true })
      return { text: promise }
    })
    const result = expandRoll({ mode: 'prompt', text: 'A lost key' }, ac.signal)
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(chat).toHaveBeenCalledOnce())
    ac.abort()
    await rejected
  })
})
