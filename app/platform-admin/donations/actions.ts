"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { setDonationTestFlagWithDeps } from "./test-flag-core.mjs"

export type DonationTestFlagResult =
  | {
      ok: true
      donationIntentId: string
      isTest: boolean
      changed: boolean
    }
  | { ok: false; error: string }

export async function setDonationTestFlag(input: {
  donationIntentId: string
  isTest: boolean
}): Promise<DonationTestFlagResult> {
  const supabase = await createClient()
  const result = (await setDonationTestFlagWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
    },
    input,
  )) as DonationTestFlagResult

  if (result.ok) {
    revalidatePath("/platform-admin/donations")
  }

  return result
}

export async function setDonationTestFlagAction(formData: FormData): Promise<void> {
  const donationIntentIdValue = formData.get("donationIntentId")
  const nextIsTestValue = formData.get("nextIsTest")
  const donationIntentId = typeof donationIntentIdValue === "string" ? donationIntentIdValue : ""
  const isTest = String(nextIsTestValue).toLowerCase() === "true"
  await setDonationTestFlag({ donationIntentId, isTest })
}
