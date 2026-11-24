"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Check, X, Eye, Clock, EyeOff, Trash2, AlertTriangle } from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"
import { getAuthorDisplayName, isDeletedAuthor } from "@/lib/users/display-name"
import { isShieldQuarantinedItem } from "@/lib/moderation/content-shield.mjs"

export type ModerationDefaultTab = "media" | "messages" | "comments"

type MediaItem = {
  id: string
  media_type: "photo" | "video"
  title: string
  description: string | null
  file_url: string
  thumbnail_url: string | null
  visibility: "public" | "family_only"
  status: "pending" | "approved" | "rejected"
  rejection_reason: string | null
  created_at: string
  profiles: { full_name: string | null; email: string | null } | null
}

type MessageItem = {
  id: string
  title: string
  content: string
  author_name: string | null
  visibility: "public" | "family_only"
  status: "pending" | "approved" | "rejected"
  rejection_reason: string | null
  created_at: string
  profiles: { full_name: string | null; email: string | null } | null
}

type CommentItem = {
  id: string
  comment_text: string
  content_type: string
  status: "pending" | "approved" | "rejected"
  created_at: string
  profiles: { full_name: string | null; email: string | null } | null
}

export interface ModerationQueueProps {
  defaultTab?: ModerationDefaultTab
  title?: string
  description?: string
}

export function ModerationQueue({
  defaultTab = "media",
  title = "Content Moderation",
  description = "Review and approve member submissions",
}: ModerationQueueProps) {
  const [pendingMedia, setPendingMedia] = useState<MediaItem[]>([])
  const [pendingMessages, setPendingMessages] = useState<MessageItem[]>([])
  const [pendingComments, setPendingComments] = useState<CommentItem[]>([])
  const [approvedMedia, setApprovedMedia] = useState<MediaItem[]>([])
  const [approvedMessages, setApprovedMessages] = useState<MessageItem[]>([])
  const [approvedComments, setApprovedComments] = useState<CommentItem[]>([])
  const [rejectedMedia, setRejectedMedia] = useState<MediaItem[]>([])
  const [rejectedMessages, setRejectedMessages] = useState<MessageItem[]>([])
  const [rejectedComments, setRejectedComments] = useState<CommentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedItem, setSelectedItem] = useState<MediaItem | MessageItem | CommentItem | null>(null)
  const [previewSource, setPreviewSource] = useState<"pending" | "published">("pending")
  const [previewOpen, setPreviewOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState("")
  const [actionType, setActionType] = useState<"media" | "message" | "comment">("media")
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState<MediaItem | MessageItem | CommentItem | null>(null)
  const [deleteType, setDeleteType] = useState<"media" | "message" | "comment">("media")
  const [shieldHiddenCount, setShieldHiddenCount] = useState(0)
  const supabase = createClient()

  const sendNotification = async (
    contentType: "media" | "message" | "comment",
    contentId: string,
    newStatus: "approved" | "rejected" | "pending",
    reason?: string | null
  ) => {
    try {
      await fetch("/api/notifications/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "status_change",
          contentType,
          contentId,
          newStatus,
          reason,
        }),
      })
    } catch (error) {
      console.error("Failed to send notification:", error)
    }
  }

  const fetchQueueItems = useCallback(async () => {
    setLoading(true)

    // Scope to the active memorial site so users with cross-site read
    // permissions (e.g. Platform Admins) only moderate the site they're
    // currently viewing. Site id is published to the body via
    // `data-site-id` from the root layout.
    const activeSiteId =
      typeof document !== "undefined"
        ? document.body.dataset.siteId?.trim() || null
        : null

    if (!activeSiteId) {
      setPendingMedia([])
      setApprovedMedia([])
      setRejectedMedia([])
      setPendingMessages([])
      setApprovedMessages([])
      setRejectedMessages([])
      setPendingComments([])
      setApprovedComments([])
      setRejectedComments([])
      setShieldHiddenCount(0)
      setLoading(false)
      return
    }

    const scopedFromMedia = (status: "pending" | "approved" | "rejected") =>
      supabase
        .from("media")
        .select("*, profiles(full_name, email)")
        .eq("site_id", activeSiteId)
        .eq("status", status)
        .order("created_at", { ascending: status === "pending" })

    const scopedFromMessages = (status: "pending" | "approved" | "rejected") =>
      supabase
        .from("messages")
        .select("*, profiles(full_name, email)")
        .eq("site_id", activeSiteId)
        .eq("status", status)
        .order("created_at", { ascending: status === "pending" })

    const scopedFromComments = (status: "pending" | "approved" | "rejected") =>
      supabase
        .from("comments")
        .select("*, profiles(full_name, email)")
        .eq("site_id", activeSiteId)
        .eq("status", status)
        .order("created_at", { ascending: status === "pending" })

    const [
      mediaPendingRes,
      mediaApprovedRes,
      messagesPendingRes,
      messagesApprovedRes,
      commentsPendingRes,
      commentsApprovedRes,
      mediaRejectedRes,
      messagesRejectedRes,
      commentsRejectedRes,
    ] = await Promise.all([
      scopedFromMedia("pending"),
      scopedFromMedia("approved"),
      scopedFromMessages("pending"),
      scopedFromMessages("approved"),
      scopedFromComments("pending"),
      scopedFromComments("approved"),
      scopedFromMedia("rejected"),
      scopedFromMessages("rejected"),
      scopedFromComments("rejected"),
    ])

    const filterShielded = <T,>(rows: T[] | null | undefined): { visible: T[]; hidden: number } => {
      const list = rows ?? []
      const visible = list.filter((row) => !isShieldQuarantinedItem(row))
      return { visible, hidden: list.length - visible.length }
    }

    let hiddenByShield = 0
    if (mediaPendingRes.data) {
      const f = filterShielded(mediaPendingRes.data as MediaItem[])
      setPendingMedia(f.visible)
      hiddenByShield += f.hidden
    }
    if (mediaApprovedRes.data) setApprovedMedia(mediaApprovedRes.data as MediaItem[])
    if (messagesPendingRes.data) {
      const f = filterShielded(messagesPendingRes.data as MessageItem[])
      setPendingMessages(f.visible)
      hiddenByShield += f.hidden
    }
    if (messagesApprovedRes.data) setApprovedMessages(messagesApprovedRes.data)
    if (commentsPendingRes.data) {
      const f = filterShielded(commentsPendingRes.data as CommentItem[])
      setPendingComments(f.visible)
      hiddenByShield += f.hidden
    }
    if (commentsApprovedRes.data) setApprovedComments(commentsApprovedRes.data as CommentItem[])
    if (mediaRejectedRes.data) {
      const f = filterShielded(mediaRejectedRes.data as MediaItem[])
      setRejectedMedia(f.visible)
      hiddenByShield += f.hidden
    }
    if (messagesRejectedRes.data) {
      const f = filterShielded(messagesRejectedRes.data as MessageItem[])
      setRejectedMessages(f.visible)
      hiddenByShield += f.hidden
    }
    if (commentsRejectedRes.data) {
      const f = filterShielded(commentsRejectedRes.data as CommentItem[])
      setRejectedComments(f.visible)
      hiddenByShield += f.hidden
    }
    setShieldHiddenCount(hiddenByShield)

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchQueueItems()
  }, [fetchQueueItems])

  const handleApprove = async (id: string, type: "media" | "message" | "comment") => {
    const table = type === "media" ? "media" : type === "message" ? "messages" : "comments"
    const payload =
      type === "comment"
        ? { status: "approved" as const }
        : { status: "approved" as const, rejection_reason: null }
    const { error } = await supabase.from(table).update(payload).eq("id", id)
    if (error) {
      toast.error(error.message)
      return
    }
    // Send notification email
    sendNotification(type, id, "approved")
    toast.success("Approved")
    fetchQueueItems()
  }

  const handleUnpublish = async (id: string, type: "media" | "message" | "comment") => {
    const table = type === "media" ? "media" : type === "message" ? "messages" : "comments"
    const payload =
      type === "comment"
        ? { status: "pending" as const }
        : { status: "pending" as const, rejection_reason: null }
    const { error } = await supabase.from(table).update(payload).eq("id", id)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success("Unpublished and moved back to pending review.")
    fetchQueueItems()
  }

  const handleMoveToPending = async (id: string, type: "media" | "message" | "comment") => {
    const table = type === "media" ? "media" : type === "message" ? "messages" : "comments"
    const payload = type === "comment" ? { status: "pending" as const } : { status: "pending" as const, rejection_reason: null }
    const { error } = await supabase.from(table).update(payload).eq("id", id)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success("Moved to pending review.")
    fetchQueueItems()
  }

  const openRejectDialog = (item: MediaItem | MessageItem | CommentItem, type: "media" | "message" | "comment") => {
    setSelectedItem(item)
    setActionType(type)
    setRejectDialogOpen(true)
  }

  const handleReject = async () => {
    if (!selectedItem) return

    const table = actionType === "media" ? "media" : actionType === "message" ? "messages" : "comments"
    if (actionType === "comment") {
      const { error } = await supabase.from(table).update({ status: "rejected" }).eq("id", selectedItem.id)
      if (error) {
        toast.error(error.message)
        return
      }
    } else {
      const { error } = await supabase
        .from(table)
        .update({
          status: "rejected",
          rejection_reason: rejectReason || null,
        })
        .eq("id", selectedItem.id)
      if (error) {
        toast.error(error.message)
        return
      }
    }

    // Send notification email
    sendNotification(actionType, selectedItem.id, "rejected", rejectReason || null)

    setRejectDialogOpen(false)
    setRejectReason("")
    setSelectedItem(null)
    toast.success("Rejected")
    fetchQueueItems()
  }

  const openPreview = (
    item: MediaItem | MessageItem | CommentItem,
    type: "media" | "message" | "comment",
    source: "pending" | "published",
  ) => {
    setSelectedItem(item)
    setActionType(type)
    setPreviewSource(source)
    setPreviewOpen(true)
  }

  const openDeleteDialog = (item: MediaItem | MessageItem | CommentItem, type: "media" | "message" | "comment") => {
    setItemToDelete(item)
    setDeleteType(type)
    setDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!itemToDelete) return

    const table = deleteType === "media" ? "media" : deleteType === "message" ? "messages" : "comments"
    const { error } = await supabase.from(table).delete().eq("id", itemToDelete.id)
    
    if (error) {
      toast.error(`Failed to delete: ${error.message}`)
      return
    }

    setDeleteDialogOpen(false)
    setItemToDelete(null)
    toast.success("Content permanently deleted")
    fetchQueueItems()
  }

  const totalPending = pendingMedia.length + pendingMessages.length + pendingComments.length
  const totalMedia = pendingMedia.length + approvedMedia.length + rejectedMedia.length
  const totalMessages = pendingMessages.length + approvedMessages.length + rejectedMessages.length
  const totalComments = pendingComments.length + approvedComments.length + rejectedComments.length

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="font-serif text-3xl text-foreground">{title}</h1>
        <p className="text-muted-foreground mt-1">{description}</p>
      </div>

      {shieldHiddenCount > 0 && (
        <Card className="border-muted bg-muted/40">
          <CardContent className="flex items-start gap-3 py-3 text-sm text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span>
              Moderation Shield automatically withheld {shieldHiddenCount} high-risk submission
              {shieldHiddenCount === 1 ? "" : "s"} from this queue so your family does not have to view them.
              Our Trust &amp; Safety team reviews shielded items separately.
            </span>
          </CardContent>
        </Card>
      )}

      {totalPending > 0 && (
        <Card className="border-accent/30 bg-accent/5">
          <CardContent className="flex items-center gap-3 py-4">
            <Clock className="h-5 w-5 text-accent" />
            <span className="font-medium">
              {totalPending} item{totalPending !== 1 ? "s" : ""} awaiting review across all queues
            </span>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue={defaultTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3">
          <TabsTrigger value="media" className="text-sm" asChild>
            <Link href="/admin/media" className="flex w-full items-center justify-center gap-1">
              Media
              <Badge variant="secondary" className="ml-1">
                {totalMedia}
              </Badge>
            </Link>
          </TabsTrigger>
          <TabsTrigger value="messages" className="text-sm" asChild>
            <Link href="/admin/messages" className="flex w-full items-center justify-center gap-1">
              Messages
              <Badge variant="secondary" className="ml-1">
                {totalMessages}
              </Badge>
            </Link>
          </TabsTrigger>
          <TabsTrigger value="comments" className="text-sm" asChild>
            <Link href="/admin/comments" className="flex w-full items-center justify-center gap-1">
              Comments
              <Badge variant="secondary" className="ml-1">
                {totalComments}
              </Badge>
            </Link>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="media" className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">Loading...</CardContent>
            </Card>
          ) : (
            <Tabs defaultValue="pending" className="space-y-4">
              <TabsList className="grid h-auto w-full grid-cols-3">
                <TabsTrigger value="pending">Pending ({pendingMedia.length})</TabsTrigger>
                <TabsTrigger value="published">Published ({approvedMedia.length})</TabsTrigger>
                <TabsTrigger value="rejected">Rejected ({rejectedMedia.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="pending" className="space-y-4">
                {pendingMedia.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No pending media to review</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {pendingMedia.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                            {item.media_type === "photo" ? (
                              <img src={item.thumbnail_url || item.file_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : item.thumbnail_url ? (
                              <img src={item.thumbnail_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : (
                              <video 
                                src={item.file_url} 
                                className="h-full w-full object-cover" 
                                muted 
                                playsInline 
                                preload="metadata"
                                onLoadedMetadata={(e) => {
                                  const video = e.currentTarget
                                  video.currentTime = Math.min(0.5, video.duration / 2)
                                }}
                              />
                            )}
                            <Badge className="absolute bottom-1 left-1 text-xs">{item.media_type}</Badge>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold truncate">{item.title}</h3>
                            <p className="text-sm text-muted-foreground line-clamp-2">{item.description || "No description"}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <span>
                                By{" "}
                                <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                  {getAuthorDisplayName(item.profiles)}
                                </span>
                              </span>
                              <span>•</span>
                              <span>{format(new Date(item.created_at), "MMM d, yyyy")}</span>
                              <span>•</span>
                              <Badge variant="outline" className="text-xs">
                                {item.visibility}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => openPreview(item, "media", "pending")}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={() => handleApprove(item.id, "media")}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => openRejectDialog(item, "media")}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="published" className="space-y-4">
                {approvedMedia.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No published media</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {approvedMedia.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                            {item.media_type === "photo" ? (
                              <img src={item.thumbnail_url || item.file_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : item.thumbnail_url ? (
                              <img src={item.thumbnail_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : (
                              <video 
                                src={item.file_url} 
                                className="h-full w-full object-cover" 
                                muted 
                                playsInline 
                                preload="metadata"
                                onLoadedMetadata={(e) => {
                                  const video = e.currentTarget
                                  video.currentTime = Math.min(0.5, video.duration / 2)
                                }}
                              />
                            )}
                            <Badge className="absolute bottom-1 left-1 text-xs">{item.media_type}</Badge>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold truncate">{item.title}</h3>
                              <Badge variant="secondary" className="text-xs shrink-0">
                                Live
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2">{item.description || "No description"}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <span>
                                By{" "}
                                <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                  {getAuthorDisplayName(item.profiles)}
                                </span>
                              </span>
                              <span>•</span>
                              <span>{format(new Date(item.created_at), "MMM d, yyyy")}</span>
                              <span>•</span>
                              <Badge variant="outline" className="text-xs">
                                {item.visibility}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => openPreview(item, "media", "published")}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-amber-700 border-amber-200 hover:bg-amber-50"
                              onClick={() => handleUnpublish(item.id, "media")}
                            >
                              <EyeOff className="h-4 w-4 mr-1" /> Unpublish
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="rejected" className="space-y-4">
                {rejectedMedia.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No rejected media</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {rejectedMedia.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                            {item.media_type === "photo" ? (
                              <img src={item.thumbnail_url || item.file_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : item.thumbnail_url ? (
                              <img src={item.thumbnail_url} alt={item.title} className="h-full w-full object-cover" />
                            ) : (
                              <video 
                                src={item.file_url} 
                                className="h-full w-full object-cover" 
                                muted 
                                playsInline 
                                preload="metadata"
                                onLoadedMetadata={(e) => {
                                  const video = e.currentTarget
                                  video.currentTime = Math.min(0.5, video.duration / 2)
                                }}
                              />
                            )}
                            <Badge className="absolute bottom-1 left-1 text-xs">{item.media_type}</Badge>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold truncate">{item.title}</h3>
                              <Badge variant="destructive" className="text-xs shrink-0">
                                Rejected
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2">{item.description || "No description"}</p>
                            {item.rejection_reason && (
                              <p className="text-xs text-muted-foreground mt-2">Reason: {item.rejection_reason}</p>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            <Button variant="outline" size="sm" onClick={() => handleMoveToPending(item.id, "media")}>
                              <Clock className="h-4 w-4 mr-1" /> Move to Pending
                            </Button>
                            <Button 
                              variant="destructive" 
                              size="sm" 
                              onClick={() => openDeleteDialog(item, "media")}
                            >
                              <Trash2 className="h-4 w-4 mr-1" /> Delete
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </TabsContent>

        <TabsContent value="messages" className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">Loading...</CardContent>
            </Card>
          ) : (
            <Tabs defaultValue="pending" className="space-y-4">
              <TabsList className="grid h-auto w-full grid-cols-3">
                <TabsTrigger value="pending">Pending ({pendingMessages.length})</TabsTrigger>
                <TabsTrigger value="published">Published ({approvedMessages.length})</TabsTrigger>
                <TabsTrigger value="rejected">Rejected ({rejectedMessages.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="pending" className="space-y-4">
                {pendingMessages.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No pending messages to review</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {pendingMessages.map((item) => (
                      <Card key={item.id}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <div>
                              <CardTitle className="text-lg">{item.title}</CardTitle>
                              <CardDescription>
                                By{" "}
                                {item.author_name ? (
                                  <span>{item.author_name}</span>
                                ) : (
                                  <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                    {getAuthorDisplayName(item.profiles)}
                                  </span>
                                )}{" "}
                                •{" "}
                                {format(new Date(item.created_at), "MMM d, yyyy")}
                              </CardDescription>
                            </div>
                            <Badge variant="outline">{item.visibility}</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <p className="text-sm text-muted-foreground line-clamp-3">{item.content}</p>
                          <div className="flex items-center gap-2 justify-end">
                            <Button variant="ghost" size="sm" onClick={() => openPreview(item, "message", "pending")}>
                              <Eye className="h-4 w-4 mr-1" /> Preview
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={() => handleApprove(item.id, "message")}
                            >
                              <Check className="h-4 w-4 mr-1" /> Approve
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => openRejectDialog(item, "message")}
                            >
                              <X className="h-4 w-4 mr-1" /> Reject
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="published" className="space-y-4">
                {approvedMessages.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No published messages</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {approvedMessages.map((item) => (
                      <Card key={item.id}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <CardTitle className="text-lg">{item.title}</CardTitle>
                                <Badge variant="secondary" className="text-xs">
                                  Live
                                </Badge>
                              </div>
                              <CardDescription>
                                By{" "}
                                {item.author_name ? (
                                  <span>{item.author_name}</span>
                                ) : (
                                  <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                    {getAuthorDisplayName(item.profiles)}
                                  </span>
                                )}{" "}
                                •{" "}
                                {format(new Date(item.created_at), "MMM d, yyyy")}
                              </CardDescription>
                            </div>
                            <Badge variant="outline" className="shrink-0">
                              {item.visibility}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <p className="text-sm text-muted-foreground line-clamp-3">{item.content}</p>
                          <div className="flex items-center gap-2 justify-end">
                            <Button variant="ghost" size="sm" onClick={() => openPreview(item, "message", "published")}>
                              <Eye className="h-4 w-4 mr-1" /> Preview
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-amber-700 border-amber-200 hover:bg-amber-50"
                              onClick={() => handleUnpublish(item.id, "message")}
                            >
                              <EyeOff className="h-4 w-4 mr-1" /> Unpublish
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="rejected" className="space-y-4">
                {rejectedMessages.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No rejected messages</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {rejectedMessages.map((item) => (
                      <Card key={item.id}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <CardTitle className="text-lg">{item.title}</CardTitle>
                                <Badge variant="destructive" className="text-xs">
                                  Rejected
                                </Badge>
                              </div>
                              <CardDescription>
                                By{" "}
                                {item.author_name ? (
                                  <span>{item.author_name}</span>
                                ) : (
                                  <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                    {getAuthorDisplayName(item.profiles)}
                                  </span>
                                )}{" "}
                                •{" "}
                                {format(new Date(item.created_at), "MMM d, yyyy")}
                              </CardDescription>
                            </div>
                            <Badge variant="outline" className="shrink-0">
                              {item.visibility}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <p className="text-sm text-muted-foreground line-clamp-3">{item.content}</p>
                          {item.rejection_reason && (
                            <p className="text-xs text-muted-foreground">Reason: {item.rejection_reason}</p>
                          )}
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => handleMoveToPending(item.id, "message")}>
                              <Clock className="h-4 w-4 mr-1" /> Move to Pending
                            </Button>
                            <Button 
                              variant="destructive" 
                              size="sm" 
                              onClick={() => openDeleteDialog(item, "message")}
                            >
                              <Trash2 className="h-4 w-4 mr-1" /> Delete
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </TabsContent>

        <TabsContent value="comments" className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">Loading...</CardContent>
            </Card>
          ) : (
            <Tabs defaultValue="pending" className="space-y-4">
              <TabsList className="grid h-auto w-full grid-cols-3">
                <TabsTrigger value="pending">Pending ({pendingComments.length})</TabsTrigger>
                <TabsTrigger value="published">Published ({approvedComments.length})</TabsTrigger>
                <TabsTrigger value="rejected">Rejected ({rejectedComments.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="pending" className="space-y-4">
                {pendingComments.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No pending comments to review</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {pendingComments.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="flex-1">
                            <p className="text-sm">{item.comment_text}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <span>
                                By{" "}
                                <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                  {getAuthorDisplayName(item.profiles)}
                                </span>
                              </span>
                              <span>•</span>
                              <span>{format(new Date(item.created_at), "MMM d, yyyy")}</span>
                              <span>•</span>
                              <span>On {item.content_type}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={() => handleApprove(item.id, "comment")}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => openRejectDialog(item, "comment")}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="published" className="space-y-4">
                {approvedComments.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No published comments</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {approvedComments.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <Badge variant="secondary" className="text-xs">
                                Live
                              </Badge>
                            </div>
                            <p className="text-sm">{item.comment_text}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <span>
                                By{" "}
                                <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                  {getAuthorDisplayName(item.profiles)}
                                </span>
                              </span>
                              <span>•</span>
                              <span>{format(new Date(item.created_at), "MMM d, yyyy")}</span>
                              <span>•</span>
                              <span>On {item.content_type}</span>
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-amber-700 border-amber-200 hover:bg-amber-50 shrink-0"
                            onClick={() => handleUnpublish(item.id, "comment")}
                          >
                            <EyeOff className="h-4 w-4 mr-1" /> Unpublish
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="rejected" className="space-y-4">
                {rejectedComments.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">No rejected comments</CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {rejectedComments.map((item) => (
                      <Card key={item.id}>
                        <CardContent className="flex items-start gap-4 py-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <Badge variant="destructive" className="text-xs">
                                Rejected
                              </Badge>
                            </div>
                            <p className="text-sm">{item.comment_text}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <span>
                                By{" "}
                                <span className={isDeletedAuthor(item.profiles) ? "italic" : undefined}>
                                  {getAuthorDisplayName(item.profiles)}
                                </span>
                              </span>
                              <span>•</span>
                              <span>{format(new Date(item.created_at), "MMM d, yyyy")}</span>
                              <span>•</span>
                              <span>On {item.content_type}</span>
                            </div>
                          </div>
                          <div className="flex flex-col gap-2 shrink-0">
                            <Button variant="outline" size="sm" onClick={() => handleMoveToPending(item.id, "comment")}>
                              <Clock className="h-4 w-4 mr-1" /> Move to Pending
                            </Button>
                            <Button 
                              variant="destructive" 
                              size="sm" 
                              onClick={() => openDeleteDialog(item, "comment")}
                            >
                              <Trash2 className="h-4 w-4 mr-1" /> Delete
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Content Preview</DialogTitle>
          </DialogHeader>
          {selectedItem && actionType === "media" && "file_url" in selectedItem && (
            <div className="space-y-4">
              {(selectedItem as MediaItem).media_type === "photo" ? (
                <img src={(selectedItem as MediaItem).file_url} alt={(selectedItem as MediaItem).title} className="w-full rounded-lg" />
              ) : (
                <video src={(selectedItem as MediaItem).file_url} controls className="w-full rounded-lg" />
              )}
              <div>
                <h3 className="font-semibold">{(selectedItem as MediaItem).title}</h3>
                <p className="text-sm text-muted-foreground">{(selectedItem as MediaItem).description}</p>
              </div>
            </div>
          )}
          {selectedItem && actionType === "message" && "content" in selectedItem && !("comment_text" in selectedItem) && (
            <div className="space-y-4">
              <h3 className="font-semibold text-lg">{(selectedItem as MessageItem).title}</h3>
              <p className="whitespace-pre-wrap">{(selectedItem as MessageItem).content}</p>
              <p className="text-sm text-muted-foreground">
                — {(selectedItem as MessageItem).author_name || getAuthorDisplayName((selectedItem as MessageItem).profiles)}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>
              Close
            </Button>
            {previewSource === "published" ? (
              <Button
                variant="outline"
                className="text-amber-700 border-amber-200 hover:bg-amber-50"
                onClick={() => {
                  handleUnpublish(selectedItem!.id, actionType)
                  setPreviewOpen(false)
                }}
              >
                <EyeOff className="h-4 w-4 mr-1" /> Unpublish
              </Button>
            ) : (
              <>
                <Button
                  variant="default"
                  className="bg-green-600 hover:bg-green-700"
                  onClick={() => {
                    handleApprove(selectedItem!.id, actionType)
                    setPreviewOpen(false)
                  }}
                >
                  <Check className="h-4 w-4 mr-1" /> Approve
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setPreviewOpen(false)
                    openRejectDialog(selectedItem!, actionType)
                  }}
                >
                  <X className="h-4 w-4 mr-1" /> Reject
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Content</DialogTitle>
            <DialogDescription>
              {actionType === "comment"
                ? "Reject this comment?"
                : "Optionally provide a reason for rejection. This will be visible to the submitter."}
            </DialogDescription>
          </DialogHeader>
          {actionType !== "comment" && (
            <Textarea
              placeholder="Reason for rejection (optional)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRejectDialogOpen(false)
                setRejectReason("")
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleReject}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Permanently Delete Content
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-4 pt-2">
                <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4">
                  <div className="flex gap-3">
                    <AlertTriangle className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p className="font-semibold text-destructive">Warning: This action cannot be undone!</p>
                      <p className="text-sm text-muted-foreground">
                        This will permanently delete this {deleteType} and all associated data. 
                        The content will be completely removed from the database and cannot be recovered.
                      </p>
                    </div>
                  </div>
                </div>
                {itemToDelete && (
                  <div className="bg-muted/50 rounded-lg p-3 text-sm">
                    <p className="font-medium mb-1">Content to delete:</p>
                    <p className="text-muted-foreground line-clamp-2">
                      {deleteType === "media" && "title" in itemToDelete
                        ? (itemToDelete as MediaItem).title
                        : deleteType === "message" && "title" in itemToDelete
                        ? (itemToDelete as MessageItem).title
                        : deleteType === "comment" && "comment_text" in itemToDelete
                        ? (itemToDelete as CommentItem).comment_text
                        : "Unknown content"}
                    </p>
                  </div>
                )}
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialogOpen(false)
                setItemToDelete(null)
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              <Trash2 className="h-4 w-4 mr-1" />
              Yes, Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
