/** One usage window, as the engine last reported it. */
export type TapeLimit = { kind: string; used: number; resetsAt: number | null }

/** The engine's own figures at the last look. A missing figure is null, never 0. */
export type TapeSnap = {
  /** Tokens the last reply was answered over. */
  tokens: number | null
  /** Tokens the next message sends again, when the engine says. */
  resend: number | null
  /** The model's own context window. */
  window: number | null
  limits: TapeLimit[]
  cache: { isWarm: boolean; expiresAt: number | null; ttl: '5m' | '1h'; model: string | null } | null
  model: string | null
}

/** What a resumed chat said about itself, used until its first new reply. */
export type TapeResumed = { tokens: number | null; lastAt: number | null; isExpired: boolean | null }

declare module 'claude-code' {
  interface PluginState {
    'tape-tint': {
      snap: Shaped<TapeSnap | null>
      resumed: Shaped<TapeResumed | null>
      isOpen: boolean
      /** Goes up when a word on the tape changes with time alone. */
      beat: number
    }
  }
}
