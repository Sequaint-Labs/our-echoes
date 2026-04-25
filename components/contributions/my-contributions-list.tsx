"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { FieldGroup, Field, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { moderationStatusForUser } from "@/lib/contribution-status"
import { Camera, FileText, Pencil, Trash2, Clock, CheckCircle, XCircle, Eye, Lock } from "lucide-react"

const INITIAL_MEDIA_VISIBLE = 6
const MEDIA_REVEAL_BATCH = 3
const MEDIA_REVEAL_INTERVAL_MS = 120

interface MediaItem {
  id: string
  file_url: string
  thumbnail_url: string | null
  title: string
  description: string | null
  media_type: "photo" | "video"
  status: "pending" | "approved" | "rejected"
  visibility: "public" | "family_only"
  rejection_reason: string | null
  created_at: string
  location: string | null
  photo_date: string | null
  is_date_approximate: boolean | null
}

interface Message {
  id: string
  title: string
  content: string
  status: "pending" | "approved" | "rejected"
  visibility: "public" | "family_only"
  rejection_reason: string | null
  created_at: string
}

interface MyContributionsListProps {
  media: MediaItem[]
  messages: Message[]
  siteId: string | null
  siteSlug?: string | null
}

const statusConfig = {
  pending: {
    label: "Pending Review",
    icon: Clock,
    className: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  approved: {
    label: "Approved",
    icon: CheckCircle,
    className: "bg-green-100 text-green-800 border-green-200",
  },
  rejected: {
    label: "Rejected",
    icon: XCircle,
    className: "bg-red-100 text-red-800 border-red-200",
  },
}

export function MyContributionsList({ media, messages, siteId, siteSlug }: MyContributionsListProps) {
  const [editingMedia, setEditingMedia] = useState<MediaItem | null>(null)
  const [editingMessage, setEditingMessage] = useState<Message | null>(null)
  const [visibleMediaCount, setVisibleMediaCount] = useState(() =>
    Math.min(INITIAL_MEDIA_VISIBLE, media.length),
  )
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const initialCount = Math.min(INITIAL_MEDIA_VISIBLE, media.length)
    setVisibleMediaCount(initialCount)

    if (media.length <= initialCount) return

    const timer = window.setTimeout(() => {
      setVisibleMediaCount((prev) => Math.min(prev + MEDIA_REVEAL_BATCH, media.length))
    }, MEDIA_REVEAL_INTERVAL_MS)

    return () => window.clearTimeout(timer)
  }, [media.length, visibleMediaCount])

  const handleDeleteMedia = async (id: string) => {
    setLoading(true)
    const { error } = await supabase.from("media").delete().eq("id", id)
    if (error) {
      toast.error("Failed to delete")
    } else {
      toast.success("Media deleted")
      router.refresh()
    }
    setLoading(false)
  }

  const handleDeleteMessage = async (id: string) => {
    setLoading(true)
    const { error } = await supabase.from("messages").delete().eq("id", id)
    if (error) {
      toast.error("Failed to delete")
    } else {
      toast.success("Message deleted")
      router.refresh()
    }
    setLoading(false)
  }

  const handleUpdateMedia = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMedia) return
    
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      toast.error("Not signed in")
      setLoading(false)
      return
    }
    const status = await moderationStatusForUser(supabase, user.id, siteId)
    const { error } = await supabase
      .from("media")
      .update({
        description: editingMedia.description,
        location: editingMedia.location?.trim() || null,
        photo_date: editingMedia.photo_date?.trim() || null,
        is_date_approximate: editingMedia.photo_date?.trim() ? true : false,
        visibility: editingMedia.visibility,
        status,
        rejection_reason: null,
      })
      .eq("id", editingMedia.id)

    if (error) {
      toast.error("Failed to update")
    } else {
      toast.success(
        status === "approved" ? "Media updated" : "Media updated and resubmitted for approval",
      )
      setEditingMedia(null)
      router.refresh()
    }
    setLoading(false)
  }

  const handleUpdateMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMessage) return
    
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      toast.error("Not signed in")
      setLoading(false)
      return
    }
    const status = await moderationStatusForUser(supabase, user.id, siteId)
    const { error } = await supabase
      .from("messages")
      .update({
        title: editingMessage.title,
        content: editingMessage.content,
        status,
        rejection_reason: null,
      })
      .eq("id", editingMessage.id)

    if (error) {
      toast.error("Failed to update")
    } else {
      toast.success(
        status === "approved" ? "Message updated" : "Message updated and resubmitted for approval",
      )
      setEditingMessage(null)
      router.refresh()
    }
    setLoading(false)
  }

  const totalCount = media.length + messages.length

  const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""

  if (totalCount === 0) {
    return (
      <Empty className="mt-12">
        <EmptyTitle>No contributions yet</EmptyTitle>
        <EmptyDescription>
          Start sharing your memories of Peter by uploading photos, videos, or writing a message.
        </EmptyDescription>
        <Button asChild className="mt-4 bg-primary hover:bg-primary/90">
          <a href={`/contribute${siteQuery}`}>Share a Memory</a>
        </Button>
      </Empty>
    )
  }

  return (
    <>
      <Tabs defaultValue="media" className="mt-8">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="media" className="gap-2">
            <Camera className="w-4 h-4" />
            Media ({media.length})
          </TabsTrigger>
          <TabsTrigger value="messages" className="gap-2">
            <FileText className="w-4 h-4" />
            Messages ({messages.length})
          </TabsTrigger>
        </TabsList>

        {/* Media Tab */}
        <TabsContent value="media" className="mt-6">
          {media.length === 0 ? (
            <Empty>
              <EmptyTitle>No photos or videos</EmptyTitle>
              <EmptyDescription>
                Share photos and videos of Peter to preserve precious memories.
              </EmptyDescription>
            </Empty>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {media.slice(0, visibleMediaCount).map((item, index) => {
                const status = statusConfig[item.status]
                const StatusIcon = status.icon
                const previewSrc = item.thumbnail_url || item.file_url
                
                return (
                  <Card key={item.id} className="border-gold/20 overflow-hidden">
                    {/* Preview */}
                    <div className="relative aspect-video">
                      {item.media_type === "video" ? (
                        item.thumbnail_url ? (
                          <>
                            <img
                              src={item.thumbnail_url}
                              alt={item.description || item.title || "Your uploaded video"}
                              loading={index < 2 ? "eager" : "lazy"}
                              decoding="async"
                              fetchPriority={index === 0 ? "high" : "auto"}
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                              <Camera className="h-8 w-8 text-white/90" />
                            </div>
                          </>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-secondary/80 text-muted-foreground">
                            <Camera className="h-8 w-8" />
                          </div>
                        )
                      ) : (
                        <img
                          src={previewSrc}
                          alt={item.description || item.title || "Your upload"}
                          loading={index < 2 ? "eager" : "lazy"}
                          decoding="async"
                          fetchPriority={index === 0 ? "high" : "auto"}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute top-2 right-2 flex gap-1">
                        <Badge variant="outline" className={cn("bg-background/80", status.className)}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {status.label}
                        </Badge>
                      </div>
                      <div className="absolute top-2 left-2">
                        <Badge variant="outline" className="bg-background/80">
                          {item.visibility === "public" ? (
                            <><Eye className="w-3 h-3 mr-1" /> Public</>
                          ) : (
                            <><Lock className="w-3 h-3 mr-1" /> Family</>
                          )}
                        </Badge>
                      </div>
                    </div>
                    
                    <CardContent className="p-4">
                      {item.description && (
                        <p className="text-sm text-muted-foreground mb-2 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground/70 mb-3">
                        {new Date(item.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric"
                        })}
                      </p>
                      
                      {item.status === "rejected" && item.rejection_reason && (
                        <p className="text-xs text-destructive mb-3 p-2 bg-destructive/10 rounded">
                          Reason: {item.rejection_reason}
                        </p>
                      )}
                      
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingMedia(item)}
                        >
                          <Pencil className="w-3 h-3 mr-1" />
                          Edit
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                              <Trash2 className="w-3 h-3 mr-1" />
                              Delete
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this media?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This action cannot be undone. The file will be permanently removed.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteMedia(item.id)}
                                className="bg-destructive hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>

        {/* Messages Tab */}
        <TabsContent value="messages" className="mt-6">
          {messages.length === 0 ? (
            <Empty>
              <EmptyTitle>No messages</EmptyTitle>
              <EmptyDescription>
                Write a tribute or share a story about Peter.
              </EmptyDescription>
            </Empty>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {messages.map((item) => {
                const status = statusConfig[item.status]
                const StatusIcon = status.icon
                
                return (
                  <Card key={item.id} className="border-gold/20">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg">{item.title}</CardTitle>
                        <Badge variant="outline" className={status.className}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {status.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline" className="text-xs">
                          {item.visibility === "public" ? (
                            <><Eye className="w-3 h-3 mr-1" /> Public</>
                          ) : (
                            <><Lock className="w-3 h-3 mr-1" /> Family</>
                          )}
                        </Badge>
                        <span>
                          {new Date(item.created_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric"
                          })}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground line-clamp-3 mb-3">
                        {item.content}
                      </p>
                      
                      {item.status === "rejected" && item.rejection_reason && (
                        <p className="text-xs text-destructive mb-3 p-2 bg-destructive/10 rounded">
                          Reason: {item.rejection_reason}
                        </p>
                      )}
                      
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingMessage(item)}
                        >
                          <Pencil className="w-3 h-3 mr-1" />
                          Edit
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                              <Trash2 className="w-3 h-3 mr-1" />
                              Delete
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this message?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This action cannot be undone. Your message will be permanently removed.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteMessage(item.id)}
                                className="bg-destructive hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Edit Media Dialog */}
      <Dialog open={!!editingMedia} onOpenChange={(open) => !open && setEditingMedia(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Media</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateMedia}>
            <FieldGroup>
              <Field>
                <FieldLabel>Caption</FieldLabel>
                <Input
                  value={editingMedia?.description || ""}
                  onChange={(e) => setEditingMedia(prev => prev ? { ...prev, description: e.target.value } : null)}
                  placeholder="Add a caption"
                />
              </Field>
              <Field>
                <FieldLabel>Location</FieldLabel>
                <Input
                  value={editingMedia?.location || ""}
                  onChange={(e) => setEditingMedia(prev => prev ? { ...prev, location: e.target.value } : null)}
                  placeholder="Location (e.g., Cape Town)"
                />
              </Field>
              <Field>
                <FieldLabel>Date</FieldLabel>
                <Input
                  value={editingMedia?.photo_date || ""}
                  onChange={(e) => setEditingMedia(prev => prev ? { ...prev, photo_date: e.target.value } : null)}
                  placeholder="Date (e.g., Summer 1985)"
                />
              </Field>
              <Field>
                <FieldLabel>Who can see this?</FieldLabel>
                <RadioGroup
                  value={editingMedia?.visibility || "public"}
                  onValueChange={(value) =>
                    setEditingMedia(prev =>
                      prev ? { ...prev, visibility: value as "public" | "family_only" } : null
                    )
                  }
                  className="mt-2"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="public" id="edit-media-public" />
                    <Label htmlFor="edit-media-public" className="flex items-center gap-2 cursor-pointer">
                      <Eye className="w-4 h-4" />
                      Everyone (Public)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="family_only" id="edit-media-family" />
                    <Label htmlFor="edit-media-family" className="flex items-center gap-2 cursor-pointer">
                      <Lock className="w-4 h-4" />
                      Family Only
                    </Label>
                  </div>
                </RadioGroup>
              </Field>
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setEditingMedia(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? <Spinner className="mr-2" /> : null}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Message Dialog */}
      <Dialog open={!!editingMessage} onOpenChange={(open) => !open && setEditingMessage(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Message</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateMessage}>
            <FieldGroup>
              <Field>
                <FieldLabel>Title</FieldLabel>
                <Input
                  value={editingMessage?.title || ""}
                  onChange={(e) => setEditingMessage(prev => prev ? { ...prev, title: e.target.value } : null)}
                />
              </Field>
              <Field>
                <FieldLabel>Message</FieldLabel>
                <Textarea
                  value={editingMessage?.content || ""}
                  onChange={(e) => setEditingMessage(prev => prev ? { ...prev, content: e.target.value } : null)}
                  className="min-h-[200px]"
                />
              </Field>
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setEditingMessage(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? <Spinner className="mr-2" /> : null}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
