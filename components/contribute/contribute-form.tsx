"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { FAMILY_MEDIA_BUCKET, MEMORIAL_MEDIA_BUCKET } from "@/lib/supabase/storage"
import { moderationStatusForUser } from "@/lib/contribution-status"
import { formatClientError } from "@/lib/format-client-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FieldGroup, Field, FieldLabel, FieldError, FieldDescription } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { GoldFlourish } from "@/components/gold-flourish"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { Camera, FileText, Upload, X, Eye, Lock } from "lucide-react"
import { ensureContributorMembership } from "@/app/actions/ensure-contributor"
import { screenSubmittedContributionAction } from "@/app/actions/reports"
import { validateMediaFile } from "@/lib/media/client-image-prep-core.mjs"
import { prepareImageForUpload } from "@/lib/media/client-image-prep"

interface ContributeFormProps {
  userId: string | null
  siteId: string | null
  siteSlug?: string
}

/** Generate a thumbnail from a video file by capturing the first frame */
async function generateVideoThumbnail(videoFile: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video")
    video.preload = "auto"
    video.muted = true
    video.playsInline = true
    video.crossOrigin = "anonymous"

    const objectUrl = URL.createObjectURL(videoFile)
    let resolved = false

    // Timeout to prevent hanging if video metadata fails to load
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true
        URL.revokeObjectURL(objectUrl)
        resolve(null)
      }
    }, 15000) // 15 second timeout

    const cleanup = () => {
      clearTimeout(timeout)
      URL.revokeObjectURL(objectUrl)
    }

    const captureFrame = () => {
      if (resolved) return
      
      const canvas = document.createElement("canvas")
      // Use a reasonable thumbnail size
      const maxSize = 400
      const scale = Math.min(maxSize / video.videoWidth, maxSize / video.videoHeight, 1)
      canvas.width = Math.max(1, video.videoWidth * scale)
      canvas.height = Math.max(1, video.videoHeight * scale)

      const ctx = canvas.getContext("2d")
      if (!ctx || canvas.width === 0 || canvas.height === 0) {
        resolved = true
        cleanup()
        resolve(null)
        return
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (blob) => {
          resolved = true
          cleanup()
          resolve(blob)
        },
        "image/jpeg",
        0.8
      )
    }

    video.onloadedmetadata = () => {
      // Seek to a frame to capture (avoid potential black frames at start)
      video.currentTime = Math.min(0.5, video.duration / 4)
    }

    video.onseeked = () => {
      // Small delay to ensure frame is rendered
      setTimeout(captureFrame, 100)
    }

    video.onerror = () => {
      if (!resolved) {
        resolved = true
        cleanup()
        resolve(null)
      }
    }

    video.src = objectUrl
    video.load()
  })
}

/** DB enum `visibility_type` uses `family_only`; UI uses shorter `family`. */
function visibilityForDb(ui: "public" | "family"): "public" | "family_only" {
  return ui === "family" ? "family_only" : "public"
}

export function ContributeForm({ userId, siteId, siteSlug }: ContributeFormProps) {
  const [activeTab, setActiveTab] = useState("media")
  const [loading, setLoading] = useState(false)
  const [showSignInPrompt, setShowSignInPrompt] = useState(false)
  const [promptTab, setPromptTab] = useState<"media" | "message">("message")
  const router = useRouter()
  const supabase = createClient()
  const draftStorageKey = `oe_pending_contribute_draft_${siteSlug || "default"}`

  // Media form state
  const [files, setFiles] = useState<File[]>([])
  const [fileUrls, setFileUrls] = useState<string[]>([])
  const [mediaCaptions, setMediaCaptions] = useState<Record<number, string>>({})
  const [mediaLocations, setMediaLocations] = useState<Record<number, string>>({})
  const [mediaDates, setMediaDates] = useState<Record<number, string>>({})
  const [mediaVisibility, setMediaVisibility] = useState<"public" | "family">("public")
  
  // Cleanup object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      fileUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [fileUrls])

  // Message form state
  const [messageTitle, setMessageTitle] = useState("")
  const [messageContent, setMessageContent] = useState("")
  const [messageVisibility, setMessageVisibility] = useState<"public" | "family">("public")

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey)
      if (!raw) return
      const parsed = JSON.parse(raw) as {
        tab?: string
        messageTitle?: string
        messageContent?: string
        messageVisibility?: "public" | "family"
        mediaVisibility?: "public" | "family"
      }
      if (parsed.tab === "message" || parsed.tab === "media") setActiveTab(parsed.tab)
      if (typeof parsed.messageTitle === "string") setMessageTitle(parsed.messageTitle)
      if (typeof parsed.messageContent === "string") setMessageContent(parsed.messageContent)
      if (parsed.messageVisibility === "public" || parsed.messageVisibility === "family") {
        setMessageVisibility(parsed.messageVisibility)
      }
      if (parsed.mediaVisibility === "public" || parsed.mediaVisibility === "family") {
        setMediaVisibility(parsed.mediaVisibility)
      }
      if (userId) {
        window.sessionStorage.removeItem(draftStorageKey)
      }
    } catch {
      // ignore storage read errors
    }
  }, [draftStorageKey, userId])

  const saveDraftAndPromptSignIn = (tab: "media" | "message") => {
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            tab,
            messageTitle,
            messageContent,
            messageVisibility,
            mediaVisibility,
          }),
        )
      } catch {
        // ignore quota errors
      }
    }
    setPromptTab(tab)
    setShowSignInPrompt(true)
  }

  const logContributionActivity = async (params: {
    action: "media_upload" | "media_upload_failed" | "message_submit" | "message_submit_failed"
    targetType?: "media" | "message" | "system"
    targetId?: string | null
    details?: Record<string, unknown>
  }) => {
    if (!userId) return
    try {
      await supabase.from("activity_logs").insert({
        site_id: siteId,
        user_id: userId,
        action: params.action,
        target_type: params.targetType || null,
        target_id: params.targetId || null,
        details: params.details || {},
      })
    } catch (error) {
      console.error("[Contribute] Failed to log activity:", error)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || [])
    const validFiles = selectedFiles.filter((file) => {
      const check = validateMediaFile(file)
      if (!check.ok) {
        toast.error(check.error)
        return false
      }
      return true
    })

    // Create object URLs once when files are added
    const newUrls = validFiles.map((file) => URL.createObjectURL(file))
    setFiles((prev) => [...prev, ...validFiles])
    setFileUrls((prev) => [...prev, ...newUrls])
  }

  const removeFile = (index: number) => {
    // Revoke the URL being removed
    if (fileUrls[index]) {
      URL.revokeObjectURL(fileUrls[index])
    }
    setFiles(prev => prev.filter((_, i) => i !== index))
    setFileUrls(prev => prev.filter((_, i) => i !== index))
    setMediaCaptions(prev => {
      const newCaptions = { ...prev }
      delete newCaptions[index]
      return newCaptions
    })
    setMediaLocations(prev => {
      const newLocations = { ...prev }
      delete newLocations[index]
      return newLocations
    })
    setMediaDates(prev => {
      const newDates = { ...prev }
      delete newDates[index]
      return newDates
    })
  }

  const handleMediaSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (files.length === 0) {
      toast.error("Please select at least one file")
      return
    }
    if (!userId) {
      saveDraftAndPromptSignIn("media")
      return
    }
    if (!siteId) {
      toast.error("Please open a specific family memorial link (e.g. name.OurEchoes.org) to share a photo or video.")
      return
    }

    setLoading(true)

    try {
      const membershipResult = await ensureContributorMembership(userId, siteId)
      if (!membershipResult.ok) {
        throw new Error(membershipResult.error)
      }

      const status = await moderationStatusForUser(supabase, userId, siteId)
      const dbVisibility = visibilityForDb(mediaVisibility)
      const uploadBucket =
        dbVisibility === "family_only" ? FAMILY_MEDIA_BUCKET : MEMORIAL_MEDIA_BUCKET
      let anyMediaQuarantined = false

      for (let i = 0; i < files.length; i++) {
        const rawFile = files[i]
        const isVideo = rawFile.type.startsWith("video/")
        const file = isVideo ? rawFile : await prepareImageForUpload(rawFile)
        const fileExt = file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")
        const fileName = `${userId}/${Date.now()}-${i}.${fileExt}`
        const uploadedPaths: string[] = []
        let insertedMedia: { id: string } | null = null
        let captionText = ""
        let title = ""
        let mediaType: "photo" | "video" = "photo"
        let thumbnailUrl: string | null = null

        try {
          // Upload to Supabase Storage
          const { error: uploadError } = await supabase.storage
            .from(uploadBucket)
            .upload(fileName, file)

          if (uploadError) {
            throw uploadError
          }
          uploadedPaths.push(fileName)

          // Get storage URL (family_only items live in the private bucket and are
          // re-signed server-side for authorized viewers).
          const { data: { publicUrl } } = supabase.storage
            .from(uploadBucket)
            .getPublicUrl(fileName)

          // Generate and upload thumbnail for videos
          if (file.type.startsWith("video/")) {
            const thumbnailBlob = await generateVideoThumbnail(file)
            if (thumbnailBlob) {
              const thumbnailFileName = `${userId}/${Date.now()}-${i}-thumb.jpg`
              const { error: thumbUploadError } = await supabase.storage
                .from(uploadBucket)
                .upload(thumbnailFileName, thumbnailBlob, {
                  contentType: "image/jpeg",
                })

              if (!thumbUploadError) {
                uploadedPaths.push(thumbnailFileName)
                const { data: { publicUrl: thumbUrl } } = supabase.storage
                  .from(uploadBucket)
                  .getPublicUrl(thumbnailFileName)
                thumbnailUrl = thumbUrl
              }
            }
          }

          captionText = (mediaCaptions[i] || "").trim()
          const locationText = (mediaLocations[i] || "").trim()
          const dateText = (mediaDates[i] || "").trim()
          const stem = file.name.replace(/\.[^.]+$/, "").trim()
          title =
            stem || (file.type.startsWith("video/") ? "Video" : "Photo")

          // Create media record (see scripts/001_create_schema.sql)
          mediaType = file.type.startsWith("video/") ? "video" : "photo"
          const { data: mediaRow, error: insertError } = await supabase
            .from("media")
            .insert({
              site_id: siteId,
              user_id: userId,
              file_url: publicUrl,
              thumbnail_url: thumbnailUrl,
              media_type: mediaType,
              title,
              description: captionText || null,
              location: locationText || null,
              photo_date: dateText || null,
              is_date_approximate: dateText ? true : false,
              visibility: dbVisibility,
              status,
            })
            .select("id")
            .single()

          if (insertError) {
            throw insertError
          }
          insertedMedia = mediaRow
        } catch (fileErr) {
          if (uploadedPaths.length > 0) {
            await supabase.storage.from(uploadBucket).remove(uploadedPaths).catch(() => {})
          }
          throw fileErr
        }

        let itemQuarantined = false
        if (insertedMedia?.id) {
          try {
            const screenRes = await screenSubmittedContributionAction({
              siteId,
              contentType: "media",
              contentId: insertedMedia.id,
              title,
              text: captionText || null,
              pageUrl: typeof window !== "undefined" ? window.location.href : null,
            })
            itemQuarantined = Boolean(screenRes?.quarantined)
            if (itemQuarantined) {
              anyMediaQuarantined = true
            }
          } catch {
            // Screening failure must never block or leak internal signals.
          }
        }

        const effectiveStatus = itemQuarantined ? "pending" : status
        await logContributionActivity({
          action: "media_upload",
          targetType: "media",
          targetId: insertedMedia?.id || null,
          details: {
            mediaType,
            title,
            status: effectiveStatus,
            visibility: dbVisibility,
            hasThumbnail: Boolean(thumbnailUrl),
            relatedContentType: "media",
            relatedContentId: insertedMedia?.id || null,
          },
        })
      }

      const finalDisplayStatus = anyMediaQuarantined ? "pending" : status
      toast.success(
        finalDisplayStatus === "approved"
          ? "Media uploaded and published."
          : "Media uploaded successfully! It will be visible after approval.",
      )
      // Cleanup URLs before clearing
      fileUrls.forEach((url) => URL.revokeObjectURL(url))
      setFiles([])
      setFileUrls([])
      setMediaCaptions({})
      setMediaLocations({})
      setMediaDates({})
      router.push(siteSlug ? `/my-contributions?site=${siteSlug}` : "/my-contributions")
    } catch (error) {
      const msg = formatClientError(error)
      await logContributionActivity({
        action: "media_upload_failed",
        targetType: "system",
        details: {
          reason: msg,
          attemptedFileCount: files.length,
          visibility: visibilityForDb(mediaVisibility),
        },
      })
      toast.error(msg)
      console.error("Media upload failed:", msg, error)
    } finally {
      setLoading(false)
    }
  }

  const handleMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!messageTitle.trim()) {
      toast.error("Please enter a title")
      return
    }
    if (!messageContent.trim()) {
      toast.error("Please enter your message")
      return
    }
    if (!userId) {
      saveDraftAndPromptSignIn("message")
      return
    }
    if (!siteId) {
      toast.error("Please open a specific family memorial link (e.g. name.OurEchoes.org) to share your tribute.")
      return
    }

    setLoading(true)

    try {
      const membershipResult = await ensureContributorMembership(userId, siteId)
      if (!membershipResult.ok) {
        throw new Error(membershipResult.error)
      }

      const status = await moderationStatusForUser(supabase, userId, siteId)

      const { data: insertedMessage, error } = await supabase
        .from("messages")
        .insert({
          site_id: siteId,
          user_id: userId,
          title: messageTitle.trim(),
          content: messageContent.trim(),
          visibility: visibilityForDb(messageVisibility),
          status,
        })
        .select("id")
        .single()

      if (error) throw error

      let messageQuarantined = false
      if (insertedMessage?.id) {
        try {
          const screenRes = await screenSubmittedContributionAction({
            siteId,
            contentType: "message",
            contentId: insertedMessage.id,
            title: messageTitle.trim(),
            text: messageContent.trim(),
            pageUrl: typeof window !== "undefined" ? window.location.href : null,
          })
          messageQuarantined = Boolean(screenRes?.quarantined)
        } catch {
          // Screening failure must never block or leak internal signals.
        }
      }

      const effectiveStatus = messageQuarantined ? "pending" : status
      await logContributionActivity({
        action: "message_submit",
        targetType: "message",
        targetId: insertedMessage?.id || null,
        details: {
          title: messageTitle.trim(),
          status: effectiveStatus,
          visibility: visibilityForDb(messageVisibility),
          relatedContentType: "message",
          relatedContentId: insertedMessage?.id || null,
        },
      })

      toast.success(
        effectiveStatus === "approved"
          ? "Message published."
          : "Message submitted successfully! It will be visible after approval.",
      )
      setMessageTitle("")
      setMessageContent("")
      router.push(siteSlug ? `/my-contributions?site=${siteSlug}` : "/my-contributions")
    } catch (error) {
      const msg = formatClientError(error)
      await logContributionActivity({
        action: "message_submit_failed",
        targetType: "system",
        details: {
          reason: msg,
          title: messageTitle.trim(),
          visibility: visibilityForDb(messageVisibility),
        },
      })
      toast.error(msg)
      console.error("Message submit failed:", msg, error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="max-w-2xl mx-auto border-gold/20">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <CardHeader>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="media" className="gap-2">
              <Camera className="w-4 h-4" />
              Photos & Videos
            </TabsTrigger>
            <TabsTrigger value="message" className="gap-2">
              <FileText className="w-4 h-4" />
              Message
            </TabsTrigger>
          </TabsList>
        </CardHeader>
        
        <GoldFlourish />

        {!userId && showSignInPrompt ? (
          <div className="mx-6 mt-5 rounded-xl border border-gold/30 bg-secondary/45 p-4 text-sm">
            <p className="font-medium text-primary">
              One quick step to publish your {promptTab === "media" ? "photos & videos" : "tribute"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {promptTab === "media"
                ? "Sign in or create a free account so the family knows who shared these memories. Because browsers can\u2019t carry local files across sign-in, you\u2019ll re-select your photos or videos once we bring you right back here."
                : "Your message draft is saved right here in this browser. Sign in or create a free account so the family knows who shared it \u2014 then we\u2019ll bring you straight back to submit."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const dest = siteSlug
                    ? `/contribute?site=${encodeURIComponent(siteSlug)}`
                    : "/contribute"
                  router.push(`/auth/login?redirect=${encodeURIComponent(dest)}`)
                }}
              >
                Continue to Sign In
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowSignInPrompt(false)}
              >
                Keep editing first
              </Button>
            </div>
          </div>
        ) : null}

        <CardContent className="pt-6">
          {/* Media Upload Tab */}
          <TabsContent value="media">
            <form onSubmit={handleMediaSubmit}>
              <FieldGroup>
                <Field>
                  <FieldLabel>Upload Files</FieldLabel>
                  <FieldDescription>
                    Share photos or videos. Images up to 10MB, videos up to 50MB. Camera location metadata (EXIF GPS) is
                    removed automatically for privacy.
                  </FieldDescription>
                  <div className="mt-2">
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-gold transition-colors">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <Upload className="w-8 h-8 text-muted-foreground mb-2" />
                        <p className="text-sm text-muted-foreground">
                          Click to upload or drag and drop
                        </p>
                      </div>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*,image/heif,image/heic,.heif,.heic,video/*"
                        multiple
                        onChange={handleFileChange}
                      />
                    </label>
                  </div>
                </Field>

                {/* File previews */}
                {files.length > 0 && (
                  <div className="space-y-4">
                    {files.map((file, index) => (
                      <div key={index} className="relative p-3 bg-secondary/30 rounded-lg">
                        {/* Remove button - positioned top right */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute top-2 right-2 h-7 w-7 bg-background/80 hover:bg-background"
                          onClick={() => removeFile(index)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                        
                        {/* Mobile: vertical stack, Desktop: horizontal */}
                        <div className="flex flex-col sm:flex-row gap-3">
                          {/* Image preview - natural aspect ratio */}
                          <div className="w-full sm:w-32 shrink-0">
                            {file.type.startsWith("image/") ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={fileUrls[index]}
                                alt="Upload preview"
                                className="w-full h-auto max-h-48 sm:max-h-32 object-contain rounded"
                              />
                            ) : (
                              <video
                                src={fileUrls[index]}
                                className="w-full h-auto max-h-48 sm:max-h-32 object-contain rounded"
                                muted
                                playsInline
                                preload="metadata"
                                onLoadedMetadata={(e) => {
                                  // Seek to a frame to show preview
                                  const video = e.currentTarget
                                  video.currentTime = Math.min(0.5, video.duration / 2)
                                }}
                              />
                            )}
                          </div>
                          
                          {/* Fields - full width below on mobile */}
                          <div className="flex-1 pr-6 sm:pr-0 space-y-2">
                            <Input
                              placeholder="Add a caption (optional)"
                              value={mediaCaptions[index] || ""}
                              onChange={(e) => setMediaCaptions(prev => ({
                                ...prev,
                                [index]: e.target.value
                              }))}
                              className="bg-background"
                            />
                            <div className="flex flex-col sm:flex-row gap-2">
                              <Input
                                placeholder="Location (e.g., Cape Town)"
                                value={mediaLocations[index] || ""}
                                onChange={(e) => setMediaLocations(prev => ({
                                  ...prev,
                                  [index]: e.target.value
                                }))}
                                className="bg-background flex-1"
                              />
                              <Input
                                placeholder="Date (e.g., Summer 1985)"
                                value={mediaDates[index] || ""}
                                onChange={(e) => setMediaDates(prev => ({
                                  ...prev,
                                  [index]: e.target.value
                                }))}
                                className="bg-background flex-1"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Visibility */}
                <Field>
                  <FieldLabel>Who can see this?</FieldLabel>
                  <RadioGroup
                    value={mediaVisibility}
                    onValueChange={(v) => setMediaVisibility(v as "public" | "family")}
                    className="mt-2"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="public" id="media-public" />
                      <Label htmlFor="media-public" className="flex items-center gap-2 cursor-pointer">
                        <Eye className="w-4 h-4" />
                        Everyone (Public)
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="family" id="media-family" />
                      <Label htmlFor="media-family" className="flex items-center gap-2 cursor-pointer">
                        <Lock className="w-4 h-4" />
                        Family Only
                      </Label>
                    </div>
                  </RadioGroup>
                </Field>

                <Button 
                  type="submit" 
                  className="w-full bg-primary hover:bg-primary/90"
                  disabled={loading || files.length === 0}
                >
                  {loading ? <Spinner className="mr-2" /> : null}
                  Upload {files.length > 0 ? `${files.length} File${files.length > 1 ? "s" : ""}` : "Files"}
                </Button>
              </FieldGroup>
            </form>
          </TabsContent>

          {/* Message Tab */}
          <TabsContent value="message">
            <form onSubmit={handleMessageSubmit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="title">Title</FieldLabel>
                  <Input
                    id="title"
                    placeholder="e.g., A Fond Memory"
                    value={messageTitle}
                    onChange={(e) => setMessageTitle(e.target.value)}
                    className="bg-background"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="content">Your Message</FieldLabel>
                  <FieldDescription>
                    Share your memories, stories, or thoughts
                  </FieldDescription>
                  <Textarea
                    id="content"
                    placeholder="Write your tribute here..."
                    value={messageContent}
                    onChange={(e) => setMessageContent(e.target.value)}
                    className="min-h-[200px] bg-background"
                  />
                </Field>

                {/* Visibility */}
                <Field>
                  <FieldLabel>Who can see this?</FieldLabel>
                  <RadioGroup
                    value={messageVisibility}
                    onValueChange={(v) => setMessageVisibility(v as "public" | "family")}
                    className="mt-2"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="public" id="message-public" />
                      <Label htmlFor="message-public" className="flex items-center gap-2 cursor-pointer">
                        <Eye className="w-4 h-4" />
                        Everyone (Public)
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="family" id="message-family" />
                      <Label htmlFor="message-family" className="flex items-center gap-2 cursor-pointer">
                        <Lock className="w-4 h-4" />
                        Family Only
                      </Label>
                    </div>
                  </RadioGroup>
                </Field>

                <Button 
                  type="submit" 
                  className="w-full bg-primary hover:bg-primary/90"
                  disabled={loading}
                >
                  {loading ? <Spinner className="mr-2" /> : null}
                  Submit Message
                </Button>
              </FieldGroup>
            </form>
          </TabsContent>
        </CardContent>
      </Tabs>

      {/* Info note */}
      <div className="px-6 pb-6">
        <p className="text-xs text-muted-foreground text-center">
          Public submissions are reviewed before being published. Family members and site admins post live immediately.
          You can track status in &quot;My Contributions&quot;.
        </p>
      </div>
    </Card>
  )
}
