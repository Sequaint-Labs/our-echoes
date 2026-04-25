"use client"

import { useState, useTransition, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup, Field, FieldLabel, FieldError } from "@/components/ui/field"
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { Spinner } from "@/components/ui/spinner"
import { KeyRound, CheckCircle, Eye, EyeOff, AlertCircle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

type Status = "loading" | "ready" | "success" | "error"

export default function UpdatePasswordPage() {
  const router = useRouter()
  const [status, setStatus] = useState<Status>("loading")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [fieldError, setFieldError] = useState("")
  const [isPending, startTransition] = useTransition()

  // Check if we have a valid session from the reset link
  useEffect(() => {
    const checkSession = async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      
      if (session) {
        setStatus("ready")
      } else {
        // Try to handle the hash fragment if present
        const { data, error } = await supabase.auth.getSession()
        if (error || !data.session) {
          setStatus("error")
        } else {
          setStatus("ready")
        }
      }
    }
    
    checkSession()
  }, [])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFieldError("")

    if (!password) {
      setFieldError("Password is required.")
      return
    }

    if (password.length < 8) {
      setFieldError("Password must be at least 8 characters.")
      return
    }

    if (password !== confirmPassword) {
      setFieldError("Passwords do not match.")
      return
    }

    startTransition(async () => {
      const supabase = createClient()
      
      const { error } = await supabase.auth.updateUser({
        password,
      })

      if (error) {
        setFieldError(error.message)
        return
      }

      setStatus("success")
    })
  }

  if (status === "loading") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardContent className="flex items-center justify-center py-16">
          <Spinner />
        </CardContent>
      </Card>
    )
  }

  if (status === "error") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-destructive" />
          </div>
          <CardTitle className="text-2xl text-primary">Link Expired</CardTitle>
          <CardDescription className="text-base mt-2">
            This password reset link has expired or is invalid.
          </CardDescription>
          <LeafDivider className="py-3" />
        </CardHeader>

        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            Please request a new password reset link.
          </p>
        </CardContent>

        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <Link 
            href="/auth/reset-password"
            className="text-primary hover:text-primary/80 transition-colors font-medium"
          >
            Request new reset link
          </Link>
          <Link 
            href="/auth/login"
            className="text-muted-foreground hover:text-primary transition-colors"
          >
            Back to sign in
          </Link>
        </CardFooter>
      </Card>
    )
  }

  if (status === "success") {
    return (
      <Card className="border-gold/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full bg-hydrangea-light/50 flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-hydrangea-dark" />
          </div>
          <CardTitle className="text-2xl text-primary">Password Updated</CardTitle>
          <CardDescription className="text-base mt-2">
            Your password has been successfully changed.
          </CardDescription>
          <LeafDivider className="py-3" />
        </CardHeader>

        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            You can now sign in with your new password.
          </p>
        </CardContent>

        <GoldFlourish />
        <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
          <Button
            onClick={() => router.push("/")}
            className="w-full bg-primary hover:bg-primary/90"
          >
            Continue to Memorial
          </Button>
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
        <CardTitle className="text-2xl text-primary">Set New Password</CardTitle>
        <CardDescription>
          Choose a strong password for your account
        </CardDescription>
        <LeafDivider className="py-2" />
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="password">New Password</FieldLabel>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 8 characters"
                  value={password}
                  autoFocus
                  onChange={(e) => { setPassword(e.target.value); setFieldError("") }}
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
            </Field>
            <Field>
              <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
              <Input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                placeholder="Enter password again"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setFieldError("") }}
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
              {isPending ? "Updating…" : "Update Password"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
      <GoldFlourish />
      <CardFooter className="flex flex-col gap-2 text-center text-sm pt-4">
        <p className="text-xs text-muted-foreground">
          Password must be at least 8 characters
        </p>
      </CardFooter>
    </Card>
  )
}
