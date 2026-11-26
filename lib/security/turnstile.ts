import "server-only"

import { verifyTurnstileTokenWithDeps } from "./turnstile-core.mjs"

export type TurnstileVerifyResult =
  | { ok: true; skipped?: boolean }
  | { ok: false; error: string }

export async function verifyTurnstileToken(params: {
  token?: string | null
  remoteIp?: string | null
}): Promise<TurnstileVerifyResult> {
  return (await verifyTurnstileTokenWithDeps({
    token: params.token ?? undefined,
    remoteIp: params.remoteIp ?? null,
  })) as TurnstileVerifyResult
}
