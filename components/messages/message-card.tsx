"use client"

import { useState } from "react"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { GoldFlourish } from "@/components/gold-flourish"
import { MessageSquare, ChevronDown, ChevronUp, Heart, Link2 } from "lucide-react"
import { CommentSection } from "@/components/comments/comment-section"
import { HeartButton } from "@/components/hearts/heart-button"
import type { HeartData } from "@/app/actions/hearts"
import { toast } from "sonner"
import { getAuthorDisplayName, isDeletedAuthor } from "@/lib/users/display-name"

// Convert URLs in text to clickable links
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
          className="text-hydrangea-dark hover:underline break-all"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      )
    }
    return part
  })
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
  const displayContent = expanded || !isLongContent 
    ? message.content 
    : message.content.slice(0, 400) + "..."

  const handleCopyMessageLink = async () => {
    const url = `${window.location.origin}/messages#${message.id}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Message link copied")
    } catch {
      toast.error("Could not copy link")
    }
  }

  return (
    <Card id={message.id} className="scroll-mt-24 border-gold/20 hover:shadow-lg transition-shadow overflow-hidden w-full max-w-full">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <h3 className="text-xl font-semibold text-primary break-words min-w-0">
            {message.title}
          </h3>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopyMessageLink}
              className="h-7 w-7 text-muted-foreground/70 hover:text-primary"
              aria-label="Copy link to this message"
              title="Copy link to this message"
            >
              <Link2 className="h-3.5 w-3.5" />
            </Button>
            {message.visibility === "family_only" && (
              <span className="bg-hydrangea-dark/80 text-white text-xs px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                <Heart className="w-3 h-3" />
                Family
              </span>
            )}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          by{" "}
          <span className={isDeletedAuthor(message.profiles) ? "italic text-muted-foreground" : undefined}>
            {getAuthorDisplayName(message.profiles)}
          </span>{" "}
          &bull;{" "}
          {new Date(message.created_at).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric"
          })}
        </p>
      </CardHeader>
      <GoldFlourish className="mx-4" />
      <CardContent className="pt-4 overflow-hidden">
        <div className="prose prose-sm max-w-none text-muted-foreground overflow-hidden">
          <p className="whitespace-pre-wrap break-words overflow-wrap-anywhere">{linkifyText(displayContent)}</p>
        </div>
        {isLongContent && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="mt-2 text-primary hover:text-primary/80"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-4 h-4 mr-1" />
                Show Less
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4 mr-1" />
                Read More
              </>
            )}
          </Button>
        )}
      </CardContent>
      <CardFooter className="flex flex-col gap-4 pt-0">
        <div className="flex items-center gap-4 w-full">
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
            className="text-muted-foreground hover:text-primary"
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            {showComments ? "Hide Comments" : "View Comments"} ({commentCount})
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
