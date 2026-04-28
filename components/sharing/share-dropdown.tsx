"use client"

import { useCallback, useEffect, useState } from "react"
import { Share2, Link, Mail, MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.879v-6.988h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.989C18.343 21.129 22 16.99 22 12z" />
    </svg>
  )
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  )
}

interface ShareDropdownProps {
  url: string
  title: string
  description?: string
  variant?: "ghost" | "outline"
  iconClassName?: string
  buttonClassName?: string
  /** Resolve url from window.location.origin at click time (avoids hydration mismatch) */
  useCurrentOrigin?: boolean
}

export function ShareDropdown({
  url,
  title,
  description,
  variant = "ghost",
  iconClassName = "h-4 w-4",
  buttonClassName,
  useCurrentOrigin,
}: ShareDropdownProps) {
  const [canNativeShare, setCanNativeShare] = useState(false)

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && !!navigator.share)
  }, [])

  const resolveUrl = useCallback(
    () => (useCurrentOrigin ? window.location.origin : url),
    [url, useCurrentOrigin],
  )

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(resolveUrl())
      toast.success("Link copied")
    } catch {
      toast.error("Could not copy link")
    }
  }, [resolveUrl])

  const handleNativeShare = useCallback(async () => {
    try {
      await navigator.share({ title, text: description, url: resolveUrl() })
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== "AbortError") {
        toast.error("Could not share")
      }
    }
  }, [resolveUrl, title, description])

  const openWindow = (href: string) => {
    window.open(href, "_blank", "noopener,noreferrer,width=600,height=500")
  }

  const getEncoded = useCallback(() => {
    const resolved = resolveUrl()
    return {
      url: encodeURIComponent(resolved),
      title: encodeURIComponent(title),
      description: encodeURIComponent(description || title),
    }
  }, [resolveUrl, title, description])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size="icon"
          className={buttonClassName}
          aria-label="Share"
          title="Share"
        >
          <Share2 className={iconClassName} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {canNativeShare && (
          <>
            <DropdownMenuItem onClick={handleNativeShare}>
              <Share2 className="mr-2 h-4 w-4" />
              Share…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={handleCopyLink}>
          <Link className="mr-2 h-4 w-4" />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            const e = getEncoded()
            openWindow(`https://wa.me/?text=${e.title}%20${e.url}`)
          }}
        >
          <MessageCircle className="mr-2 h-4 w-4" />
          WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            const e = getEncoded()
            openWindow(
              `https://www.facebook.com/sharer/sharer.php?u=${e.url}`
            )
          }}
        >
          <FacebookIcon className="mr-2 h-4 w-4" />
          Facebook
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            const e = getEncoded()
            openWindow(
              `https://twitter.com/intent/tweet?text=${e.title}&url=${e.url}`
            )
          }}
        >
          <XIcon className="mr-2 h-4 w-4" />
          X / Twitter
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            const e = getEncoded()
            window.location.href = `mailto:?subject=${e.title}&body=${e.description}%0A%0A${e.url}`
          }}
        >
          <Mail className="mr-2 h-4 w-4" />
          Email
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
