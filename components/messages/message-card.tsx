"use client"

import { useState } from "react"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { GoldFlourish } from "@/components/gold-flourish"
import { MessageSquare, ChevronDown, ChevronUp, Heart } from "lucide-react"
import { ShareDropdown } from "@/components/sharing/share-dropdown"
import { CommentSection } from "@/components/comments/comment-section"
import { HeartButton } from "@/components/hearts/heart-button"
import type { HeartData } from "@/app/actions/hearts"
import {
  DELETED_USER_INITIALS,
  getAuthorDisplayName,
  isDeletedAuthor,
} from "@/lib/users/display-name"
import { cn } from "@/lib/utils"

function linkifyText(text: string): React.ReactNode[] {
  const urlRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g
  const parts = text.split(urlRegex)

  return parts.map((part, index) => {
    if (part.match(/^https?:\/\//)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline decoration-gold/60 underline-offset-4 hover:text-primary/80 break-all"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      )
    }
    return part
  })
}

function getMonogram(authorName: string, deleted: boolean): string {
  if (deleted) return DELETED_USER_INITIALS
  const tokens = authorName
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0)
  if (tokens.length === 0) return "M"
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase()
  return `${tokens[0][0] ?? ""}${tokens[tokens.length - 1][0] ?? ""}`.toUpperCase()
}

interface Message {
  id: string
  title: string
  content: string
  visibility: "public" | "family_only"
  created_at: string
  user_id: string | null
  profiles: { full_name: string | null } | null
}

interface MessageCardProps {
  message: Message
  heartData: HeartData
  commentCount: number
}

export function MessageCard({ message, heartData, commentCount }: MessageCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [showComments, setShowComments] = useState(false)

  const isLongContent = message.content.length > 400
  const authorName = getAuthorDisplayName(message.profiles)
  const deletedAuthor = isDeletedAuthor(message.profiles)
  const monogram = getMonogram(authorName, deletedAuthor)

  const messageShareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/messages#${message.id}`
      : `/messages#${message.id}`

  return (
    <Card
      id={message.id}
      className="relative scroll-mt-24 w-full max-w-full overflow-hidden rounded-xl border-gold/25 bg-card shadow-xs transition-[border-color,box-shadow] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gold/40 hover:shadow-[var(--oe-shadow-lift)]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-3 select-none font-serif text-6xl leading-none text-gold/25"
      >
        &ldquo;
      </span>

      <CardHeader className="pb-3 pt-6">
        <div className="flex items-start justify-between gap-3 min-w-0 pr-6">
          <h3 className="font-serif text-2xl font-medium leading-snug text-primary break-words min-w-0">
            {message.title}
          </h3>
          <div className="flex items-center gap-1 shrink-0">
            <ShareDropdown
              url={messageShareUrl}
              title={message.title}
              description={message.content.slice(0, 200)}
              variant="ghost"
              buttonClassName="h-7 w-7 text-muted-foreground/70 hover:text-primary"
              iconClassName="h-3.5 w-3.5"
            />
            {message.visibility === "family_only" && (
              <span className="flex items-center gap-1 rounded-full bg-primary/85 px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground shrink-0">
                <Heart className="h-2.5 w-2.5" />
                Family
              </span>
            )}
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-secondary/70 font-serif text-xs font-semibold tracking-wide text-primary"
          >
            {monogram}
          </div>
          <div className="min-w-0 text-xs sm:text-sm text-muted-foreground">
            <span
              className={cn(
                deletedAuthor ? "italic text-muted-foreground" : "font-medium text-foreground/85",
              )}
            >
              {authorName}
            </span>
            <span className="mx-1.5 text-gold/60">&bull;</span>
            <span>
              {new Date(message.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
      </CardHeader>

      <GoldFlourish className="mx-6 w-auto" />

      <CardContent className="pt-5 pb-3 overflow-hidden">
        <div
          className={cn(
            "relative overflow-hidden text-[15px] sm:text-base leading-relaxed text-foreground/85",
            isLongContent &&
              !expanded &&
              "max-h-48 [mask-image:linear-gradient(to_bottom,black_58%,transparent_100%)]",
          )}
        >
          <p className="whitespace-pre-wrap break-words overflow-wrap-anywhere">
            {linkifyText(message.content)}
          </p>
        </div>

        {isLongContent && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="mt-2 -ml-2 h-8 px-2 text-xs font-medium text-primary hover:bg-secondary/60 hover:text-primary"
          >
            {expanded ? (
              <>
                <ChevronUp className="mr-1 h-3.5 w-3.5" />
                Show less
              </>
            ) : (
              <>
                <ChevronDown className="mr-1 h-3.5 w-3.5" />
                Read full tribute
              </>
            )}
          </Button>
        )}
      </CardContent>

      <CardFooter className="flex flex-col gap-4 pt-1 pb-5">
        <div className="flex w-full items-center gap-3 border-t border-gold/15 pt-3">
          <HeartButton
            contentType="message"
            contentId={message.id}
            initialData={heartData}
            size="sm"
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowComments(!showComments)}
            className="h-8 text-xs text-muted-foreground hover:text-primary"
          >
            <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
            {showComments ? "Hide Comments" : "Comments"} ({commentCount})
          </Button>
        </div>

        {showComments && (
          <div className="w-full border-t border-border pt-4">
            <CommentSection contentType="message" contentId={message.id} />
          </div>
        )}
      </CardFooter>
    </Card>
  )
}
