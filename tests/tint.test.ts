// The background tint: it must follow the same marks as the strip.

import { expect, mock, test } from 'claude-code/testing'

import { band, begin, reply, worldOf, type Made } from './kit'

/** Stands for the computer: records every color written and answers like claude in a tab. */
function computer(on: any, env: Record<string, string> = {}, osa = 0, kept = new Map<string, unknown>()) {
  const runs: string[][] = []
  let shown = ['0', '0', '0']
  mock.env(on, env)
  on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
  on('store.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 1 } }))
  on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: { isDeleted: true, version: 0 } }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('process.run', (_: any, e: any) => {
    const argv: string[] = e.argv
    const answer = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (argv[0] === '/usr/bin/osascript') {
      if (osa !== 0) return answer('', osa)
      const was = shown
      shown = argv.slice(4)
      runs.push(['osa', argv[3]!, ...shown])
      return answer([...was, ...shown].join(' '))
    }
    if (argv.length === 3) return answer('ttys009')
    runs.push(['osc', argv[4]!, argv[5]!])
    return answer('')
  })
  return runs
}

const G = '0a/22/11'
const Y = '2c/23/00'
const R = '1a/07/07'
const codes = (runs: string[][]) => runs.map(r => r[2])
const end = ($: any, reason: string) => $.session.end({ reason, sessionId: 's' })

test('this copy: background changes at the strip\'s marks, once each, restored at exit', async ($, on) => {
  const world = worldOf(on, { tokens: 10_000 })
  const runs = computer(on)
  await begin($, 'terminal')
  for (const tokens of [299_999, 300_000, 400_000, 400_001]) await reply($, world, { tokens })
  await end($, 'prompt_input_exit')
  expect(codes(runs)).toEqual([G, Y, R, 'reset'])
  expect(runs.every(r => r[1] === '/dev/ttys009')).toBe(true)
})

test('changed settings move the background with the strip', { options: { chatFull: 100_000, redAbove: 80_000, yellowFrom: 50_000 } }, async ($, on) => {
  const world = worldOf(on, { tokens: 10_000 })
  const runs = computer(on)
  await begin($, 'terminal')
  for (const tokens of [50_000, 80_001]) await reply($, world, { tokens })
  expect(codes(runs)).toEqual([G, Y, R])
})

test('a smaller model window shrinks the background marks too', async ($, on) => {
  worldOf(on, { tokens: 170_000, window: 200_000 })
  const runs = computer(on)
  await begin($, 'terminal')
  expect(codes(runs)).toEqual([R])
})

test('/clear goes to green, a compact with no figure keeps the color', async ($, on) => {
  const world = worldOf(on, { tokens: 420_000 })
  const runs = computer(on)
  await begin($, 'terminal')
  await reply($, world, {})
  expect(codes(runs)).toEqual([R])
  await end($, 'clear')
  expect(codes(runs)).toEqual([R, G])
})

test('the desktop app and Windows are left alone', async ($, on) => {
  const world = worldOf(on, { tokens: 420_000 })
  const runs = computer(on, { OS: 'Windows_NT' })
  await begin($, 'desktop')
  await reply($, world, { tokens: 430_000 })
  await begin($, 'terminal')
  await reply($, world, { tokens: 440_000 })
  await end($, 'other')
  expect(runs).toEqual([])
})

test('/tape bg off restores and keeps the strip; /tape bg on paints again', async ($, on) => {
  const world = worldOf(on, { tokens: 10_000 })
  const runs = computer(on)
  await begin($, 'terminal')
  await $.command.run({ command: 'tape', args: 'bg off' } as any)
  await reply($, world, { tokens: 450_000 })
  expect(codes(runs)).toEqual([G, 'reset'])
  const ui = await $.ui.mount({ ...band(110), surface: 'terminal' })
  expect(await ui.find({ type: 'Button' })).toBeDefined()
  await ui.unmount()
  await $.command.run({ command: 'tape', args: 'bg on' } as any)
  expect(codes(runs)).toEqual([G, 'reset', R])
})

test('bg off from another chat restores this one at its next reply', async ($, on) => {
  const world = worldOf(on, { tokens: 10_000 })
  const kept = new Map<string, unknown>()
  const runs = computer(on, {}, 0, kept)
  await begin($, 'terminal')
  kept.set('bgOff', true)
  await reply($, world, { tokens: 20_000 })
  expect(codes(runs)).toEqual([G, 'reset'])
})

test("Terminal.app: the tab's own color comes back", async ($, on) => {
  const world = worldOf(on, { tokens: 10_000 })
  const runs = computer(on, { TERM_PROGRAM: 'Apple_Terminal' })
  await begin($, 'terminal')
  await reply($, world, { tokens: 350_000 })
  await end($, 'prompt_input_exit')
  expect(runs.map(r => r[0])).toEqual(['osa', 'osa', 'osa'])
  expect(runs.at(-1)!.slice(2)).toEqual(['0', '0', '0'])
})

test('Terminal.app: a refused script falls back to the escape code', async ($, on) => {
  worldOf(on, { tokens: 10_000 })
  const runs = computer(on, { TERM_PROGRAM: 'Apple_Terminal' }, 1)
  await begin($, 'terminal')
  await end($, 'other')
  expect(runs.map(r => [r[0], r[2]])).toEqual([['osc', G], ['osc', 'reset']])
})
