// The tape in an app: the desktop app, and any other surface that draws pictures.

import type { Elements, RenderElement } from 'claude-code'

import { FACE, FACE_SIZE } from './face'
import { COLD_COLOR, COST_TITLE, NO_COLOR, WARM_COLOR, cacheWords, costNotes, money, percent, sections, short, type Run, type View } from './facts'

type Table = Pick<Elements['desktop'], 'Box' | 'Text' | 'Button' | 'Svg'>
export type Press = { isOpen: boolean; isWorking: boolean; columns: number; onPress: () => unknown }

/** Cells the one-row tape needs with long bars, and with short ones. */
const WIDE = 104
const HALF = 62

const BAR_HEIGHT = 8

function bar(share: number, color: string, width: number): string {
  const filled = share <= 0 ? 0 : Math.max(BAR_HEIGHT, Math.min(1, share) * width)
  const shape = (w: number, paint: string) =>
    `<rect width="${Math.round(w * 10) / 10}" height="${BAR_HEIGHT}" rx="${BAR_HEIGHT / 2}" ${paint}/>`

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${BAR_HEIGHT}" width="${width}" height="${BAR_HEIGHT}">` +
    shape(width, `fill="${NO_COLOR}" fill-opacity="0.28"`) +
    (filled > 0 ? shape(filled, `fill="${color}"`) : '') +
    '</svg>'
  )
}

export function drawApp(table: Table, view: View, press: Press): RenderElement {
  const { Box, Text, Button, Svg } = table
  const { isOpen, columns } = press
  const isWide = columns >= WIDE
  const isNarrow = columns < HALF
  const [chatBar, limitBar] = isWide ? [104, 60] : isNarrow ? [84, 44] : [60, 34]

  const meter = (name: string, share: number, width: number, extra?: string) => (
    <Box alignItems="center" gap={1} flexShrink={0}>
      <Text dimColor wrap="truncate-end">{name}</Text>
      <Svg source={bar(share, view.color, width)} alt={`${name} ${percent(share)}% used`} width={width} height={BAR_HEIGHT} />
      <Text weight="semibold" tabular wrap="truncate-end">{`${percent(share)}%`}</Text>
      {extra !== undefined && <Text dimColor tabular wrap="truncate-end">{extra}</Text>}
    </Box>
  )
  const wordless = (name: string, words: string) => (
    <Box alignItems="center" gap={1} flexShrink={0}>
      <Text dimColor wrap="truncate-end">{name}</Text>
      <Text wrap="truncate-end">{words}</Text>
    </Box>
  )

  const mood = view.cache.state === 'likely warm' ? 'warm' : view.cache.state
  const cache = (
    <Box alignItems="center" gap={1} flexShrink={0}>
      <Svg source={FACE[mood]} alt={`Cache ${cacheWords(view.cache, 'min')}`} width={FACE_SIZE} height={FACE_SIZE} isInteractive />
      {mood === 'none' ? (
        <Text wrap="truncate-end">{view.hasNothing ? 'No reading yet' : 'Cache: no reading yet'}</Text>
      ) : (
        <Text weight="semibold" tabular wrap="truncate-end" color={mood === 'warm' ? WARM_COLOR : COLD_COLOR}>
          {cacheWords(view.cache, 'min')}
        </Text>
      )}
    </Box>
  )
  const chat =
    view.chat === null ? wordless('Chat', 'no reading yet') : meter('Chat', view.chat.share, chatBar, short(view.chat.tokens))
  // Half a window is too tight for the long names on one row.
  const limits = view.limits.map(one => {
    const name = isWide || isNarrow ? one.name : one.shortName

    return one.state === 'ok' ? meter(name, one.share, limitBar) : wordless(name, one.state === 'reset' ? 'just reset' : 'no reading yet')
  })
  const button = <Button key="toggle" label={isOpen ? 'Hide' : 'Show'} onPress={press.onPress} />

  const row = view.hasNothing ? (
    <Box alignItems="center" justifyContent="space-between" columnGap={2}>
      {cache}
      {button}
    </Box>
  ) : isNarrow ? (
    <Box flexDirection="column" rowGap="xs">
      <Box alignItems="center" justifyContent="space-between" columnGap={1} flexWrap="wrap">
        {cache}
        {button}
      </Box>
      <Box alignItems="center" columnGap={2} rowGap="xs" flexWrap="wrap">
        {chat}
        {limits}
      </Box>
    </Box>
  ) : (
    <Box alignItems="center" columnGap={2}>
      <Box alignItems="center" justifyContent="space-between" columnGap={2} rowGap="xs" flexWrap="wrap" flexGrow={1} flexShrink={1}>
        {chat}
        {limits}
        {cache}
      </Box>
      {button}
    </Box>
  )

  return (
    <Box flexDirection="column" paddingX="sm" backgroundColor={`${view.color}1F`}>
      {row}
      {isOpen && drawCard(table, view, press)}
    </Box>
  )
}

function drawCard({ Box, Text }: Table, view: View, { columns, isWorking }: Press): RenderElement {
  const isNarrow = columns < HALF
  const isWide = columns >= WIDE
  const title = (text: string) => <Text dimColor size="caption" weight="medium">{text}</Text>
  const words = (runs: Run[]) => (
    <Text size="footnote" tabular>
      {runs.map(run => (
        <Text weight={run.isStrong ? 'bold' : 'regular'} dimColor={run.isDim === true}>{run.text}</Text>
      ))}
    </Text>
  )
  // Columns, not padded words: the app's letters are not all one width.
  const column = (head: string, cells: [text: string, isInUse: boolean][], isRight: boolean) => (
    <Box flexDirection="column" alignItems={isRight ? 'flex-end' : 'flex-start'} flexShrink={0}>
      {title(head)}
      {cells.map(([text, isInUse]) => (
        <Text size="footnote" tabular weight={isInUse ? 'bold' : 'regular'} wrap="truncate-end">{text}</Text>
      ))}
    </Box>
  )
  const rows = view.costs ?? []

  const told = sections(view, isWorking).map(one => (
    <Box flexDirection="column" flexShrink={isNarrow ? 1 : 0}>
      {title(one.title)}
      {one.lines.map(words)}
    </Box>
  ))

  return (
    <Box
      flexDirection={isNarrow ? 'column' : 'row'}
      justifyContent="space-between"
      columnGap={isWide ? 4 : 2}
      rowGap="sm"
      paddingTop="sm"
      paddingBottom="sm"
    >
      {isWide ? told : <Box flexDirection="column" rowGap="sm" flexShrink={0}>{told}</Box>}
      <Box flexDirection="column" flexShrink={1}>
        {rows.length === 0 && title(COST_TITLE)}
        {rows.length > 0 && (
          <Box columnGap={3}>
            {column(COST_TITLE, rows.map(one => [one.isInUse ? `${one.name} (in use)` : one.name, one.isInUse]), false)}
            {column('Warm', rows.map(one => [money(one.warm), one.isInUse]), true)}
            {column('Cold', rows.map(one => [money(one.cold), one.isInUse]), true)}
          </Box>
        )}
        {costNotes(view).map(note => (
          <Text dimColor size="caption">{note}</Text>
        ))}
      </Box>
    </Box>
  )
}
