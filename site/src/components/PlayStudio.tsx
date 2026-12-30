import { Alert, AlertDescription } from '@chirag127/oriz-ui/alert'
import { Badge } from '@chirag127/oriz-ui/badge'
import { Button } from '@chirag127/oriz-ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@chirag127/oriz-ui/card'
import { Input } from '@chirag127/oriz-ui/input'
import { Label } from '@chirag127/oriz-ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@chirag127/oriz-ui/tabs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STORY_DICE } from '../lib/data'
import {
  type Mode,
  type Roll,
  clampDice,
  decodeRoll,
  encodeRoll,
  roll as doRoll,
  rollToText,
} from '../lib/roll'
import styles from './PlayStudio.module.css'

const MODES: { id: Mode; label: string; blurb: string }[] = [
  { id: 'dice', label: 'Story Dice', blurb: 'Roll ingredients for a scene' },
  { id: 'prompt', label: 'Prompt Roller', blurb: 'One-line writing prompt' },
  { id: 'wyr', label: 'Would You Rather', blurb: 'Impossible choices' },
  { id: 'tot', label: 'This or That', blurb: 'Quickfire picks' },
]

type AiState = { status: 'idle' | 'thinking' | 'done' | 'error'; text: string; msg?: string }

function readHashRoll(): Roll | null {
  if (typeof window === 'undefined') return null
  const h = window.location.hash.replace(/^#r=/, '')
  return h && window.location.hash.startsWith('#r=') ? decodeRoll(h) : null
}

export default function PlayStudio() {
  const [mode, setMode] = useState<Mode>('dice')
  const [dieCount, setDieCount] = useState(3)
  const [current, setCurrent] = useState<Roll | null>(null)
  const [rolling, setRolling] = useState(false)
  const [history, setHistory] = useState<Roll[]>([])
  const [copied, setCopied] = useState<'link' | 'text' | null>(null)
  const [ai, setAi] = useState<AiState>({ status: 'idle', text: '' })
  const [pack, setPack] = useState<{ status: AiState['status']; items: string[]; theme: string; msg?: string }>({
    status: 'idle',
    items: [],
    theme: '',
  })
  const expandAbortRef = useRef<AbortController | null>(null)
  const packAbortRef = useRef<AbortController | null>(null)
  const rollTimerRef = useRef<number | null>(null)

  // Hydrate a shared roll from the URL hash.
  useEffect(() => {
    const shared = readHashRoll()
    if (shared) {
      setMode(shared.mode)
      if (shared.mode === 'dice') setDieCount(shared.dieCount)
      setCurrent(shared)
    }
  }, [])

  const rollNow = useCallback(
    (m: Mode = mode, n = dieCount) => {
      expandAbortRef.current?.abort()
      if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current)
      setAi({ status: 'idle', text: '' })
      setRolling(true)
      const r = doRoll(m, n)
      // Let the tumble animation play, then settle.
      rollTimerRef.current = window.setTimeout(() => {
        rollTimerRef.current = null
        setCurrent(r)
        setHistory((h) => [r, ...h].slice(0, 12))
        setRolling(false)
        if (typeof window !== 'undefined') {
          const token = encodeRoll(r)
          window.history.replaceState(null, '', `#r=${token}`)
        }
      }, 620)
    },
    [mode, dieCount],
  )

  const switchMode = (m: Mode) => {
    expandAbortRef.current?.abort()
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current)
    rollTimerRef.current = null
    setRolling(false)
    setMode(m)
    setCurrent(null)
    setAi({ status: 'idle', text: '' })
  }

  const text = current ? rollToText(current) : ''

  const copy = async (kind: 'link' | 'text') => {
    if (!current) return
    const payload =
      kind === 'text' ? text : `${window.location.origin}${window.location.pathname}#r=${encodeRoll(current)}`
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(kind)
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      /* clipboard blocked — no-op */
    }
  }

  const expand = async () => {
    if (!current || rolling) return
    expandAbortRef.current?.abort()
    const ac = new AbortController()
    expandAbortRef.current = ac
    setAi({ status: 'thinking', text: '' })
    try {
      const { expandRoll } = await import('../lib/ai')
      if (ac.signal.aborted) return
      const out = await expandRoll(current, ac.signal)
      if (!ac.signal.aborted) setAi({ status: 'done', text: out })
    } catch (e) {
      if (!ac.signal.aborted)
        setAi({ status: 'error', text: '', msg: e instanceof Error ? e.message : 'AI unavailable' })
    }
  }

  const makePack = async (theme: string) => {
    packAbortRef.current?.abort()
    const ac = new AbortController()
    packAbortRef.current = ac
    setPack((p) => ({ ...p, status: 'thinking', theme }))
    try {
      const { generatePack } = await import('../lib/ai')
      if (ac.signal.aborted) return
      const items = await generatePack(theme, ac.signal)
      if (!ac.signal.aborted) setPack({ status: 'done', items, theme })
    } catch (e) {
      if (!ac.signal.aborted)
        setPack((p) => ({ ...p, status: 'error', msg: e instanceof Error ? e.message : 'AI unavailable' }))
    }
  }

  useEffect(() => () => {
    expandAbortRef.current?.abort()
    packAbortRef.current?.abort()
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current)
  }, [])

  const modeMeta = useMemo(() => MODES.find((x) => x.id === mode) ?? MODES[0], [mode])

  return (
    <section id="play" className="grid gap-7" aria-label="Creative play studio">
      <header className="pt-2">
        <Badge variant="secondary" className="mb-2 uppercase tracking-widest">
          creative play · no signup
        </Badge>
        <h1 className="m-0 mb-2 text-3xl font-bold tracking-tight sm:text-4xl">Roll a story into being.</h1>
        <p className="m-0 max-w-3xl text-lg text-muted-foreground">
          Story dice, prompt rollers, would-you-rather and this-or-that — spun in your browser, expandable by AI,
          shareable by link.
        </p>
      </header>

      <Tabs value={mode} onValueChange={(v) => switchMode(v as Mode)}>
        <TabsList
          aria-label="Play modes"
          className="grid h-auto w-full grid-cols-1 gap-3 bg-transparent p-0 sm:grid-cols-2 lg:grid-cols-4"
        >
          {MODES.map((m) => (
            <TabsTrigger
              key={m.id}
              value={m.id}
              className="h-auto flex-col items-start gap-0.5 whitespace-normal rounded-lg border border-border bg-card p-4 text-left text-card-foreground data-[state=active]:border-primary data-[state=active]:bg-muted data-[state=active]:ring-1 data-[state=active]:ring-primary"
            >
              <span className="text-base font-semibold">{m.label}</span>
              <span className="text-sm font-normal text-muted-foreground">{m.blurb}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={mode} className="mt-4">
          <Card className="p-0">
            <CardContent className="p-6">
              {mode === 'dice' && (
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <Label htmlFor="dc" className="text-sm font-medium">
                    Dice: <strong>{dieCount}</strong>
                  </Label>
                  <Input
                    id="dc"
                    type="range"
                    min={1}
                    max={STORY_DICE.length}
                    value={dieCount}
                    onChange={(e) => setDieCount(clampDice(+e.target.value))}
                    className="h-auto min-w-32 flex-1 basis-48 cursor-pointer border-0 bg-transparent p-0 shadow-none accent-primary focus-visible:ring-0"
                  />
                  <span className="basis-full text-sm text-muted-foreground">
                    {STORY_DICE.slice(0, dieCount)
                      .map((d) => d.name)
                      .join(' · ')}
                  </span>
                </div>
              )}

              <div className="grid min-h-48 place-items-center" aria-live="polite">
                {!current && !rolling && (
                  <p className="max-w-md text-center text-muted-foreground">
                    Nothing rolled yet. Hit <strong>Roll</strong> to begin — {modeMeta.blurb.toLowerCase()}.
                  </p>
                )}

                {mode === 'dice' && (rolling || current?.mode === 'dice') && (
                  <div className={`${styles.dicePerspective} grid w-full grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-4`}>
                    {(rolling ? STORY_DICE.slice(0, dieCount) : []).map((d, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: positional list, items have no stable id
                      <Die key={`t${i}`} glyph="⚄" label={d.name} rolling />
                    ))}
                    {!rolling &&
                      current?.mode === 'dice' &&
                      current.faces.map((f, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: positional list, items have no stable id
                        <Die key={f.id + i} glyph={f.glyph} label={STORY_DICE[i]?.name ?? ''} caption={f.label} />
                      ))}
                  </div>
                )}

                {mode !== 'dice' && !rolling && current && (
                  <div className={`${styles.cardOut} grid w-full place-items-center`}>
                    {current.mode === 'prompt' && (
                      <p className="max-w-xl text-center text-xl font-semibold leading-snug sm:text-3xl">
                        {current.text}
                      </p>
                    )}
                    {(current.mode === 'wyr' || current.mode === 'tot') && (
                      <div className="grid w-full place-items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                        <Card size="sm" className="w-full bg-background p-0">
                          <CardContent className="p-4 text-center text-lg font-semibold sm:text-2xl">
                            {current.a}
                          </CardContent>
                        </Card>
                        <Badge variant="secondary" className="uppercase tracking-widest">
                          or
                        </Badge>
                        <Card size="sm" className="w-full bg-background p-0">
                          <CardContent className="p-4 text-center text-lg font-semibold sm:text-2xl">
                            {current.b}
                          </CardContent>
                        </Card>
                      </div>
                    )}
                  </div>
                )}

                {mode !== 'dice' && rolling && (
                  <p className="text-xl tracking-wider text-muted-foreground">shuffling…</p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <Button
                  size="lg"
                  className="rounded-full px-8 text-base font-semibold"
                  onClick={() => rollNow()}
                  disabled={rolling}
                >
                  {rolling ? 'Rolling…' : current ? 'Roll again' : 'Roll'}
                </Button>
                {current && (
                  <>
                    <Button variant="outline" className="rounded-full px-4" onClick={() => copy('text')}>
                      {copied === 'text' ? 'Copied!' : 'Copy text'}
                    </Button>
                    <Button variant="outline" className="rounded-full px-4" onClick={() => copy('link')}>
                      {copied === 'link' ? 'Link copied!' : 'Share link'}
                    </Button>
                    <Button
                      variant="secondary"
                      className="rounded-full px-4 font-semibold"
                      onClick={expand}
                      disabled={rolling || ai.status === 'thinking'}
                    >
                      {ai.status === 'thinking' ? 'Thinking…' : '✦ Expand with AI'}
                    </Button>
                  </>
                )}
              </div>

              {current && (
                <p className="mt-3 text-sm text-muted-foreground">
                  AI expansion sends this roll to external providers and may retry with another provider.
                  Providers may log inputs; avoid confidential or personal information.
                </p>
              )}

              {ai.status === 'thinking' && (
                <Alert role="status" className="mt-4">
                  <AlertDescription className="flex items-center justify-center gap-2">
                    <span className={styles.spinner} aria-hidden="true" />
                    Weaving a story seed… (AI is optional polish — your roll already stands on its own.)
                  </AlertDescription>
                </Alert>
              )}
              {ai.status === 'done' && (
                <Card className="mt-4 border-l-4 border-l-primary bg-muted p-0">
                  <CardContent className="p-5">
                    <blockquote className="m-0 text-lg leading-relaxed">{ai.text}</blockquote>
                    <div>
                      <Badge variant="outline" className="uppercase tracking-widest">
                        story seed · AI
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              )}
              {ai.status === 'error' && (
                <Alert variant="destructive" className="mt-4">
                  <AlertDescription className="text-center">
                    AI providers all busy right now ({ai.msg}). Your roll still works — try Expand again in a moment.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Prompt-pack generator */}
      <Card id="pack" className="scroll-mt-4">
        <CardHeader>
          <CardTitle className="text-xl font-semibold">Fresh prompt pack</CardTitle>
          <CardDescription>Generate five brand-new prompts on any theme (AI, optional).</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            Generating a pack sends your theme to external providers and may retry with another provider.
            Providers may log inputs; avoid confidential or personal information.
          </p>
          <PackForm status={pack.status} onGenerate={makePack} />
          {pack.status === 'thinking' && (
            <Alert role="status">
              <AlertDescription className="flex items-center justify-center gap-2">
                <span className={styles.spinner} aria-hidden="true" />
                Brewing five prompts{pack.theme ? ` on “${pack.theme}”` : ''}…
              </AlertDescription>
            </Alert>
          )}
          {pack.status === 'done' && pack.items.length > 0 && (
            <ol className="m-0 grid list-decimal gap-2 pl-5">
              {pack.items.map((p, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: positional list, items have no stable id
                <li key={i}>{p}</li>
              ))}
            </ol>
          )}
          {pack.status === 'error' && (
            <Alert variant="destructive">
              <AlertDescription className="text-center">
                Couldn’t reach AI ({pack.msg}). Try again shortly.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl font-semibold">Recent rolls</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="m-0 grid list-none divide-y divide-dashed divide-border p-0">
              {history.map((h, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: positional list, items have no stable id
                <li key={i} className="px-1 py-2 text-sm text-muted-foreground">
                  {rollToText(h)}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  )
}

function Die({
  glyph,
  label,
  caption,
  rolling,
}: {
  glyph: string
  label: string
  caption?: string
  rolling?: boolean
}) {
  return (
    <Card
      size="sm"
      className={`${styles.die3d} ${rolling ? styles.dieRolling : styles.dieSettled} aspect-square bg-background p-0`}
    >
      <CardContent className="grid h-full grid-rows-[auto_1fr_auto] place-items-center gap-0.5 p-2">
        <span className="text-sm font-bold uppercase tracking-widest text-muted-foreground">{label}</span>
        <span className="text-4xl leading-none" aria-hidden="true">
          {glyph}
        </span>
        {caption && <span className="text-center text-sm font-semibold">{caption}</span>}
      </CardContent>
    </Card>
  )
}

function PackForm({
  status,
  onGenerate,
}: {
  status: AiState['status']
  onGenerate: (theme: string) => void
}) {
  const [theme, setTheme] = useState('')
  return (
    <form
      className="flex flex-wrap gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        onGenerate(theme)
      }}
    >
      <Input
        className="h-11 flex-1 basis-64"
        placeholder="Theme (optional): heist, grief, first contact…"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
        aria-label="Prompt pack theme"
      />
      <Button
        type="submit"
        variant="secondary"
        className="h-11 rounded-full px-5 font-semibold"
        disabled={status === 'thinking'}
      >
        {status === 'thinking' ? 'Brewing…' : 'Generate 5'}
      </Button>
    </form>
  )
}
