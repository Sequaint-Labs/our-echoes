import { parseCreateMemorialDraftFromSearchParams } from "@/lib/create-flow/intake-draft"
import { createClient } from "@/lib/supabase/server"
import { CreateSiteForm } from "./create-site-form"
import { PreAuthCreateIntake } from "./pre-auth-intake"

export const metadata = {
  title: "Create Memorial Site | OurEchoes.org",
  description: "Create a free memorial website for a loved one in a few minutes.",
}

export default async function CreateSitePage(props: PageProps<"/create">) {
  const searchParams = await props.searchParams
  const draft = parseCreateMemorialDraftFromSearchParams(searchParams)
  const headingName =
    draft?.knownAs?.trim() || draft?.personName?.trim() || ""
  const heading = headingName
    ? `Create a memorial for ${headingName}`
    : "Create a memorial"
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <div className="py-10 md:py-14">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h1 className="font-serif text-3xl font-medium text-primary md:text-4xl">
            {heading}
          </h1>
          {!user ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Put down their name and pick a web address. You&apos;ll sign in or create a free account on the next screen.
            </p>
          ) : null}
        </div>
        {user ? (
          <CreateSiteForm initialDraft={draft} />
        ) : (
          <PreAuthCreateIntake initialDraft={draft} />
        )}
      </div>
    </div>
  )
}
