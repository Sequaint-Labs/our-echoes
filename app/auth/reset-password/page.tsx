"use client"

import { useState, useTransition, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup, Field, FieldLabel, FieldError } from "@/components/ui/field"
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { Spinner } from "@/components/ui/spinner"
import { KeyRound, CheckCircle, ArrowLeft } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { getAuthSiteOrigin, getEmailAuthCallbackUrl, isCustomDomainAuthOrigin } from "@/lib/site-url"

function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const initialEmail = searchParams.get("email") || ""
  
  const [email, setEmail] = useState(initialEmail)
  const [sent, setSent] = useState(false)
  const [fieldError, setFieldError] = useState("")
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFieldError("")

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError("Please enter a valid email address.")
      return
    }

    startTransition(async () => {
      const supabase = createClient()
      const siteOrigin = getAuthSiteOrigin()
      const resetRedirectTo = isCustomDomainAuthOrigin(siteOrigin)
        ? getEmailAuthCallbackUrl(siteOrigin, "/auth/update-password")
        : `${siteOrigin}/auth/update-password`

      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: resetRedirectTo,
      })

      if (error) {
        setFieldError(error.message)
        return
      }

      setSent(true)
    })
  }

  if (sent) {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-hydrangea-light/50 flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-hydrangea-dark" />
          </div>
          <CardTitle className="text-2xl text-primary">Check Your Email</CardTitle>
          <CardDescription className="text-base mt-2">
            We&apos;ve sent a password reset link to
          </CardDescription>
          <p className="font-medium text-foreground mt-1">{email}</p>
          <LeafDivider className="py-3" />
        </CardHeader>

        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            Click the link in your email to set a new password.
          </p>
          <p className="text-xs text-muted-foreground">
            If you don&apos;t see it, check your spam folder.
          </p>
        </CardContent>

        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <Link 
            href="/auth/login"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Back to sign in
          </Link>
        </CardFooter>
      </Card>
    )
  }

  return (
    <Card className="border-gold/20 shadow-lg">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-muted flex items-center justify-center">
          <KeyRound className="w-7 h-7 text-muted-foreground" />
        </div>
        <CardTitle className="text-2xl text-primary">Reset Password</CardTitle>
        <CardDescription>
          Enter your email to receive a password reset link
        </CardDescription>
        <LeafDivider className="py-2" />
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email Address</FieldLabel>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                autoComplete="email"
                autoFocus={!initialEmail}
                onChange={(e) => { setEmail(e.target.value); setFieldError("") }}
                className="bg-background"
              />
              {fieldError && <FieldError>{fieldError}</FieldError>}
            </Field>
            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90"
              disabled={isPending}
            >
              {isPending ? <Spinner className="mr-2" /> : null}
              {isPending ? "Sending…" : "Send Reset Link"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
      <GoldFlourish />
      <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
        <Link 
          href="/auth/login"
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-3 h-3" />
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <Card className="border-gold/20 shadow-lg">
        <CardContent className="flex items-center justify-center py-16">
          <Spinner />
        </CardContent>
      </Card>
    }>
      <ResetPasswordForm />
    </Suspense>
  )
}
