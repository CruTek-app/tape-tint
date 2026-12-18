// The terminal's own background, in the tape's color. The band (green, yellow, red)
// is worked out by the tape from its marks, so the strip and the background agree.
// It writes to this chat's own tab only.

import type { EngineInterface } from 'claude-code'

import type { Band } from './facts'
import { FIND_TTY, TERMINAL_APP, WRITE_OSC } from './scripts'

export const TINTS: Readonly<Record<Band, string>> = { green: '0a/22/11', yellow: '2c/23/00', red: '1a/07/07' }

/** `0a/22/11` as AppleScript's 16-bit numbers. */
const wide = (tint: string): string[] => tint.split('/').map(hex => String(parseInt(hex, 16) * 257))

/** Terminal.app's colors for one tab: what it had before us, and what it reads after our last write. */
type Kept = { own: string[]; ours: string[] }

const same = (a: string[], b: string[]) => a.length === 3 && a.every((n, i) => Math.abs(Number(n) - Number(b[i])) <= 300)

let isLive = false
let band: Band | null = null
let tty: string | null = null
let painted: string | null = null
let line: Promise<unknown> = Promise.resolve()

async function device($: EngineInterface): Promise<string | null> {
  if (tty === null) {
    const found = (await $.process.run(['/bin/sh', '-c', FIND_TTY], { timeoutMs: 5000 })).stdout.trim()
    tty = /^(ttys\d+|pts\/\d+|tty\w+)$/.test(found) ? `/dev/${found}` : null
  }

  return tty
}

/** True when Terminal.app set the color; false sends the caller to the escape code. */
async function terminalApp($: EngineInterface, dev: string, tint: string | null): Promise<boolean> {
  if ((await $.env.get('TERM_PROGRAM')) !== 'Apple_Terminal') {
    return false
  }
  const key = `own:${dev}`
  const kept = (await $.store.get(key)) as Kept | undefined
  const to = tint === null ? kept?.own : wide(tint)

  if (to === undefined) {
    return false
  }
  const run = await $.process.run(['/usr/bin/osascript', '-e', TERMINAL_APP, dev, ...to], { timeoutMs: 5000 })
  const got = run.stdout.trim().split(' ')

  if (run.exitCode !== 0 || got.length !== 6) {
    return false
  }
  if (tint === null) {
    await $.store.delete(key)
  } else {
    // A tab still showing our last tint (a chat that died) keeps the color saved before it.
    const was = got.slice(0, 3)
    await $.store.set(key, { own: kept && same(was, kept.ours) ? kept.own : was, ours: got.slice(3) })
  }

  return true
}

async function write($: EngineInterface, tint: string | null): Promise<void> {
  if (tint !== null && tint === painted) {
    return
  }
  try {
    const dev = await device($)

    if (dev === null) {
      return
    }
    if (!(await terminalApp($, dev, tint).catch(() => false))) {
      await $.process.run(['/bin/sh', '-c', WRITE_OSC, 'tape-tint', dev, tint ?? 'reset'], { timeoutMs: 5000 })
    }
    painted = tint
  } catch (error) {
    $.ui.log(`tape-tint: could not set the color: ${String(error)}`)
  }
}

/** One write at a time, in the order asked. `null` gives the terminal its own color back. */
function set($: EngineInterface, tint: string | null): Promise<unknown> {
  line = line.then(() => write($, tint))

  return line
}

/** `/tape bg off`, remembered for every chat. */
async function isOff($: EngineInterface): Promise<boolean> {
  return (await $.store.get('bgOff')) === true
}

/** Paints the last known band. A tint that fails never touches the tape. */
async function paint($: EngineInterface): Promise<void> {
  if (!isLive || band === null) {
    return
  }
  try {
    if (!(await isOff($))) {
      await set($, TINTS[band])
    } else if (painted !== null) {
      // Turned off from another chat: give this tab its color back too.
      await set($, null)
    }
  } catch (error) {
    $.ui.log(`tape-tint: the background was left alone: ${String(error)}`)
  }
}

/** Only a person at a terminal on a Mac or Linux: never -p, the desktop app or the editor. */
export async function openTint($: EngineInterface, isTerminal: boolean): Promise<void> {
  isLive = isTerminal && (await $.env.get('OS').catch(() => undefined)) !== 'Windows_NT'
  // A new chat is green; a resumed one may already have said how big it is.
  band ??= 'green'
}

/** `null` is no reading (right after a compact): the color stays. */
export async function tintBand($: EngineInterface, next: Band | null): Promise<void> {
  band = next ?? band
  await paint($)
}

export async function restoreTint($: EngineInterface): Promise<void> {
  if (isLive) {
    await set($, null)
  }
}

export async function tintCommand($: EngineInterface, word: string): Promise<string> {
  if (word === 'off') {
    await $.store.set('bgOff', true)
    await set($, null)

    return 'Terminal background is off. The tape stays. /tape bg on brings it back.'
  }
  if (word === 'on') {
    await $.store.set('bgOff', false)
    painted = null
    await paint($)

    return 'Terminal background is on.'
  }

  return `Terminal background is ${(await isOff($)) ? 'off' : 'on'}. Use /tape bg off or /tape bg on.`
}
