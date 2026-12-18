// The one price table. US dollars per million tokens, Anthropic's list price.
// Page: https://platform.claude.com/docs/en/about-claude/pricing (Model pricing)
// Read: 2026-12-12. To update: open that page, change the rows and this date.
//
// Columns: cache read (warm) | 5-minute cache write | 1-hour cache write.
// The page's rules: "Each request is priced on its own", and a prompt's length
// counts cache reads and writes. Only Haiku 5.5 has a price step by length.
// Retired models are left out. A model that is not here shows no price.

export const PRICES_READ_ON = '2026-12-12'

export type Price = { read: number; write5m: number; write1h: number }
type Row = Price & { id: string; name: string; isCurrent?: true; above?: { tokens: number } & Price }

const price = (read: number, write5m: number, write1h: number): Price => ({ read, write5m, write1h })

/** `isCurrent` rows always show; the rest show only while they are the model in use. */
export const PRICES: readonly Row[] = [
  { id: 'fable-5.2', name: 'Fable 5.2', isCurrent: true, ...price(0.2, 10, 16) },
  { id: 'opus-5.5', name: 'Opus 5.5', isCurrent: true, ...price(0.2, 5, 8) },
  { id: 'sonnet-5.5', name: 'Sonnet 5.5', isCurrent: true, ...price(0.1, 2.5, 4) },
  {
    id: 'haiku-5.5',
    name: 'Haiku 5.5',
    isCurrent: true,
    ...price(0.01, 0.125, 0.2),
    above: { tokens: 100_000, ...price(0.05, 0.625, 1) },
  },
  { id: 'mythos-5.2', name: 'Mythos 5.2', ...price(0.2, 10, 16) },
  { id: 'fable-5.1', name: 'Fable 5.1', ...price(0.25, 12.5, 20) },
  { id: 'mythos-5.1', name: 'Mythos 5.1', ...price(0.25, 12.5, 20) },
  { id: 'fable-5', name: 'Fable 5', ...price(1, 12.5, 20) },
  { id: 'mythos-5', name: 'Mythos 5', ...price(1, 12.5, 20) },
  { id: 'opus-5', name: 'Opus 5', ...price(0.5, 6.25, 10) },
  { id: 'opus-4.8', name: 'Opus 4.8', ...price(0.5, 6.25, 10) },
  { id: 'opus-4.7', name: 'Opus 4.7', ...price(0.5, 6.25, 10) },
  { id: 'opus-4.6', name: 'Opus 4.6', ...price(0.5, 6.25, 10) },
  { id: 'opus-4.5', name: 'Opus 4.5', ...price(0.5, 6.25, 10) },
  { id: 'sonnet-5', name: 'Sonnet 5', ...price(0.2, 2.5, 4) },
  { id: 'sonnet-4.6', name: 'Sonnet 4.6', ...price(0.3, 3.75, 6) },
  { id: 'haiku-4.5', name: 'Haiku 4.5', ...price(0.1, 1.25, 2) },
]

/** `claude-opus-5-5[1m]`, `Opus 5.5` and `claude-haiku-4-5-20251001` to `opus-5.5`, `haiku-4.5`. */
export function modelId(raw: string | null): string | null {
  const found = /(fable|mythos|opus|sonnet|haiku)[- ]?(\d{1,2})(?!\d)(?:[-.](\d{1,2})(?!\d))?/i.exec(raw ?? '')

  return found ? `${found[1]!.toLowerCase()}-${found[2]}${found[3] ? `.${found[3]}` : ''}` : null
}

export type Cost = { name: string; isInUse: boolean; warm: number; cold: number }

/** What sending `tokens` again costs on each model, from a warm and from a cold cache. */
export function costs(tokens: number, ttl: '5m' | '1h', model: string | null): Cost[] {
  const inUse = modelId(model)

  return PRICES.filter(row => row.isCurrent || row.id === inUse).map(row => {
    const rate = row.above && tokens > row.above.tokens ? row.above : row

    return {
      name: row.name,
      isInUse: row.id === inUse,
      warm: (tokens * rate.read) / 1e6,
      cold: (tokens * (ttl === '1h' ? rate.write1h : rate.write5m)) / 1e6,
    }
  })
}
