import { describe, expect, test } from 'claude-code/testing'

import { FACE, FACE_TEXT } from '../hooks/face'
import { COLORS, DEFAULT_MARKS, bandOf, colorOf, long, marksFor, marksFrom, money, percent, short, span } from '../hooks/facts'
import { PRICES, costs, modelId } from '../hooks/prices'

const cents = (usd: number | undefined) => Math.round((usd ?? NaN) * 1e4) / 1e4

describe('color', () => {
  test('the exact edges', () => {
    const band = (tokens: number) => bandOf(tokens, DEFAULT_MARKS)

    expect(band(0)).toBe('green')
    expect(band(299_999)).toBe('green')
    expect(band(300_000)).toBe('yellow')
    expect(band(400_000)).toBe('yellow')
    expect(band(400_001)).toBe('red')
    expect(band(900_000)).toBe('red')
  })

  test('each band has its own color, pure away from the marks', () => {
    const color = (tokens: number) => colorOf(tokens, DEFAULT_MARKS)

    expect(color(50_000)).toBe(COLORS.green)
    expect(color(285_000)).toBe(COLORS.green)
    expect(color(315_000)).toBe(COLORS.yellow)
    expect(color(350_000)).toBe(COLORS.yellow)
    expect(color(385_000)).toBe(COLORS.yellow)
    expect(color(415_000)).toBe(COLORS.red)
    expect(color(800_000)).toBe(COLORS.red)
  })

  test('it blends with no jump anywhere', () => {
    const parts = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
    let before = parts(colorOf(0, DEFAULT_MARKS))

    for (let tokens = 500; tokens <= 400_000; tokens += 500) {
      const now = parts(colorOf(tokens, DEFAULT_MARKS))
      now.forEach((value, i) => expect(Math.abs(value - (before[i] ?? 0))).toBeLessThan(8))
      before = now
    }
  })
})

describe('settings', () => {
  test('a stranger can change all three marks', () => {
    expect(marksFrom({ chatFull: 100_000, redAbove: 80_000, yellowFrom: 60_000 })).toEqual({ full: 100_000, red: 80_000, yellow: 60_000 })
  })

  test('missing or muddled settings still make sense', () => {
    expect(marksFrom({})).toEqual(DEFAULT_MARKS)
    expect(marksFrom({ chatFull: 'x', redAbove: -5, yellowFrom: NaN })).toEqual(DEFAULT_MARKS)
    expect(marksFrom({ chatFull: 100_000 })).toEqual({ full: 100_000, red: 100_000, yellow: 100_000 })
  })

  test('a smaller model window takes over', () => {
    expect(marksFor(DEFAULT_MARKS, 1_000_000)).toEqual(DEFAULT_MARKS)
    expect(marksFor(DEFAULT_MARKS, null)).toEqual(DEFAULT_MARKS)
    expect(marksFor(DEFAULT_MARKS, 450_000)).toEqual({ full: 450_000, red: 400_000, yellow: 300_000 })
    expect(marksFor(DEFAULT_MARKS, 200_000)).toEqual({ full: 200_000, red: 160_000, yellow: 120_000 })
  })
})

describe('words', () => {
  test('numbers are never rounded over a mark', () => {
    expect(short(199_999)).toBe('199k')
    expect(short(200_000)).toBe('200k')
    expect(short(400)).toBe('under 1k')
    expect(short(1_250_000)).toBe('1.25M')
    expect(long(208_412)).toBe('208,412')
    expect(percent(0.999)).toBe(99)
    expect(percent(1)).toBe(100)
    expect(percent(1.134)).toBe(113)
  })

  test('time and money', () => {
    expect(span(20_000)).toBe('under 1 min')
    expect(span(45 * 60_000)).toBe('45 min')
    expect(span(134 * 60_000)).toBe('2 h 14 min')
    expect(span(81 * 3_600_000)).toBe('3 d 9 h')
    expect(money(0.004)).toBe('under $0.01')
    expect(money(1.6)).toBe('$1.60')
  })
})

describe('prices', () => {
  test('a model is found however it is spelled', () => {
    expect(modelId('claude-opus-5-5')).toBe('opus-5.5')
    expect(modelId('claude-opus-5-5[1m]')).toBe('opus-5.5')
    expect(modelId('Opus 5.5')).toBe('opus-5.5')
    expect(modelId('claude-haiku-4-5-20251001')).toBe('haiku-4.5')
    expect(modelId('claude-opus-5')).toBe('opus-5')
    expect(modelId('claude-opus-4-20250514')).toBe('opus-4')
    expect(modelId('something-else')).toBeNull()
    expect(modelId(null)).toBeNull()
  })

  test('warm and cold for 100,000 tokens, by cache lifetime', () => {
    const opus = (ttl: '5m' | '1h') => costs(100_000, ttl, 'claude-opus-5-5').find(one => one.isInUse)

    expect(cents(opus('1h')?.warm)).toBe(0.02)
    expect(cents(opus('1h')?.cold)).toBe(0.8)
    expect(cents(opus('5m')?.cold)).toBe(0.5)
  })

  test('the long-prompt price applies only above 100,000 tokens', () => {
    const haiku = (tokens: number) => costs(tokens, '1h', null).find(one => one.name === 'Haiku 5.5')?.cold ?? 0

    expect(cents(haiku(100_000))).toBe(0.02)
    expect(cents(haiku(200_000))).toBe(0.2)
  })

  test('every write price follows the page rule: 1.25 and 2 times the input price', () => {
    for (const row of PRICES) {
      expect(cents(row.write5m / row.write1h), row.name).toBe(0.625)
    }
  })

  test('a model with no confirmed price gets none, and an older one in use is added', () => {
    expect(costs(1000, '1h', 'claude-opus-4-1').some(one => one.isInUse)).toBe(false)
    expect(costs(1000, '1h', 'claude-opus-4-8').filter(one => one.isInUse).map(one => one.name)).toEqual(['Opus 4.8'])
    expect(costs(1000, '1h', 'claude-opus-4-8')).toHaveLength(5)
  })
})

test('the face keeps its rings whatever the cache does, (live face)', () => {
  for (const source of Object.values(FACE)) {
    for (const color of ['#3A72C4', '#F4F6F5', '#2BB673']) {
      expect(source).toContain(`stroke="${color}"`)
    }
  }
  expect(FACE.warm === FACE.cold).toBe(false)
  expect(FACE_TEXT).toBe('(◉)')
})
