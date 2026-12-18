// The tape in a terminal: the same facts in text blocks, one line or two.

import type { Elements, RenderElement } from 'claude-code'

import { FACE_TEXT, FACE_TEXT_COLOR } from './face'
import { COLD_COLOR, COST_TITLE, WARM_COLOR, cacheWords, costNotes, money, percent, sections, short, type View } from './facts'
import type { Press } from './draw-app'

type Piece = { text: string; color?: string; isDim?: true; isStrong?: true }
type Part = Piece[]

const SPLIT: Piece = { text: ' │ ', isDim: true }
const BUTTON_CELLS = { open: 1 + '[ Hide ]'.length, folded: 1 + '[ Show ]'.length }

/** Bar lengths to try, longest first; the last draws no bars. */
const SIZES: readonly [chat: number, limit: number][] = [[14, 6], [10, 5], [8, 4], [5, 3], [0, 0]]

const widthOf = (parts: Part[]) =>
  parts.reduce((sum, part) => sum + part.reduce((all, piece) => all + [...piece.text].length, 0), 0) + SPLIT.text.length * Math.max(0, parts.length - 1)

function meter(name: string, share: number, color: string, cells: number, extra = ''): Part {
  // Only a full bar looks full, and any use at all shows.
  const filled = share >= 1 ? cells : share <= 0 ? 0 : Math.max(1, Math.min(cells - 1, Math.round(share * cells)))

  return [
    { text: `${name} ` },
    ...(cells === 0 ? [] : [{ text: '█'.repeat(filled), color }, { text: `${'░'.repeat(cells - filled)} `, isDim: true } as const]),
    { text: `${percent(share)}%${extra}` },
  ]
}

export function drawTerminal({ Box, Text, Button }: Elements['terminal'], view: View, press: Press): RenderElement {
  const room = Math.max(1, press.columns)
  const button = press.isOpen ? BUTTON_CELLS.open : BUTTON_CELLS.folded
  const face: Piece[] = [{ text: FACE_TEXT, color: FACE_TEXT_COLOR }, { text: ' ' }]

  const chatPart = (cells: number): Part => [
    ...face,
    ...(view.chat === null
      ? [{ text: view.hasNothing ? 'no reading yet' : 'Chat no reading yet' }]
      : meter('Chat', view.chat.share, view.color, cells, ` ${short(view.chat.tokens)}`)),
  ]
  const limitParts = (cells: number): Part[] =>
    view.limits.map(one =>
      one.state === 'ok'
        ? meter(one.shortName, one.share, view.color, cells)
        : [{ text: `${one.shortName} ${one.state === 'reset' ? 'just reset' : 'no reading'}` }],
    )
  const cachePart: Part = [
    view.cache.state === 'none'
      ? { text: 'cache no reading' }
      : { text: cacheWords(view.cache, 'm'), color: view.cache.state === 'cold' ? COLD_COLOR : WARM_COLOR, isStrong: true },
  ]

  const oneLine = (size: (typeof SIZES)[number]) => [[chatPart(size[0]), ...limitParts(size[1]), cachePart]]
  const twoLines = (size: (typeof SIZES)[number]) => [[chatPart(size[0]), cachePart], limitParts(size[1])]
  const doesFit = (lines: Part[][]) =>
    lines.every((parts, i) => widthOf(parts) + (i === lines.length - 1 ? button : 0) <= room)
  // One line while its bars are worth reading, then two lines, then no bars.
  const choices = [...SIZES.slice(0, 3).map(oneLine), ...SIZES.map(twoLines)]
  const lines = view.hasNothing ? [[chatPart(0)]] : (choices.find(doesFit) ?? twoLines([0, 0]))

  const line = (parts: Part[]) => (
    <Text wrap="wrap">
      {parts
        .flatMap((part, i) => (i === 0 ? part : [SPLIT, ...part]))
        .map(piece => (
          <Text color={piece.color} dimColor={piece.isDim === true} bold={piece.isStrong === true}>{piece.text}</Text>
        ))}
    </Text>
  )

  return (
    <Box flexDirection="column">
      {lines.slice(0, -1).map(line)}
      <Box flexWrap="wrap" columnGap={1}>
        {line(lines[lines.length - 1] ?? [])}
        <Button key="toggle" label={press.isOpen ? 'Hide' : 'Show'} onPress={press.onPress} />
      </Box>
      {press.isOpen && drawCard({ Box, Text }, view, press.isWorking)}
    </Box>
  )
}

function drawCard({ Box, Text }: Pick<Elements['terminal'], 'Box' | 'Text'>, view: View, isWorking: boolean): RenderElement {
  const rows = view.costs ?? []

  return (
    <Box flexDirection="column">
      {sections(view, isWorking).map(one => (
        <Box flexDirection="column">
          <Text dimColor>{one.title}</Text>
          {one.lines.map(runs => (
            <Text>
              {'  '}
              {runs.map(run => (
                <Text bold={run.isStrong === true} dimColor={run.isDim === true}>{run.text}</Text>
              ))}
            </Text>
          ))}
        </Box>
      ))}
      <Text dimColor>{rows.length === 0 ? COST_TITLE : `${COST_TITLE.padEnd(21)}${'warm'.padStart(11)}${'cold'.padStart(8)}`}</Text>
      {rows.map(one => (
        <Text bold={one.isInUse}>
          {`  ${(one.isInUse ? `${one.name} (in use)` : one.name).padEnd(19)}${money(one.warm).padStart(11)}${money(one.cold).padStart(8)}`}
        </Text>
      ))}
      {costNotes(view).map(note => (
        <Text dimColor>{`  ${note}`}</Text>
      ))}
    </Box>
  )
}
