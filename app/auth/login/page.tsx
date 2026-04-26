"use client"

import { useState, useTransition, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup, Field, FieldLabel, FieldError } from "@/components/ui/field"
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { Spinner } from "@/components/ui/spinner"
import { Mail, CheckCircle, ArrowLeft, KeyRound, Eye, EyeOff } from "lucide-react"
import { checkEmailRegistered } from "@/app/auth/actions"
import { createClient } from "@/lib/supabase/client"
import { getAuthSiteOrigin, getEmailAuthCallbackUrl, normalizePostAuthPath } from "@/lib/site-url"

type Step = "email" | "name" | "sent" | "password"
const POST_AUTH_REDIRECT_COOKIE = "ourechoes_post_auth_next"

function setPostAuthRedirectCookie(path: string) {
  if (typeof document === "undefined") return
  const safePath = normalizePostAuthPath(path)
  document.cookie = `${POST_AUTH_REDIRECT_COOKIE}=${encodeURIComponent(safePath)}; Path=/; Max-Age=900; SameSite=Lax`
}

async function logPublicAuthEvent(
  action: "user_signup" | "user_signup_failed" | "user_login_failed",
  payload: { email?: string; reason?: string; stage?: string; metadata?: Record<string, unknown> } = {},
) {
  try {
    await fetch("/api/activity/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
    })
  } catch (error) {
    console.error("[Auth] Failed to write activity log:", error)
  }
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = normalizePostAuthPath(searchParams.get("redirect"))

  const [step, setStep] = useState<Step>("email")
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; fullName?: string; password?: string }>({})
  const [isPending, startTransition] = useTransition()

  // ── Step 1: email submission ──────────────────────────────────────────────
  function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFieldErrors({})

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail) {
      setFieldErrors({ email: "Email is required." })
      return
    }

    startTransition(async () => {
      const lookup = await checkEmailRegistered(trimmedEmail)
      if (!lookup.ok) {
        void logPublicAuthEvent("user_login_failed", {
          email: trimmedEmail,
          reason: lookup.error,
          stage: "email_lookup",
        })
        setFieldErrors({ email: lookup.error })
        return
      }

      if (!lookup.registered) {
        setStep("name")
        return
      }

      // Magic link must start in the browser so PKCE verifier is stored in cookies
      // (Server Action + server Supabase client breaks exchangeCodeForSession).
      const supabase = createClient()
      setPostAuthRedirectCookie(redirectTo)
      const emailRedirectTo = getEmailAuthCallbackUrl(getAuthSiteOrigin(), "/")
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: false,
          emailRedirectTo,
        },
      })

      if (error) {
        void logPublicAuthEvent("user_login_failed", {
          email: trimmedEmail,
          reason: error.message,
          stage: "otp_send",
        })
        setFieldErrors({ email: error.message })
        return
      }

      setStep("sent")
    })
  }

  // ── Step 2: name submission (new users only) ──────────────────────────────
  function handleNameSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFieldErrors({})

    if (!fullName.trim()) {
      setFieldErrors({ fullName: "Please enter your name so we know who you are." })
      return
    }

    startTransition(async () => {
      const trimmedEmail = email.trim().toLowerCase()
      const supabase = createClient()
      setPostAuthRedirectCookie(redirectTo)
      const emailRedirectTo = getEmailAuthCallbackUrl(getAuthSiteOrigin(), "/")
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo,
          data: { full_name: fullName.trim() },
        },
      })

      if (error) {
        void logPublicAuthEvent("user_signup_failed", {
          email: trimmedEmail,
          reason: error.message,
          stage: "signup_magiclink_send",
        })
        setFieldErrors({ fullName: error.message })
        return
      }

      void logPublicAuthEvent("user_signup", {
        email: trimmedEmail,
        stage: "signup_magiclink_sent",
      })
      setStep("sent")
    })
  }

  // ── Step 3: password submission ────────────────────────────────────────────
  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFieldErrors({})

    if (!password) {
      setFieldErrors({ password: "Password is required." })
      return
    }

    startTransition(async () => {
      const trimmedEmail = email.trim().toLowerCase()
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      })

      if (error) {
        void logPublicAuthEvent("user_login_failed", {
          email: trimmedEmail,
          reason: error.message,
          stage: "password_signin",
        })
        if (error.message.toLowerCase().includes("invalid login credentials")) {
          setFieldErrors({ password: "Invalid password. Try again or use the magic link." })
        } else {
          setFieldErrors({ password: error.message })
        }
        return
      }

      router.push(redirectTo)
      router.refresh()
    })
  }

  // ── Step: magic link sent (returning users) ───────────────────────────────
  if (step === "sent") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-hydrangea-light/50 flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-hydrangea-dark" />
          </div>
          <CardTitle className="text-2xl text-primary">Check Your Email</CardTitle>
          <CardDescription className="text-base mt-2">
            We&apos;ve sent a sign-in link to
          </CardDescription>
          <p className="font-medium text-foreground mt-1">{email}</p>
          <LeafDivider className="py-3" />
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="text-center space-y-1">
            <p className="text-sm text-muted-foreground">
              Click the link in your email to sign in. You can close this tab.
            </p>
            <p className="text-xs text-muted-foreground">
              If you don&apos;t see it, check your spam folder.
            </p>
          </div>

          <div className="relative my-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-card px-2 text-xs uppercase tracking-wider text-muted-foreground">
                Or sign in with password
              </span>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setFieldErrors({}) }}
                    className="bg-background pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && <FieldError>{fieldErrors.password}</FieldError>}
              </Field>
              <Button
                type="submit"
                variant="outline"
                className="w-full"
                disabled={isPending}
              >
                {isPending ? <Spinner className="mr-2" /> : <KeyRound className="w-4 h-4 mr-2" />}
                {isPending ? "Signing in…" : "Sign in with password"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>

        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <Link
            href={`/auth/reset-password?email=${encodeURIComponent(email)}`}
            className="text-muted-foreground hover:text-primary transition-colors"
          >
            Forgot password?
          </Link>
          <button
            type="button"
            onClick={() => { setStep("email"); setFieldErrors({}) }}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Use a different email
          </button>
          <Link href="/" className="text-muted-foreground hover:text-primary transition-colors">
            Return to Memorial
          </Link>
        </CardFooter>
      </Card>
    )
  }

  // ── Step: password (if user has one) ──────────────────────────────────────
  if (step === "password") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-muted flex items-center justify-center">
            <KeyRound className="w-7 h-7 text-muted-foreground" />
          </div>
          <CardTitle className="text-2xl text-primary">Enter Password</CardTitle>
          <CardDescription>
            Sign in with your password for
          </CardDescription>
          <p className="font-medium text-foreground mt-1">{email}</p>
          <LeafDivider className="py-2" />
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    autoFocus
                    onChange={(e) => { setPassword(e.target.value); setFieldErrors({}) }}
                    className="bg-background pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && <FieldError>{fieldErrors.password}</FieldError>}
              </Field>
              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary/90"
                disabled={isPending}
              >
                {isPending ? <Spinner className="mr-2" /> : null}
                {isPending ? "Signing in…" : "Sign In"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <Link 
            href={`/auth/reset-password?email=${encodeURIComponent(email)}`}
            className="text-muted-foreground hover:text-primary transition-colors"
          >
            Forgot password?
          </Link>
          <button
            type="button"
            onClick={() => { setStep("sent"); setFieldErrors({}) }}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <Mail className="w-3 h-3" />
            Use magic link instead
          </button>
          <button
            type="button"
            onClick={() => { setStep("email"); setFieldErrors({}) }}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Use a different email
          </button>
        </CardFooter>
      </Card>
    )
  }

  // ── Step: name (new users only) ───────────────────────────────────────────
  if (step === "name") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl text-primary">Welcome</CardTitle>
          <CardDescription>
            It looks like you&apos;re new here. What&apos;s your name?
          </CardDescription>
          <LeafDivider className="py-2" />
        </CardHeader>
        <CardContent>
          <form onSubmit={handleNameSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="fullName">Your Name</FieldLabel>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Your full name"
                  value={fullName}
                  autoFocus
                  onChange={(e) => { setFullName(e.target.value); setFieldErrors({}) }}
                  className="bg-background"
                />
                {fieldErrors.fullName && <FieldError>{fieldErrors.fullName}</FieldError>}
                <p className="text-xs text-muted-foreground mt-1">
                  This helps the family know who shared memories
                </p>
              </Field>
              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary/90"
                disabled={isPending}
              >
                {isPending ? <Spinner className="mr-2" /> : null}
                {isPending ? "Creating account…" : "Continue"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <button
            type="button"
            onClick={() => { setStep("email"); setFieldErrors({}) }}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Use a different email
          </button>
        </CardFooter>
      </Card>
    )
  }

  // ── Step: email ───────────────────────────────────────────────────────────
  return (
    <Card className="border-gold/20 shadow-lg">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-muted flex items-center justify-center">
          <Mail className="w-7 h-7 text-muted-foreground" />
        </div>
        <CardTitle className="text-2xl text-primary">Welcome</CardTitle>
        <CardDescription>
          Sign in to continue to your memorial setup
        </CardDescription>
        <LeafDivider className="py-2" />
      </CardHeader>
      <CardContent>
        <form onSubmit={handleEmailSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email Address</FieldLabel>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                autoComplete="email"
                autoFocus
                onChange={(e) => { setEmail(e.target.value); setFieldErrors({}) }}
                className="bg-background"
              />
              {fieldErrors.email && <FieldError>{fieldErrors.email}</FieldError>}
            </Field>
            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90"
              disabled={isPending}
            >
              {isPending ? <Spinner className="mr-2" /> : null}
              {isPending ? "Continuing…" : "Continue"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
      <GoldFlourish />
      <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
        <p className="text-muted-foreground text-xs">
          New visitors are signed in instantly &mdash; no password needed
        </p>
        <Link href="/" className="text-muted-foreground hover:text-primary transition-colors">
          Return to Memorial
        </Link>
      </CardFooter>
    </Card>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <Card className="border-gold/20 shadow-lg">
        <CardContent className="flex items-center justify-center py-16">
          <Spinner />
        </CardContent>
      </Card>
    }>
      <LoginForm />
    </Suspense>
  )
}
