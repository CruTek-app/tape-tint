// The made-up world the tests run in. Every number here is invented.

import { mock } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { On, RenderSurface, SessionUsage } from 'claude-code'

export const NOW = Date.UTC(2030, 0, 15, 12, 0, 0)
export const MIN = 60_000
export const HOUR = 60 * MIN

export type World = { usage: SessionUsage; model: string; clock: MockClock; isBroken: boolean }

export type Made = {
  tokens?: number
  window?: number
  five?: number
  seven?: number
  /** Minutes the cache has left; under 0 for one that ran out. */
  cacheLeft?: number
  ttl?: '5m' | '1h'
  resend?: number
}

const iso = (at: number) => new Date(at).toISOString()

export function usageOf(made: Made, now = NOW): SessionUsage {
  return {
    startedAt: now - HOUR,
    context: { window: made.window ?? 1_000_000, ...(made.tokens === undefined ? {} : { tokens: made.tokens }) },
    rateLimits: [
      ...(made.five === undefined ? [] : [{ kind: 'five_hour', percentUsed: made.five, resetsAt: iso(now + 2 * HOUR + 14 * MIN) }]),
      ...(made.seven === undefined ? [] : [{ kind: 'seven_day', percentUsed: made.seven, resetsAt: iso(now + 81 * HOUR) }]),
    ],
    ...(made.cacheLeft === undefined
      ? {}
      : {
          promptCache: {
            isWarm: made.cacheLeft > 0,
            expiresAt: now + made.cacheLeft * MIN,
            ttl: made.ttl ?? '1h',
            ...(made.resend === undefined ? {} : { recacheTokens: made.resend }),
          },
        }),
  }
}

/** Stands for the engine beneath the mod. */
export function worldOf(on: On, made: Made = {}): World {
  const world: World = {
    usage: usageOf(made),
    model: 'claude-opus-5-5',
    clock: mock.clock(on, { now: NOW }),
    isBroken: false,
  }

  on('session.usage', () => {
    if (world.isBroken) {
      throw new Error('made-up failure')
    }

    return { value: world.usage }
  })
  on('session.model', () => ({ value: world.model }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('classic.SessionStart', () => ({}))

  return world
}

export const begin = ($: Engine, surface: RenderSurface = 'desktop') =>
  $.session.start({ cwd: '/made-up', surface, isInteractive: true })

/** A reply just ended: the engine measures the session. */
export async function reply($: Engine, world: World, made: Made): Promise<void> {
  world.usage = usageOf(made, world.clock.now())
  const { context, rateLimits, promptCache } = world.usage
  await $.session.measure({ context, rateLimits, ...(promptCache === undefined ? {} : { promptCache }), changed: ['context'] })
}

export const band = (columns: number, isWorking = false) =>
  ({
    plugin: 'tape-tint',
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 30,
      bodyColumns: columns,
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  }) as const

type Node = { type?: string; props?: Record<string, unknown>; children?: unknown[] }

/** Every word the drawing shows, in order; a picture counts as its alt. */
export function wordsOf(node: unknown): string {
  if (typeof node === 'string') {
    return node
  }
  const { type, props, children } = (node ?? {}) as Node

  if (type === 'Button') {
    return ` [${String(props?.label)}] `
  }

  return (children ?? []).map(wordsOf).join(type === 'Text' ? '' : ' ')
}
