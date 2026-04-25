import Link from "next/link"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { LeafDivider } from "@/components/gold-flourish"
import { AlertCircle } from "lucide-react"

interface Props {
  searchParams: Promise<{ reason?: string }>
}

export default async function AuthErrorPage({ searchParams }: Props) {
  const { reason } = await searchParams

  const isExpired =
    reason?.toLowerCase().includes("expired") ||
    reason?.toLowerCase().includes("otp")

  return (
    <Card className="border-gold/20 shadow-lg text-center">
      <CardHeader>
        <div className="mx-auto w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-destructive" />
        </div>
        <CardTitle className="text-2xl text-primary">Authentication Error</CardTitle>
        <CardDescription className="text-base">
          Something went wrong during sign in
        </CardDescription>
        <LeafDivider className="py-2" />
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-muted-foreground">
          {isExpired
            ? "The sign-in link has expired or been used already. Please request a new code."
            : "The link may have expired or been used already. Please try signing in again."}
        </p>
      </CardContent>
      <CardFooter className="flex flex-col gap-3">
        <Button asChild className="w-full bg-primary hover:bg-primary/90">
          <Link href="/auth/login">Try Again</Link>
        </Button>
        <Link href="/" className="text-sm text-muted-foreground hover:text-primary transition-colors">
          Return to Memorial
        </Link>
      </CardFooter>
    </Card>
  )
}
