import { redirect } from "next/navigation"

// Sign-up is now handled through the unified login flow with OTP
export default function SignUpPage() {
  redirect("/auth/login")
}
