"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { formatClientError } from "@/lib/format-client-error"
import { moderationStatusForUser } from "@/lib/contribution-status"
import { toggleHeart, getMultipleHeartData, type HeartData } from "@/app/actions/hearts"
import { Heart } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { User } from "@supabase/supabase-js"
import { getAuthorDisplayName, isDeletedAuthor } from "@/lib/users/display-name"
import { ensureContributorMembership } from "@/app/actions/ensure-contributor"
import { screenSubmittedContributionAction } from "@/app/actions/reports"

interface Comment {
  id: string
  user_id: string | null
  comment_text: string
  created_at: string
  profiles: { full_name: string | null } | null
}

type RawComment = Omit<Comment, "profiles"> & {
  profiles: { full_name: string | null } | { full_name: string | null }[] | null
}

function normalizeComment(row: RawComment): Comment {
  const rawProfile = row.profiles
  const profile = Array.isArray(rawProfile) ? rawProfile[0] || null : rawProfile

  return {
    ...row,
    profiles: profile ? { full_name: profile.full_name } : null,
  }
}

interface CommentSectionProps {
  contentType: "media" | "message"
  contentId: string
  variant?: "light" | "dark"
}

export function CommentSection({ contentType, contentId, variant = "light" }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([])
  const [newComment, setNewComment] = useState("")
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editingCommentText, setEditingCommentText] = useState("")
  const [savingEdit, setSavingEdit] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [supabase] = useState(() => createClient())
  const [heartData, setHeartData] = useState<Record<string, HeartData>>({})
  const [togglingHeart, setTogglingHeart] = useState<string | null>(null)
  const [resolvedSiteId, setResolvedSiteId] = useState<string | null>(null)

  useEffect(() => {
    const fetchData = async () => {
      // Get user
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)

      const sourceTable = contentType === "media" ? "media" : "messages"
      const { data: contentRow } = await supabase
        .from(sourceTable)
        .select("site_id")
        .eq("id", contentId)
        .maybeSingle()

      const siteId = contentRow?.site_id ?? null
      setResolvedSiteId(siteId)

      // Get comments
      let commentsQuery = supabase
        .from("comments")
        .select(`
          id,
          user_id,
          comment_text,
          created_at,
          profiles(full_name)
        `)
        .eq("content_type", contentType)
        .eq("content_id", contentId)
        .eq("status", "approved")
        .order("created_at", { ascending: true })

      if (siteId) {
        commentsQuery = commentsQuery.eq("site_id", siteId)
      }

      const { data } = await commentsQuery

      const commentsList = ((data || []) as RawComment[]).map(normalizeComment)
      setComments(commentsList)
      
      // Fetch heart data for comments
      if (commentsList.length > 0) {
        const commentIds = commentsList.map((c) => c.id)
        const hearts = await getMultipleHeartData("comment", commentIds)
        setHeartData(hearts)
      }
      
      setLoading(false)
    }

    fetchData()
  }, [contentType, contentId, supabase])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!user) {
      toast.error("Please sign in to comment")
      return
    }

    if (!newComment.trim()) {
      toast.error("Please enter a comment")
      return
    }

    setSubmitting(true)

    if (resolvedSiteId) {
      const membershipResult = await ensureContributorMembership(user.id, resolvedSiteId)
      if (!membershipResult.ok) {
        toast.error(membershipResult.error)
        setSubmitting(false)
        return
      }
    }

    const status = await moderationStatusForUser(supabase, user.id, resolvedSiteId)

    const insertPayload: Record<string, unknown> = {
      content_type: contentType,
      content_id: contentId,
      comment_text: newComment.trim(),
      user_id: user.id,
      status,
    }
    if (resolvedSiteId) {
      insertPayload.site_id = resolvedSiteId
    }

    const { data: row, error } = await supabase
      .from("comments")
      .insert(insertPayload)
      .select(`
        id,
        user_id,
        comment_text,
        created_at,
        profiles(full_name)
      `)
      .single()

    if (error) {
      toast.error(formatClientError(error))
      setSubmitting(false)
      return
    }

    if (resolvedSiteId) {
      ensureContributorMembership(user.id, resolvedSiteId).catch(() => {})
    }

    let shieldQuarantined = false
    if (row?.id) {
      try {
        const screenRes = await screenSubmittedContributionAction({
          siteId: resolvedSiteId,
          contentType: "comment",
          contentId: row.id,
          text: newComment.trim(),
          pageUrl: typeof window !== "undefined" ? window.location.href : null,
        })
        shieldQuarantined = Boolean(screenRes?.quarantined)
      } catch {
        // Non-fatal fallback
      }
    }

    if (shieldQuarantined) {
      toast.success("Comment submitted for approval")
    } else if (status === "approved" && row) {
      const comment = normalizeComment(row as RawComment)
      setComments((prev) => [...prev, comment])
      toast.success("Comment posted")
      
      // Notify content owner about the new comment
      try {
        await fetch("/api/notifications/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "new_comment",
            contentType,
            contentId,
            commenterId: user.id,
            commentText: newComment.trim(),
          }),
        })
      } catch (error) {
        console.error("Failed to send comment notification:", error)
      }
    } else {
      toast.success("Comment submitted for approval")
    }
    setNewComment("")
    setSubmitting(false)
  }

  const startEditingComment = (comment: Comment) => {
    setEditingCommentId(comment.id)
    setEditingCommentText(comment.comment_text)
  }

  const cancelEditingComment = () => {
    setEditingCommentId(null)
    setEditingCommentText("")
  }

  const handleEditSave = async (comment: Comment) => {
    if (!user || user.id !== comment.user_id) return
    if (!editingCommentText.trim()) {
      toast.error("Please enter a comment")
      return
    }

    setSavingEdit(true)
    const status = await moderationStatusForUser(supabase, user.id, resolvedSiteId)

    const { error } = await supabase
      .from("comments")
      .update({
        comment_text: editingCommentText.trim(),
        status,
      })
      .eq("id", comment.id)
      .eq("user_id", user.id)

    if (error) {
      toast.error(formatClientError(error))
      setSavingEdit(false)
      return
    }

    if (status === "approved") {
      setComments((prev) =>
        prev.map((item) =>
          item.id === comment.id
            ? { ...item, comment_text: editingCommentText.trim() }
            : item
        )
      )
      toast.success("Comment updated")
    } else {
      setComments((prev) => prev.filter((item) => item.id !== comment.id))
      toast.success("Comment updated and resubmitted for approval")
    }

    cancelEditingComment()
    setSavingEdit(false)
  }

  const handleToggleHeart = async (commentId: string) => {
    if (!user) {
      toast.error("Please sign in to heart comments")
      return
    }
    
    setTogglingHeart(commentId)
    
    // Optimistic update
    setHeartData((prev) => {
      const current = prev[commentId] || { count: 0, hasHearted: false, users: [] }
      return {
        ...prev,
        [commentId]: {
          ...current,
          hasHearted: !current.hasHearted,
          count: current.hasHearted ? current.count - 1 : current.count + 1,
        },
      }
    })
    
    const result = await toggleHeart("comment", commentId)
    
    if (!result.success) {
      // Revert on error
      setHeartData((prev) => {
        const current = prev[commentId] || { count: 0, hasHearted: false, users: [] }
        return {
          ...prev,
          [commentId]: {
            ...current,
            hasHearted: !current.hasHearted,
            count: current.hasHearted ? current.count - 1 : current.count + 1,
          },
        }
      })
      toast.error(result.error || "Failed to update heart")
    } else {
      // Refresh heart data to get updated users list
      const hearts = await getMultipleHeartData("comment", [commentId])
      setHeartData((prev) => ({ ...prev, ...hearts }))
    }
    
    setTogglingHeart(null)
  }

  const isDark = variant === "dark"

  return (
    <div className={cn("space-y-4", isDark && "text-white")}>
      {/* Comments list */}
      {loading ? (
        <div className="flex justify-center py-4">
          <Spinner className={isDark ? "text-white" : ""} />
        </div>
      ) : comments.length > 0 ? (
        <div className="space-y-3">
          {comments.map((comment) => (
            <div 
              key={comment.id} 
              className={cn(
                "p-3 rounded-lg",
                isDark ? "bg-white/10" : "bg-secondary/50"
              )}
            >
              {editingCommentId === comment.id ? (
                <div className="space-y-2">
                  <Textarea
                    value={editingCommentText}
                    onChange={(e) => setEditingCommentText(e.target.value)}
                    className={cn(
                      "min-h-[70px] resize-none text-sm",
                      isDark && "bg-white/10 border-white/20 text-white placeholder:text-white/50"
                    )}
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingEdit}
                      onClick={() => { void handleEditSave(comment) }}
                      className={isDark ? "bg-white text-black hover:bg-white/90" : ""}
                    >
                      {savingEdit ? <Spinner className="w-4 h-4" /> : "Save"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingEdit}
                      onClick={cancelEditingComment}
                      className={isDark ? "border-white/20 text-white hover:bg-white/10" : ""}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <p className={cn(
                  "text-sm",
                  isDark ? "text-white" : "text-foreground"
                )}>
                  {comment.comment_text}
                </p>
              )}
              <p className={cn(
                "text-xs mt-1",
                isDark ? "text-white/60" : "text-muted-foreground"
              )}>
                <span className={isDeletedAuthor(comment.profiles) ? "italic" : undefined}>
                  {getAuthorDisplayName(comment.profiles)}
                </span>{" "}
                &bull;{" "}
                {new Date(comment.created_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric"
                })}
              </p>
              <div className="mt-2 flex items-center gap-3">
                {/* Heart button for comment */}
                {(() => {
                  const commentHearts = heartData[comment.id] || { count: 0, hasHearted: false, users: [] }
                  return (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleHeart(comment.id)}
                        disabled={togglingHeart === comment.id}
                        className={cn(
                          "h-6 px-1.5 gap-1 transition-colors",
                          commentHearts.hasHearted
                            ? "text-red-500 hover:text-red-600 hover:bg-red-50"
                            : isDark 
                              ? "text-white/60 hover:text-red-400 hover:bg-white/10"
                              : "text-muted-foreground hover:text-red-500 hover:bg-red-50"
                        )}
                      >
                        <Heart
                          className={cn(
                            "w-3.5 h-3.5",
                            commentHearts.hasHearted && "fill-current",
                            togglingHeart === comment.id && "animate-pulse"
                          )}
                        />
                        {commentHearts.count > 0 && (
                          <span className="text-xs">{commentHearts.count}</span>
                        )}
                      </Button>
                      {commentHearts.count > 0 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn(
                                "min-h-5 px-1 text-10",
                                isDark ? "text-white/50 hover:text-white/80 hover:bg-white/10" : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              Who?
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-40 p-2" align="start">
                            <ul className="space-y-0.5 max-h-24 overflow-y-auto">
                              {commentHearts.users.map((u) => (
                                <li key={u.id} className="text-xs">
                                  {u.full_name}
                                </li>
                              ))}
                            </ul>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                  )
                })()}
                
                {user?.id === comment.user_id && editingCommentId !== comment.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => startEditingComment(comment)}
                    className={cn(
                      "h-auto px-0 text-xs underline underline-offset-2 hover:bg-transparent",
                      isDark ? "text-white/80 hover:text-white" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Edit
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className={cn(
          "text-sm text-center py-2",
          isDark ? "text-white/60" : "text-muted-foreground"
        )}>
          No comments yet. Be the first to share your thoughts.
        </p>
      )}

      {/* Add comment form */}
      {user ? (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Add a comment..."
            className={cn(
              "flex-1 min-h-[60px] resize-none text-sm",
              isDark && "bg-white/10 border-white/20 text-white placeholder:text-white/50"
            )}
          />
          <Button 
            type="submit" 
            size="sm"
            disabled={submitting}
            className={isDark ? "bg-white text-black hover:bg-white/90" : ""}
          >
            {submitting ? <Spinner className="w-4 h-4" /> : "Post"}
          </Button>
        </form>
      ) : (
        <p className={cn(
          "text-sm text-center",
          isDark ? "text-white/60" : "text-muted-foreground"
        )}>
          <a href="/auth/login" className={cn(
            "underline",
            isDark ? "text-white hover:text-white/80" : "text-primary hover:text-primary/80"
          )}>
            Sign in
          </a>{" "}
          to leave a comment
        </p>
      )}
    </div>
  )
}
