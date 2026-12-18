// What the tape says, worked out from the engine's figures. No drawing here.

import type { TapeResumed, TapeSnap } from '../types'
import { costs, modelId, type Cost } from './prices'

export type Marks = { full: number; red: number; yellow: number }
export type Band = 'green' | 'yellow' | 'red'

export const DEFAULT_MARKS: Marks = { full: 500_000, red: 400_000, yellow: 300_000 }

/** Mid tones that read on a light and on a dark background. */
export const COLORS: Readonly<Record<Band, string>> = { green: '#23A263', yellow: '#CC8F00', red: '#DB4437' }
export const NO_COLOR = '#85898F'
export const WARM_COLOR = '#DE5A1F'
export const COLD_COLOR = '#2A8FBF'

const MINUTE = 60_000
const LOW_LEFT = 15

const positive = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

export function marksFrom(options: Readonly<Record<string, unknown>>): Marks {
  const full = positive(options.chatFull, DEFAULT_MARKS.full)
  const red = Math.min(full, positive(options.redAbove, DEFAULT_MARKS.red))

  return { full, red, yellow: Math.min(red, positive(options.yellowFrom, DEFAULT_MARKS.yellow)) }
}

/**
 * The marks for this model. A window smaller than the full mark becomes the full
 * mark; if the red mark no longer fits under it, both marks shrink in proportion,
 * so a small chat still turns yellow and red before it is full.
 */
export function marksFor(marks: Marks, window: number | null): Marks {
  if (window === null || window <= 0 || window >= marks.full) {
    return marks
  }
  if (marks.red < window) {
    return { ...marks, full: window }
  }
  const share = window / marks.full

  return { full: window, red: Math.round(marks.red * share), yellow: Math.round(marks.yellow * share) }
}

export const bandOf = (tokens: number, marks: Marks): Band =>
  tokens > marks.red ? 'red' : tokens >= marks.yellow ? 'yellow' : 'green'

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))

function mix(from: string, to: string, share: number): string {
  const end = channels(to)

  return `#${channels(from)
    .map((value, i) => Math.round(value + ((end[i] ?? value) - value) * share).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase()
}

/**
 * Green, then yellow, then red, with no jump: each blend is centered on its mark
 * and takes a twentieth of the bar (20,000 tokens on a 400,000 bar).
 */
export function colorOf(tokens: number, marks: Marks): string {
  const width = Math.max(1, marks.full / 20)
  const into = (mark: number) => Math.min(1, Math.max(0, (tokens - mark) / width + 0.5))

  return into(marks.red) > 0
    ? mix(mix(COLORS.green, COLORS.yellow, into(marks.yellow)), COLORS.red, into(marks.red))
    : mix(COLORS.green, COLORS.yellow, into(marks.yellow))
}

/** A whole percent that never says 100 early. */
export const percent = (share: number) => (share < 1 ? Math.min(99, Math.round(share * 100)) : Math.round(share * 100))

/** Rounded down, so 199,999 is never shown as 200k. */
export const short = (tokens: number) =>
  tokens < 1000 ? 'under 1k' : tokens < 1e6 ? `${Math.floor(tokens / 1000)}k` : `${(Math.floor(tokens / 1e4) / 100).toFixed(2)}M`

export const long = (tokens: number) => String(Math.round(tokens)).replace(/\B(?=(\d{3})+$)/g, ',')

export const money = (usd: number) => (usd < 0.01 ? 'under $0.01' : `$${usd.toFixed(2)}`)

/** `45 min`, `2 h 14 min`, `3 d 9 h`. */
export function span(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / MINUTE)

  if (minutes < 1) {
    return 'under 1 min'
  }
  if (minutes < 60) {
    return `${minutes} min`
  }
  const hours = Math.floor(minutes / 60)

  return hours < 24 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} d ${hours % 24} h`
}

export type Chat = { tokens: number; share: number; band: Band; marks: Marks }
export type Limit = {
  name: string
  shortName: string
  /** `reset`: the window has started over since the last reading. */
  state: 'ok' | 'reset' | 'none'
  share: number
  left: number
  isLow: boolean
  resetsIn: string | null
}
export type Cache = { state: 'warm' | 'cold' | 'likely warm' | 'none'; left: number | null; isOtherModel: boolean }
export type View = {
  chat: Chat | null
  limits: Limit[]
  cache: Cache
  color: string
  idle: string | null
  costs: Cost[] | null
  isModelPriced: boolean
  hasNothing: boolean
}

const WINDOWS = [
  { kind: 'five_hour', name: '5-hour', shortName: '5h' },
  { kind: 'seven_day', name: '7-day', shortName: '7d' },
] as const

export const ttlMs = (ttl: '5m' | '1h') => (ttl === '1h' ? 60 : 5) * MINUTE

function cacheOf(snap: TapeSnap | null, resumed: TapeResumed | null, now: number): Cache {
  const cache = snap?.cache ?? null

  if (cache === null) {
    const isExpired = resumed?.isExpired ?? null

    return { state: isExpired === null ? 'none' : isExpired ? 'cold' : 'likely warm', left: null, isOtherModel: false }
  }
  const inUse = modelId(snap?.model ?? null)
  const cachedOn = modelId(cache.model)
  // Each model has its own cache: after a switch the next message starts cold.
  const isOtherModel = inUse !== null && cachedOn !== null && inUse !== cachedOn
  const left = cache.expiresAt === null ? 0 : cache.expiresAt - now

  return left > 0 && !isOtherModel ? { state: 'warm', left, isOtherModel } : { state: 'cold', left: null, isOtherModel }
}

export function viewOf(snap: TapeSnap | null, resumed: TapeResumed | null, now: number, settings: Marks): View {
  const marks = marksFor(settings, snap?.window ?? null)
  const tokens = snap?.tokens ?? resumed?.tokens ?? null
  const chat = tokens === null ? null : { tokens, share: tokens / marks.full, band: bandOf(tokens, marks), marks }

  const limits = WINDOWS.map(({ kind, name, shortName }): Limit => {
    const found = snap?.limits.find(one => one.kind === kind)
    const isOver = found !== undefined && found.resetsAt !== null && found.resetsAt <= now
    const used = found?.used ?? 0

    return {
      name,
      shortName,
      state: found === undefined ? 'none' : isOver ? 'reset' : 'ok',
      share: used / 100,
      left: Math.max(0, 100 - used),
      isLow: found !== undefined && !isOver && 100 - used < LOW_LEFT,
      resetsIn: found === undefined || found.resetsAt === null || isOver ? null : span(found.resetsAt - now),
    }
  })

  const cache = cacheOf(snap, resumed, now)
  const expiresAt = snap?.cache?.expiresAt ?? null
  const lastAt = snap?.cache && expiresAt !== null ? expiresAt - ttlMs(snap.cache.ttl) : snap?.cache ? null : (resumed?.lastAt ?? null)
  const resend = snap?.resend ?? tokens

  return {
    chat,
    limits,
    cache,
    color: tokens === null ? NO_COLOR : colorOf(tokens, marks),
    idle: lastAt === null ? null : span(now - lastAt),
    // The write price depends on the cache's lifetime, which only a reply tells.
    costs: resend === null || !snap?.cache ? null : costs(resend, snap.cache.ttl, snap.model),
    isModelPriced: resend !== null && costs(resend, '1h', snap?.model ?? null).some(one => one.isInUse),
    hasNothing: chat === null && cache.state === 'none' && limits.every(one => one.state === 'none'),
  }
}

/** One run of words in the opened part. `isStrong` is bold, `isDim` is quiet. */
export type Run = { text: string; isStrong?: true; isDim?: true }
export type Section = { title: string; lines: Run[][] }

export const COST_TITLE = 'Next message, about'
export const COST_NOTE = 'Estimate, list price.'

/** The opened part's words, the same on every surface. */
export function sections(view: View, isWorking: boolean): Section[] {
  const { chat } = view
  const ahead = (mark: number, what: string): Run[] => {
    const left = mark - (chat?.tokens ?? 0)

    return left >= 0
      ? [{ text: `${long(left)} left`, isStrong: true }, { text: ` before ${long(mark)}${what}` }]
      : [{ text: `${long(-left)} past`, isStrong: true }, { text: ` ${long(mark)}` }]
  }
  const words = { green: 'Green: plenty of room', yellow: 'Yellow: filling up', red: 'Red: time to compact' }

  return [
    {
      title: 'Limits',
      lines: view.limits.map((limit): Run[] =>
        limit.state === 'ok'
          ? [
              { text: limit.name, isStrong: true },
              ...(limit.isLow ? [{ text: ' LOW', isStrong: true } as const, { text: `, ${Math.floor(limit.left)}% left,` }] : []),
              { text: ` ${limit.resetsIn === null ? 'reset time unknown' : `resets in ${limit.resetsIn}`}` },
            ]
          : [
              { text: limit.name, isStrong: true },
              { text: limit.state === 'reset' ? ' has reset, next reply tells' : ' no reading yet', isDim: true },
            ],
      ),
    },
    {
      title: 'This chat',
      lines: [
        ...(chat === null
          ? [[{ text: 'Tokens: no reading yet', isDim: true } as const]]
          : [
              [{ text: `${long(chat.tokens)} tokens`, isStrong: true } as const, { text: ` ${words[chat.band]}` }],
              ahead(chat.marks.red, ', time to compact'),
              ahead(chat.marks.full, ', full bar'),
            ]),
        isWorking
          ? [{ text: 'Working now' }]
          : view.idle === null
            ? [{ text: 'Idle: no reading yet', isDim: true }]
            : [{ text: 'Idle ' }, { text: view.idle, isStrong: true }],
      ],
    },
  ]
}

export const costNotes = (view: View): string[] => [
  ...(view.costs === null ? ['No reading yet. It needs one reply first.'] : [COST_NOTE, 'New words and the reply cost extra.']),
  ...(view.costs !== null && !view.isModelPriced ? ['The model in use has no confirmed price here.'] : []),
  ...(view.cache.isOtherModel ? ['Model changed: its cache starts cold.'] : view.costs === null ? [] : ['Switching models starts cold.']),
]

const DOTS: Readonly<Record<Band, string>> = { green: '🟢', yellow: '🟡', red: '🔴' }
const NO_DOT = '⚪'
const LIMIT_YELLOW = 70

/** `1 h 28 min` as `1h 28m`, so a line fits a phone at a large text size. */
const tight = (words: string) => words.replace(/ min/, 'm').replace(/ ([dh])/g, '$1')

/** A glance on a phone or the web: one short line per fact, with a colored dot. */
export function brief(view: View): string {
  const { chat, cache } = view
  const words = { green: 'room left', yellow: 'filling up', red: 'compact now' }

  // The app puts the mod's name in front: the empty first line leaves it alone on its own.
  return [
    '',
    chat === null ? `${NO_DOT} Chat: no reading yet` : `${DOTS[chat.band]} Chat ${percent(chat.share)}%, ${words[chat.band]}`,
    ...view.limits.map(one => {
      const name = one.shortName === '7d' ? 'Week' : one.name

      if (one.state !== 'ok') {
        return `${NO_DOT} ${name}: ${one.state === 'reset' ? 'just reset' : 'no reading yet'}`
      }
      const band: Band = one.isLow ? 'red' : one.share * 100 >= LIMIT_YELLOW ? 'yellow' : 'green'

      return `${DOTS[band]} ${name} ${percent(one.share)}%, ${one.resetsIn === null ? 'reset unknown' : tight(one.resetsIn)}`
    }),
    cache.state === 'none'
      ? `${NO_DOT} Warm or cold: no reading yet`
      : `${cache.state === 'cold' ? '🧊' : '🔥'} ${cacheWords(cache, 'min').replace(/^./, first => first.toUpperCase())}`,
  ].join('\n')
}

/** The whole tape as plain lines, for a place that draws no tape. */
export function plain(view: View): string {
  const row = [
    view.chat === null ? 'Chat: no reading yet' : `Chat ${percent(view.chat.share)}% used, ${short(view.chat.tokens)}`,
    ...view.limits.map(one =>
      one.state === 'ok' ? `${one.name} ${percent(one.share)}% used` : `${one.name}: ${one.state === 'reset' ? 'just reset' : 'no reading yet'}`,
    ),
    `Cache: ${cacheWords(view.cache, 'min')}`,
  ]

  return [
    row.join(' | '),
    ...sections(view, false).flatMap(one => one.lines.map(line => line.map(run => run.text).join(''))),
    ...(view.costs === null ? [] : [COST_TITLE]),
    ...(view.costs ?? []).map(one => `${one.name}: warm ${money(one.warm)}, cold ${money(one.cold)}${one.isInUse ? ' (in use)' : ''}`),
    ...costNotes(view),
  ].join('\n')
}

/** `warm 53 min`, `warm 53m`, `cold`, `likely warm`, `no reading yet`. */
export function cacheWords(cache: Cache, unit: 'min' | 'm'): string {
  if (cache.state === 'none') {
    return 'no reading yet'
  }
  if (cache.state !== 'warm' || cache.left === null) {
    return cache.state
  }
  const minutes = Math.floor(cache.left / MINUTE)
  const gap = unit === 'm' ? '' : ' '

  return minutes < 1 ? `warm under 1${gap}${unit}` : `warm ${minutes}${gap}${unit}`
}
