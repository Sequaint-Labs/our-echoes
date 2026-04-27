import { redirect } from "next/navigation"
import { parseCreateMemorialDraftFromSearchParams } from "@/lib/create-flow/intake-draft"
import { createClient } from "@/lib/supabase/server"
import { CreateSiteForm } from "./create-site-form"

export const metadata = {
  title: "Create Memorial Site | OurEchoes.org",
  description: "Create a new memorial site with a starter template and editable sample content.",
}

export default async function CreateSitePage(props: PageProps<"/create">) {
  const searchParams = await props.searchParams
  const draft = parseCreateMemorialDraftFromSearchParams(searchParams)
  const headingName =
    draft?.knownAs?.trim() || draft?.personName?.trim() || ""
  const heading = headingName
    ? `Start creating your memorial for ${headingName}`
    : "Start creating your memorial"
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=%2Fcreate")
  }

  return (
    <div className="py-10 md:py-14">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h1 className="text-3xl font-semibold text-primary md:text-4xl">{heading}</h1>
        </div>
        <CreateSiteForm initialDraft={draft} />
      </div>
    </div>
  )
}
