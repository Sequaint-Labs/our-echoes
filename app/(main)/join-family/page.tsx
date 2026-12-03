import Link from "next/link"
import { redirect } from "next/navigation"
import { CheckCircle2, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { redeemFamilyInviteAction } from "@/app/actions/family-invite"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default async function JoinFamilyPage(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  const searchParams = props.searchParams ? await props.searchParams : {}
  const token =
    typeof searchParams.token === "string"
      ? searchParams.token.trim()
      : Array.isArray(searchParams.token)
        ? (searchParams.token[0] ?? "").trim()
        : ""

  const siteContext = await resolveCurrentSite(searchParams)
  if (!siteContext.site) {
    redirect("/")
  }

  const basics = await getMemorialBasics(siteContext.site.id)
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: siteContext.site.name,
    slug: siteContext.site.slug,
  })

  if (!token) {
    return (
      <div className="container mx-auto flex max-w-lg flex-1 items-center justify-center px-4 py-16">
        <Card className="w-full border-gold/25">
          <CardHeader>
            <CardTitle className="font-serif text-2xl text-primary">
              Family invitation incomplete
            </CardTitle>
            <CardDescription>
              Ask the family administrator of {memorialName}&apos;s memorial to share the full invite link again.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/">Return to memorial</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const returnTo = `/join-family?token=${encodeURIComponent(token)}`
    return (
      <div className="container mx-auto flex max-w-lg flex-1 items-center justify-center px-4 py-16">
        <Card className="w-full border-gold/25 text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <Users className="h-6 w-6" />
            </div>
            <CardTitle className="font-serif text-2xl text-primary">
              You&apos;re invited to the family circle
            </CardTitle>
            <CardDescription>
              Sign in or create a free account in seconds to view family-only memories and share tributes directly on{" "}
              <span className="font-medium text-foreground">{memorialName}&apos;s</span> memorial.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="lg" className="w-full bg-primary hover:bg-primary/90">
              <Link href={`/auth/login?redirect=${encodeURIComponent(returnTo)}`}>
                Continue to Sign In
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const redeemed = await redeemFamilyInviteAction({
    siteId: siteContext.site.id,
    token,
  })

  return (
    <div className="container mx-auto flex max-w-lg flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full border-gold/25 text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          </div>
          <CardTitle className="font-serif text-2xl text-primary">
            {redeemed.ok ? "Welcome to the family circle" : "Invitation could not be accepted"}
          </CardTitle>
          <CardDescription>
            {redeemed.ok
              ? `You now have family access on ${memorialName}'s memorial. Your photos and tributes will publish directly without waiting in moderation.`
              : redeemed.error}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/">Visit Memorial</Link>
          </Button>
          {redeemed.ok ? (
            <Button asChild variant="outline">
              <Link href="/contribute">Share a Memory</Link>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
