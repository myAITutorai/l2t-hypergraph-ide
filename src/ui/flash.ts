import type { FlashMessage } from '../store/graphStore'

const DEFAULT_TTL_MS = 6_000

export function showFlash(
  setFlash: (msg: FlashMessage | null) => void,
  message: string,
  kind: 'error' | 'info' = 'info',
  ttlMs: number = DEFAULT_TTL_MS,
) {
  setFlash({ kind, message, expiresAt: Date.now() + ttlMs })
}
