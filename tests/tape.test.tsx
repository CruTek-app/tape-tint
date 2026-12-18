import { describe, expect, test as kitTest } from 'claude-code/testing'
import type { Plugin } from 'claude-code/testing'
import type { RenderSurface } from 'claude-code'

import { COLORS, NO_COLOR } from '../hooks/facts'
import { HOUR, MIN, NOW, band, begin, reply, usageOf, wordsOf, worldOf, type Made } from './kit'

// These tests were written for the public marks; this copy ships with higher ones.
const PUBLIC = { chatFull: 400_000, redAbove: 300_000, yellowFrom: 200_000 }
const test = ((name: string, first: any, body?: any) =>
  body
    ? kitTest(name, { ...first, options: { ...PUBLIC, ...first.options } }, body)
    : kitTest(name, { options: PUBLIC }, first)) as unknown as typeof kitTest

const USUAL: Made = { tokens: 152_000, five: 18, seven: 41, cacheLeft: 53.5 }
const SURFACES: readonly RenderSurface[] = ['terminal', 'desktop', 'vscode', 'mobile']

const paintOf = (tree: unknown) => [...new Set(JSON.stringify(tree).match(/#[0-9A-F]{6}/g) ?? [])]

describe('before the first reply', () => {
  for (const surface of SURFACES) {
    test(`${surface} says there is no reading, never a 0`, async ($, on) => {
      worldOf(on)
      await begin($, surface)
      const ui = await $.ui.mount({ ...band(110), surface })
      const words = wordsOf(await ui.drawn())

      expect(words).toMatch(/no reading yet/i)
      expect(words).not.toMatch(/\d/)
      expect(paintOf(await ui.drawn())).not.toContain(COLORS.green)

      await ui.press({ key: 'toggle' })
      const open = wordsOf(await ui.drawn())
      expect(open).toContain('Tokens: no reading yet')
      expect(open).toContain('It needs one reply first')
      expect(open).not.toContain('$')
    })
  }
})

describe('the folded row', () => {
  test('desktop shows the bars, percents used, tokens, cache and button', async ($, on) => {
    worldOf(on, USUAL)
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    const words = wordsOf(await ui.drawn())

    for (const part of ['Chat', '38%', '152k', '5-hour', '18%', '7-day', '41%', 'warm 53 min', '[Show]']) {
      expect(words).toContain(part)
    }
    expect(await ui.findAll({ type: 'Svg' })).toHaveLength(4)
  })

  test('terminal, wide: one line', async ($, on) => {
    worldOf(on, { ...USUAL, tokens: 208_000 })
    await begin($, 'terminal')
    const ui = await $.ui.mount({ ...band(110), surface: 'terminal' })

    expect((await ui.find({ type: 'Text', text: /Chat/ }))?.text).toBe(
      '(◉) Chat ███████░░░░░░░ 52% 208k │ 5h █░░░░░ 18% │ 7d ██░░░░ 41% │ warm 53m',
    )
  })

  test('terminal, narrow: two lines, every fact, nothing over the edge', async ($, on) => {
    worldOf(on, { ...USUAL, tokens: 208_000 })
    await begin($, 'terminal')

    for (let columns = 30; columns <= 130; columns += 1) {
      const ui = await $.ui.mount({ ...band(columns), surface: 'terminal' })
      const lines = (await ui.findAll({ type: 'Text', text: /%/ })).filter(one => one.text.includes('│')).map(one => one.text)
      const all = lines.join(' ')

      expect(lines.length).toBeLessThanOrEqual(2)
      lines.forEach((line, i) => {
        const button = i === lines.length - 1 ? ' [ Show ]'.length : 0
        expect([...line].length + button, `${columns} columns: ${line}`).toBeLessThanOrEqual(columns)
      })
      for (const part of ['(◉)', 'Chat', '52%', '208k', '5h', '18%', '7d', '41%', 'warm 53m']) {
        expect(all, `${columns} columns`).toContain(part)
      }
      await ui.unmount()
    }
  })

  test('desktop keeps every fact at half and at narrow width', async ($, on) => {
    worldOf(on, USUAL)
    await begin($)

    for (const columns of [110, 80, 40]) {
      const ui = await $.ui.mount({ ...band(columns), surface: 'desktop' })
      const words = wordsOf(await ui.drawn())

      for (const part of ['38%', '152k', '18%', '41%', 'warm 53 min', '[Show]']) {
        expect(words, `${columns} columns`).toContain(part)
      }
      await ui.unmount()
    }
  })
})

describe('the color of the tape', () => {
  for (const surface of ['terminal', 'desktop'] as const) {
    test(`${surface}: green, yellow, red, and back to green after a compact`, async ($, on) => {
      const world = worldOf(on)
      await begin($, surface)
      const ui = await $.ui.mount({ ...band(110), surface })

      for (const [tokens, color] of [[120_000, COLORS.green], [250_000, COLORS.yellow], [340_000, COLORS.red]] as const) {
        await reply($, world, { ...USUAL, tokens })
        const paint = paintOf(await ui.drawn())
        expect(paint).toContain(color)
        Object.values(COLORS).filter(one => one !== color).forEach(other => expect(paint).not.toContain(other))
      }

      // Just compacted: the engine has no figure until the next reply.
      await reply($, world, { ...USUAL, tokens: undefined })
      expect(wordsOf(await ui.drawn())).toContain('no reading yet')
      expect(paintOf(await ui.drawn())).not.toContain(COLORS.red)

      await reply($, world, { ...USUAL, tokens: 31_000 })
      expect(paintOf(await ui.drawn())).toContain(COLORS.green)
      expect(wordsOf(await ui.drawn())).toContain('31k')
    })
  }

  test('the words say the band at the exact edges', async ($, on) => {
    const world = worldOf(on)
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })

    for (const [tokens, word] of [[199_999, 'Green'], [200_000, 'Yellow'], [300_000, 'Yellow'], [300_001, 'Red']] as const) {
      await reply($, world, { ...USUAL, tokens })
      const words = wordsOf(await ui.drawn())
      expect(words).toContain(`${word}: `)
    }
  })

  test('over 100%: a full bar and the real number', async ($, on) => {
    worldOf(on, { ...USUAL, tokens: 452_000 })
    await begin($)
    const app = await $.ui.mount({ ...band(110), surface: 'desktop' })
    expect(wordsOf(await app.drawn())).toContain('113%')
    expect((await app.find({ type: 'Svg' }))?.props.source).toContain(`<rect width="104" height="8" rx="4" fill="${COLORS.red}"/>`)
    await app.press({ key: 'toggle' })
    expect(wordsOf(await app.drawn())).toContain('52,000 past')

    const terminal = await $.ui.mount({ ...band(110), surface: 'terminal' })
    expect(wordsOf(await terminal.drawn())).toContain('██████████████ 113% 452k')
  })

  test('a smaller model window is the full mark', async ($, on) => {
    worldOf(on, { ...USUAL, tokens: 160_000, window: 200_000 })
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    const words = wordsOf(await ui.drawn())

    expect(words).toContain('80%')
    expect(words).toContain('Red: time to compact')
    expect(words).toContain('40,000 left before 200,000')
  })

  test('changed settings move the marks', { options: { chatFull: 100_000, redAbove: 80_000, yellowFrom: 50_000 } }, async ($, on) => {
    worldOf(on, { ...USUAL, tokens: 60_000 })
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    const words = wordsOf(await ui.drawn())

    expect(words).toContain('60%')
    expect(words).toContain('Yellow')
    expect(words).toContain('20,000 left before 80,000')
  })
})

describe('the cache', () => {
  for (const surface of ['terminal', 'desktop'] as const) {
    test(`${surface}: counts down by itself, then goes cold`, async ($, on) => {
      const world = worldOf(on, { ...USUAL, cacheLeft: 2.5 })
      await begin($, surface)
      const ui = await $.ui.mount({ ...band(110), surface })

      expect(wordsOf(await ui.drawn())).toContain('warm 2')
      await world.clock.advance(MIN)
      expect(wordsOf(await ui.drawn())).toContain('warm 1')
      await world.clock.advance(MIN)
      expect(wordsOf(await ui.drawn())).toContain('warm under 1')
      await world.clock.advance(MIN)
      expect(wordsOf(await ui.drawn())).toContain('cold')
      expect(wordsOf(await ui.drawn())).not.toContain('warm')
    })
  }

  test('"under 1" in the last minute', async ($, on) => {
    worldOf(on, { ...USUAL, cacheLeft: 0.5 })
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    expect(wordsOf(await ui.drawn())).toContain('warm under 1 min')
  })

  test('idle time follows the lifetime the engine reports, 1 hour or 5 minutes', async ($, on) => {
    const world = worldOf(on)
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })

    await reply($, world, { ...USUAL, cacheLeft: 53, ttl: '1h' })
    expect(wordsOf(await ui.drawn())).toContain('Idle 7 min')
    await reply($, world, { ...USUAL, cacheLeft: 3, ttl: '5m' })
    expect(wordsOf(await ui.drawn())).toContain('Idle 2 min')
  })

  test('a subagent at work does not reset the clock', async ($, on) => {
    const world = worldOf(on, USUAL)
    on('tool.call', () => ({ result: {} }))
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }))
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })

    await world.clock.advance(10 * MIN)
    await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
    // The limits moved with the subagent's work; the main cache did not.
    const { context, promptCache } = world.usage
    world.usage = { ...world.usage, rateLimits: usageOf({ ...USUAL, five: 22 }).rateLimits }
    await $.session.measure({ context, promptCache, rateLimits: world.usage.rateLimits, changed: ['rateLimits'] })

    const words = wordsOf(await ui.drawn())
    expect(words).toContain('22%')
    expect(words).toContain('warm 43 min')
  })

  test('after a model switch the next message is cold', async ($, on) => {
    const world = worldOf(on, USUAL)
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    world.model = 'claude-sonnet-5-5'
    await world.clock.advance(15_000)
    const words = wordsOf(await ui.drawn())

    expect(words).toContain('cold')
    expect(words).toContain('Model changed')
    expect(words).toContain('Sonnet 5.5 (in use)')

    // Its first reply warms a cache of its own.
    await reply($, world, { ...USUAL, cacheLeft: 60 })
    expect(wordsOf(await ui.drawn())).toContain('warm 60 min')
  })
})

describe('a resumed chat', () => {
  const resume = { source: 'resume', seconds_since_last_response: 3 * 3600, context_tokens: 240_000 } as const

  test('long idle: its size, cold, and how long', async ($, on) => {
    const world = worldOf(on)
    await begin($)
    await $.classic.SessionStart({ ...resume, prompt_cache_likely_expired: true })
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    const words = wordsOf(await ui.drawn())

    expect(words).toContain('240k')
    expect(words).toContain('cold')
    expect(words).toContain('Idle 3 h 0 min')

    await reply($, world, { ...USUAL, tokens: 244_000, cacheLeft: 60 })
    expect(wordsOf(await ui.drawn())).toContain('244k')
    expect(wordsOf(await ui.drawn())).toContain('warm 60 min')
  })

  test('still fresh: likely warm, with no made-up minutes', async ($, on) => {
    worldOf(on)
    await begin($)
    await $.classic.SessionStart({ ...resume, seconds_since_last_response: 120, prompt_cache_likely_expired: false })
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    expect(wordsOf(await ui.drawn())).toContain('likely warm')
    expect(wordsOf(await ui.drawn())).not.toContain('min')
  })

  test('a cleared chat forgets it', async ($, on) => {
    worldOf(on)
    await begin($)
    await $.classic.SessionStart({ ...resume, prompt_cache_likely_expired: true })
    await $.classic.SessionStart({ source: 'clear' })
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    expect(wordsOf(await ui.drawn())).not.toMatch(/\d/)
  })
})

describe('the limits', () => {
  test('missing: plain words, and the rest still shows', async ($, on) => {
    worldOf(on, { tokens: 152_000, cacheLeft: 53.5 })
    await begin($)

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...band(110), surface })
      const words = wordsOf(await ui.drawn())
      expect(words).toContain('38%')
      expect(words).toContain('no reading')
      expect(words).toContain('warm 53')
      await ui.unmount()
    }
  })

  test('a window that started over since the last reading shows no old percent', async ($, on) => {
    const world = worldOf(on, { ...USUAL, cacheLeft: 0 })
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await world.clock.advance(3 * HOUR)
    const words = wordsOf(await ui.drawn())

    expect(words).toContain('just reset')
    expect(words).not.toContain('18%')
    expect(words).toContain('41%')
  })

  test('opened: reset times, and a bold LOW only under 15% left', async ($, on) => {
    const world = worldOf(on, { ...USUAL, five: 86, seven: 85 })
    await begin($)

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...band(110), surface })
      await ui.press({ key: 'toggle' })
      const words = wordsOf(await ui.drawn())
      expect(words).toContain('resets in 2 h 14 min')
      expect(words).toContain('resets in 3 d 9 h')
      const low = (await ui.findAll({ type: 'Text', text: /^\s*LOW$/ })).filter(one => one.props.bold === true)
      expect(low).toHaveLength(1)
      await ui.press({ key: 'toggle' })
      await ui.unmount()
    }
    expect(world.isBroken).toBe(false)
  })
})

describe('opened', () => {
  for (const surface of SURFACES) {
    test(`${surface}: what is left, idle, and the costs with the model in use`, async ($, on) => {
      worldOf(on, { ...USUAL, resend: 160_000 })
      await begin($, surface)
      const ui = await $.ui.mount({ ...band(110), surface })
      await ui.press({ key: 'toggle' })
      const words = wordsOf(await ui.drawn())

      for (const part of [
        '152,000 tokens',
        '148,000 left',
        'before 300,000, time to compact',
        '248,000 left',
        'Idle 6 min',
        'Estimate, list price',
        'Opus 5.5 (in use)',
        '$0.03',
        '$1.28',
        'Fable 5.2',
        '$2.56',
        '[Hide]',
      ]) {
        expect(words).toContain(part)
      }
    })
  }

  test('while a turn runs it says working, not idle', async ($, on) => {
    worldOf(on, USUAL)
    await begin($)
    const ui = await $.ui.mount({ ...band(110, true), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    expect(wordsOf(await ui.drawn())).toContain('Working now')
  })

  test('an unknown model shows no price of its own and says so', async ($, on) => {
    const world = worldOf(on, USUAL)
    world.model = 'made-up-model'
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await ui.press({ key: 'toggle' })
    const words = wordsOf(await ui.drawn())
    expect(words).not.toContain('(in use)')
    expect(words).toContain('no confirmed price')
  })
})

describe('/tape', () => {
  for (const surface of ['terminal', 'desktop'] as const) {
    test(`${surface}: opens, then folds`, async ($, on) => {
      worldOf(on, USUAL)
      await begin($, surface)
      const ui = await $.ui.mount({ ...band(110), surface })
      const run = () =>
        $.command.run({
          command: 'tape',
          args: '',
          origin: surface === 'terminal' ? { kind: 'composer' } : { kind: 'sdk' },
          presentation: { isFullscreen: false, columns: 110 },
        })

      expect(wordsOf(await ui.drawn())).toContain('[Show]')
      expect((await run()).text).toBeUndefined()
      expect(wordsOf(await ui.drawn())).toContain('[Hide]')
      expect(wordsOf(await ui.drawn())).toContain('Next message, about')
      await run()
      expect(wordsOf(await ui.drawn())).toContain('[Show]')
      expect(wordsOf(await ui.drawn())).not.toContain('Next message, about')
    })
  }

  const fromPhone = (args: string) =>
    ({ command: 'tape', args, origin: { kind: 'bridge' }, presentation: { isFullscreen: false, columns: 80 } }) as const

  test('from a phone it answers in four short lines the model never reads', async ($, on) => {
    worldOf(on, USUAL)
    await begin($, 'terminal')
    const ran = await $.command.run(fromPhone(''))

    expect(ran.text).toBe(
      ['', '🟢 Chat 38%, room left', '🟢 5-hour 18%, 2h 14m', '🟢 Week 41%, 3d 9h', '🔥 Warm 53 min'].join('\n'),
    )
    expect(ran.isTextDisplayOnly).toBe(true)
  })

  test('from a phone, /tape more gives every fact', async ($, on) => {
    worldOf(on, USUAL)
    await begin($, 'terminal')
    const ran = await $.command.run(fromPhone(' More '))

    expect(ran.text).toContain('Chat 38% used, 152k | 5-hour 18% used | 7-day 41% used | Cache: warm 53 min')
    expect(ran.text).toContain('Next message, about')
    expect(ran.isTextDisplayOnly).toBe(true)
  })

  const cases: [string, Made, string[]][] = [
    ['yellow', { tokens: 200_000, five: 70, seven: 69, cacheLeft: 5 }, ['🟡 Chat 50%, filling up', '🟡 5-hour 70%', '🟢 Week 69%', '🔥 Warm 5 min']],
    ['red', { tokens: 720_000, five: 86, seven: 85, cacheLeft: -1 }, ['🔴 Chat 180%, compact now', '🔴 5-hour 86%', '🟡 Week 85%', '🧊 Cold']],
    ['no reading', {}, ['⚪ Chat: no reading yet', '⚪ 5-hour: no reading yet', '⚪ Week: no reading yet', '⚪ Warm or cold: no reading yet']],
  ]
  for (const [name, made, lines] of cases) {
    test(`from a phone, the dots: ${name}`, async ($, on) => {
      worldOf(on, made)
      await begin($, 'terminal')
      const got = String((await $.command.run(fromPhone(''))).text).trim().split('\n')

      expect(got).toHaveLength(4)
      for (const line of got) expect(line.length).toBeLessThanOrEqual(34)
      lines.forEach((line, i) => expect(got[i]).toContain(line))
    })
  }

  test('from a phone, the tape on the computer stays folded', async ($, on) => {
    worldOf(on, USUAL)
    await begin($, 'desktop')
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    await $.command.run(fromPhone(''))

    expect(wordsOf(await ui.drawn())).toContain('[Show]')
  })
})

describe('good manners', () => {
  const neighbor: Plugin = {
    name: 'neighbor',
    register: on => {
      on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
        const { Text } = $.ui.resolve(e)

        return <Text>the neighbor's row</Text>
      })
    },
  }

  test("another mod's row is kept as it was", { plugins: [neighbor] }, async ($, on) => {
    worldOf(on, USUAL)
    await begin($)
    for (const surface of ['terminal', 'desktop'] as const) {
      // The kit draws the whole band here: every mod's row, stacked.
      const ui = await $.ui.mount({ ...band(110), surface })
      const isWhole = async () => {
        const words = wordsOf(await ui.drawn())
        expect(words.split("the neighbor's row")).toHaveLength(2)
        expect(words).toContain('Chat')
      }
      await isWhole()
      await ui.press({ key: 'toggle' })
      await isWhole()
      await ui.press({ key: 'toggle' })
      await ui.unmount()
    }
  })

  test('a survey gets the space', async ($, on) => {
    worldOf(on, USUAL)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })
    await begin($)
    const usual = band(110)
    const ui = await $.ui.mount({ ...usual, props: { ...usual.props, hasSurvey: true }, surface: 'desktop' })
    expect(wordsOf(await ui.drawn())).toBe('engine')
  })

  test('when the figures fail, the prompt and the last drawing stand', async ($, on) => {
    const world = worldOf(on, USUAL)
    await begin($)
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    world.isBroken = true
    await world.clock.advance(5 * MIN)
    const { context, rateLimits } = world.usage
    await $.session.measure({ context, rateLimits, changed: ['context'] })
    expect(wordsOf(await ui.drawn())).toContain('152k')
  })

  test('when they fail from the start, it says there is no reading', async ($, on) => {
    const world = worldOf(on, USUAL)
    world.isBroken = true
    expect((await begin($)).cwd).toBe('/made-up')
    const ui = await $.ui.mount({ ...band(110), surface: 'desktop' })
    expect(wordsOf(await ui.drawn())).toContain('No reading yet')
    expect(JSON.stringify(await ui.drawn())).toContain(NO_COLOR)
  })

  test('nothing is redrawn while no word changes', async ($, on) => {
    const world = worldOf(on, { tokens: 152_000, cacheLeft: -120 })
    let beats = 0
    on('state.set', (_, e, next) => {
      beats += e.key === 'beat' ? 1 : 0

      return next(e)
    })
    await begin($)
    const before = beats
    await world.clock.advance(45_000)
    expect(beats - before).toBeLessThanOrEqual(1)
    expect(world.clock.now()).toBe(NOW + 45_000)
  })
})
