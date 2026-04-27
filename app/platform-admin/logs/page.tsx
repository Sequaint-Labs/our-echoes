"use client"

import { useState, useEffect, useCallback, useTransition } from "react"
import { createClient } from "@/lib/supabase/client"
import { sendAdminTestEmail } from "@/app/actions/email"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Mail, Activity, RefreshCw, ChevronLeft, ChevronRight, CheckCircle, XCircle, Clock, AlertTriangle, Timer } from "lucide-react"
import { format, formatDistanceToNow } from "date-fns"
import { toast } from "sonner"
import { DELETED_USER_DISPLAY_NAME } from "@/lib/users/display-name"

type EmailLog = {
  id: string
  recipient_email: string
  recipient_user_id: string | null
  email_type: string
  subject: string
  status: "sent" | "failed" | "mock"
  error_message: string | null
  metadata: Record<string, unknown> | null
  related_content_type?: string | null
  related_content_id?: string | null
  created_at: string
  recipient_profile_name?: string | null
}

type ActivityLog = {
  id: string
  user_id: string | null
  action: string
  target_type: string | null
  target_id: string | null
  details: Record<string, unknown> | null
  ip_address: string | null
  created_at: string
  user_display_name?: string
  content_summary?: string | null
}

const PAGE_SIZE = 20

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null
}

function truncate(value: string, max = 80) {
  return value.length > max ? `${value.slice(0, max)}...` : value
}

const ACTION_COLORS: Record<string, string> = {
  user_signup: "bg-green-100 text-green-800",
  user_login: "bg-blue-100 text-blue-800",
  user_logout: "bg-gray-100 text-gray-800",
  media_upload: "bg-purple-100 text-purple-800",
  media_upload_failed: "bg-red-100 text-red-800",
  media_approved: "bg-green-100 text-green-800",
  media_rejected: "bg-red-100 text-red-800",
  message_submit: "bg-purple-100 text-purple-800",
  message_submit_failed: "bg-red-100 text-red-800",
  message_approved: "bg-green-100 text-green-800",
  message_rejected: "bg-red-100 text-red-800",
  user_signup_failed: "bg-red-100 text-red-800",
  user_login_failed: "bg-red-100 text-red-800",
  comment_add: "bg-blue-100 text-blue-800",
  comment_edit: "bg-yellow-100 text-yellow-800",
  comment_delete: "bg-red-100 text-red-800",
  heart_add: "bg-pink-100 text-pink-800",
  heart_remove: "bg-gray-100 text-gray-800",
  settings_change: "bg-yellow-100 text-yellow-800",
}

const STATUS_ICONS = {
  sent: <CheckCircle className="h-4 w-4 text-green-600" />,
  failed: <XCircle className="h-4 w-4 text-red-600" />,
  mock: <Clock className="h-4 w-4 text-yellow-600" />,
}

type EmailHealth = {
  windowHours: number
  total: number
  sent: number
  failed: number
  mock: number
  failureRate: number
  avgDurationMs: number | null
  lastFailureMessage: string | null
  lastFailureAt: string | null
}

export default function LogsPage() {
  const [activeTab, setActiveTab] = useState<"emails" | "activity">("emails")
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([])
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [emailPage, setEmailPage] = useState(0)
  const [activityPage, setActivityPage] = useState(0)
  const [emailHasMore, setEmailHasMore] = useState(false)
  const [activityHasMore, setActivityHasMore] = useState(false)
  const [emailFilter, setEmailFilter] = useState<string>("all")
  const [activityFilter, setActivityFilter] = useState<string>("all")
  const [selectedEmailLog, setSelectedEmailLog] = useState<EmailLog | null>(null)
  const [emailHealth, setEmailHealth] = useState<EmailHealth | null>(null)
  const [healthLoading, setHealthLoading] = useState(false)
  const [isSendingTestEmail, startSendingTestEmail] = useTransition()
  const supabase = createClient()

  const fetchEmailLogs = useCallback(async () => {
    setLoading(true)
    
    let query = supabase
      .from("email_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .range(emailPage * PAGE_SIZE, (emailPage + 1) * PAGE_SIZE - 1)
    
    if (emailFilter !== "all") {
      query = query.eq("status", emailFilter)
    }
    
    const { data, error } = await query
    
    if (error) {
      console.error("[Logs] Failed to fetch email logs:", error)
    } else {
      const rows = (data || []) as EmailLog[]
      const recipientUserIds = Array.from(new Set(rows.map((row) => row.recipient_user_id).filter(Boolean) as string[]))
      let recipientMap = new Map<string, string>()

      if (recipientUserIds.length > 0) {
        const { data: recipientProfiles, error: recipientsError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", recipientUserIds)

        if (recipientsError) {
          console.error("[Logs] Failed to fetch recipient names:", recipientsError)
        } else {
          recipientMap = new Map(
            (recipientProfiles || []).map((profile) => [profile.id, profile.full_name || DELETED_USER_DISPLAY_NAME])
          )
        }
      }

      const enriched = rows.map((row) => ({
        ...row,
        recipient_profile_name: row.recipient_user_id ? (recipientMap.get(row.recipient_user_id) || null) : null,
      }))

      setEmailLogs(enriched)
      setEmailHasMore((data?.length || 0) === PAGE_SIZE)
    }
    
    setLoading(false)
  }, [supabase, emailPage, emailFilter])

  const fetchActivityLogs = useCallback(async () => {
    setLoading(true)
    
    let query = supabase
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .range(activityPage * PAGE_SIZE, (activityPage + 1) * PAGE_SIZE - 1)
    
    if (activityFilter !== "all") {
      query = query.eq("action", activityFilter)
    }
    
    const { data, error } = await query
    
    if (error) {
      console.error("[Logs] Failed to fetch activity logs:", error)
    } else {
      const rows = (data || []) as ActivityLog[]

      const userIds = Array.from(new Set(rows.map((row) => row.user_id).filter(Boolean) as string[]))
      let userMap = new Map<string, string>()
      if (userIds.length > 0) {
        const { data: usersData, error: usersError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", userIds)

        if (usersError) {
          console.error("[Logs] Failed to fetch activity user names:", usersError)
        } else {
          userMap = new Map((usersData || []).map((u) => [u.id, u.full_name || DELETED_USER_DISPLAY_NAME]))
        }
      }

      const mediaIds = new Set<string>()
      const messageIds = new Set<string>()
      const commentIds = new Set<string>()

      for (const row of rows) {
        const targetId = asString(row.target_id)
        const targetType = asString(row.target_type)
        const detailsContentType = asString(row.details?.contentType)

        if (targetId && (targetType === "media" || (targetType === "heart" && detailsContentType === "media"))) {
          mediaIds.add(targetId)
        }
        if (targetId && (targetType === "message" || (targetType === "heart" && detailsContentType === "message"))) {
          messageIds.add(targetId)
        }
        if (targetId && (targetType === "comment" || (targetType === "heart" && detailsContentType === "comment"))) {
          commentIds.add(targetId)
        }
      }

      const [mediaRes, messagesRes, commentsRes] = await Promise.all([
        mediaIds.size > 0
          ? supabase.from("media").select("id, title, description").in("id", Array.from(mediaIds))
          : Promise.resolve({ data: [], error: null }),
        messageIds.size > 0
          ? supabase.from("messages").select("id, title").in("id", Array.from(messageIds))
          : Promise.resolve({ data: [], error: null }),
        commentIds.size > 0
          ? supabase.from("comments").select("id, comment_text").in("id", Array.from(commentIds))
          : Promise.resolve({ data: [], error: null }),
      ])

      if (mediaRes.error) console.error("[Logs] Failed to fetch media content labels:", mediaRes.error)
      if (messagesRes.error) console.error("[Logs] Failed to fetch message content labels:", messagesRes.error)
      if (commentsRes.error) console.error("[Logs] Failed to fetch comment content labels:", commentsRes.error)

      const contentMap = new Map<string, string>()
      for (const media of mediaRes.data || []) {
        contentMap.set(`media:${media.id}`, truncate(media.title || media.description || "Media item"))
      }
      for (const message of messagesRes.data || []) {
        contentMap.set(`message:${message.id}`, truncate(message.title || "Message"))
      }
      for (const comment of commentsRes.data || []) {
        contentMap.set(`comment:${comment.id}`, truncate(comment.comment_text || "Comment"))
      }

      const enriched = rows.map((row) => {
        const targetId = asString(row.target_id)
        const targetType = asString(row.target_type)
        const detailsContentType = asString(row.details?.contentType)
        const lookupType =
          targetType === "media" || targetType === "message" || targetType === "comment"
            ? targetType
            : targetType === "heart"
              ? detailsContentType
              : null

        const contentSummary =
          lookupType && targetId ? contentMap.get(`${lookupType}:${targetId}`) || null : null

        return {
          ...row,
          user_display_name: row.user_id ? (userMap.get(row.user_id) || DELETED_USER_DISPLAY_NAME) : DELETED_USER_DISPLAY_NAME,
          content_summary: contentSummary,
        }
      })

      setActivityLogs(enriched)
      setActivityHasMore((data?.length || 0) === PAGE_SIZE)
    }
    
    setLoading(false)
  }, [supabase, activityPage, activityFilter])

  const fetchEmailHealth = useCallback(async () => {
    setHealthLoading(true)

    const { data, error } = await supabase
      .from("email_logs")
      .select("status, error_message, metadata, created_at")
      .order("created_at", { ascending: false })
      .range(0, 499)

    if (error) {
      console.error("[Logs] Failed to fetch email health:", error)
      setHealthLoading(false)
      return
    }

    const logs = data || []
    const nowMs = Date.now()
    const windowHours = 24
    const windowStartMs = nowMs - windowHours * 60 * 60 * 1000
    const recent = logs.filter((log) => new Date(log.created_at).getTime() >= windowStartMs)

    const sent = recent.filter((log) => log.status === "sent").length
    const failed = recent.filter((log) => log.status === "failed").length
    const mock = recent.filter((log) => log.status === "mock").length
    const total = recent.length

    const durationSamples = recent
      .map((log) => {
        const duration = (log.metadata as Record<string, unknown> | null)?.durationMs
        return typeof duration === "number" ? duration : null
      })
      .filter((value): value is number => value !== null)

    const avgDurationMs =
      durationSamples.length > 0
        ? Math.round(durationSamples.reduce((sum, value) => sum + value, 0) / durationSamples.length)
        : null

    const lastFailure = logs.find((log) => log.status === "failed")

    setEmailHealth({
      windowHours,
      total,
      sent,
      failed,
      mock,
      failureRate: total > 0 ? (failed / total) * 100 : 0,
      avgDurationMs,
      lastFailureMessage: lastFailure?.error_message || null,
      lastFailureAt: lastFailure?.created_at || null,
    })

    setHealthLoading(false)
  }, [supabase])

  const handleRefresh = () => {
    void fetchEmailHealth()
    if (activeTab === "emails") {
      void fetchEmailLogs()
    } else {
      void fetchActivityLogs()
    }
  }

  const handleSendTestEmail = () => {
    startSendingTestEmail(async () => {
      const result = await sendAdminTestEmail()
      if (!result.success) {
        toast.error(result.message)
        return
      }
      toast.success(result.message)
      handleRefresh()
    })
  }

  useEffect(() => {
    if (activeTab === "emails") {
      fetchEmailHealth()
    }
    if (activeTab === "emails") {
      fetchEmailLogs()
    } else {
      fetchActivityLogs()
    }
  }, [activeTab, fetchEmailLogs, fetchActivityLogs, fetchEmailHealth])

  const formatAction = (action: string) => {
    return action.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())
  }

  const getEmailRelatedContent = (log: EmailLog): { type: string | null; id: string | null } => {
    const metadataType =
      typeof log.metadata?.relatedContentType === "string" ? log.metadata.relatedContentType : null
    const metadataId = typeof log.metadata?.relatedContentId === "string" ? log.metadata.relatedContentId : null

    return {
      type: metadataType || asString(log.related_content_type) || null,
      id: metadataId || asString(log.related_content_id) || null,
    }
  }

  const buildContentLink = (
    targetType: string | null | undefined,
    targetId: string | null | undefined,
    details: Record<string, unknown> | null | undefined,
  ): string | null => {
    const tt = asString(targetType)
    const tid = asString(targetId)
    const detailsContentType = asString(details?.contentType)
    const detailsContentId = asString(details?.contentId)
    const relatedContentType = asString(details?.relatedContentType)
    const relatedContentId = asString(details?.relatedContentId)

    if (tt === "media" && tid) return `/gallery?item=${tid}`
    if (tt === "message" && tid) return `/messages#${tid}`

    if (tt === "heart") {
      if ((detailsContentType === "media" || relatedContentType === "media") && (detailsContentId || relatedContentId)) {
        return `/gallery?item=${detailsContentId || relatedContentId}`
      }
      if ((detailsContentType === "message" || relatedContentType === "message") && (detailsContentId || relatedContentId)) {
        return `/messages#${detailsContentId || relatedContentId}`
      }
      if ((detailsContentType === "comment" || relatedContentType === "comment") && (detailsContentId || relatedContentId)) {
        return "/admin/comments"
      }
    }

    if (tt === "comment") {
      if ((detailsContentType === "media" || relatedContentType === "media") && (detailsContentId || relatedContentId)) {
        return `/gallery?item=${detailsContentId || relatedContentId}`
      }
      if ((detailsContentType === "message" || relatedContentType === "message") && (detailsContentId || relatedContentId)) {
        return `/messages#${detailsContentId || relatedContentId}`
      }
      return "/admin/comments"
    }

    return null
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-full space-y-6">
      <div className="flex flex-col gap-4 pl-12 md:pl-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-foreground">Logs</h1>
          <p className="text-muted-foreground mt-1">Email and activity logs for the memorial site</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Logging Health</CardTitle>
              <CardDescription>
                Email pipeline health over the last {emailHealth?.windowHours ?? 24} hours
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSendTestEmail}
              disabled={isSendingTestEmail}
            >
              {isSendingTestEmail ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : null}
              Send Test Email
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {healthLoading ? (
            <div className="text-sm text-muted-foreground">Calculating health metrics...</div>
          ) : emailHealth ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Total events</p>
                <p className="text-2xl font-semibold">{emailHealth.total}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  sent {emailHealth.sent} • failed {emailHealth.failed} • mock {emailHealth.mock}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Failure rate</p>
                <p className="text-2xl font-semibold">{emailHealth.failureRate.toFixed(1)}%</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  {emailHealth.failureRate > 5 ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                      <span className="text-red-600">Needs attention</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                      <span className="text-green-600">Healthy</span>
                    </>
                  )}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Avg send duration</p>
                <p className="text-2xl font-semibold">
                  {emailHealth.avgDurationMs !== null ? `${emailHealth.avgDurationMs}ms` : "n/a"}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Timer className="h-3.5 w-3.5" />
                  from logged provider timings
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Last failure</p>
                <p className="truncate text-sm font-medium">
                  {emailHealth.lastFailureMessage || "No failures recorded"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {emailHealth.lastFailureAt
                    ? formatDistanceToNow(new Date(emailHealth.lastFailureAt), { addSuffix: true })
                    : "n/a"}
                </p>
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">No health data available yet.</div>
          )}
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "emails" | "activity")}>
        <TabsList>
          <TabsTrigger value="emails" className="gap-2">
            <Mail className="h-4 w-4" />
            Email Logs
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-2">
            <Activity className="h-4 w-4" />
            Activity Logs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="emails" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Sent Emails</CardTitle>
                <CardDescription>
                  Transactional emails sent through OurEchoes (Resend). Auth emails (magic links,
                  password resets, signup confirmations) are delivered by Supabase and do not appear here.
                </CardDescription>
              </div>
              <Select value={emailFilter} onValueChange={(v) => { setEmailFilter(v); setEmailPage(0); }}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="mock">Mock</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-center py-8 text-muted-foreground">Loading...</div>
              ) : emailLogs.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">No email logs found</div>
              ) : (
                <div className="space-y-3">
                  {emailLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col gap-2 p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => setSelectedEmailLog(log)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          {STATUS_ICONS[log.status]}
                          <div className="min-w-0">
                            <p className="font-medium truncate">{log.subject}</p>
                            <p className="text-sm text-muted-foreground truncate">
                              To: {log.recipient_profile_name || log.recipient_email}
                            </p>
                          </div>
                        </button>
                        <div className="text-right shrink-0">
                          <Badge variant={log.status === "sent" ? "default" : log.status === "failed" ? "destructive" : "secondary"}>
                            {log.status}
                          </Badge>
                          <p className="text-xs text-muted-foreground mt-1">
                            {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <Badge variant="outline">{log.email_type}</Badge>
                        {(typeof log.metadata?.relatedContentType === "string"
                          ? log.metadata.relatedContentType
                          : log.related_content_type) && (
                          <Badge variant="outline">
                            {typeof log.metadata?.relatedContentType === "string"
                              ? log.metadata.relatedContentType
                              : log.related_content_type}
                          </Badge>
                        )}
                        {typeof log.metadata?.provider === "string" && (
                          <Badge variant="outline">{log.metadata.provider}</Badge>
                        )}
                        {typeof log.metadata?.durationMs === "number" && (
                          <span className="text-muted-foreground">{log.metadata.durationMs}ms</span>
                        )}
                        {(() => {
                          const related = getEmailRelatedContent(log)
                          const href = buildContentLink(related.type, related.id, log.metadata || undefined)
                          if (!href) return null
                          return (
                            <Link href={href} className="text-primary underline underline-offset-2">
                              Open related item
                            </Link>
                          )
                        })()}
                        <span className="text-muted-foreground">
                          {format(new Date(log.created_at), "PPpp")}
                        </span>
                      </div>
                      {log.error_message && (
                        <p className="text-xs text-destructive bg-destructive/10 p-2 rounded">
                          Error: {log.error_message}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(emailPage > 0 || emailHasMore) && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Page {emailPage + 1}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEmailPage((p) => Math.max(0, p - 1))}
                      disabled={emailPage === 0}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEmailPage((p) => p + 1)}
                      disabled={!emailHasMore}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>User Activity</CardTitle>
                <CardDescription>Major user actions and system events</CardDescription>
              </div>
              <Select value={activityFilter} onValueChange={(v) => { setActivityFilter(v); setActivityPage(0); }}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actions</SelectItem>
                  <SelectItem value="heart_add">Hearts Added</SelectItem>
                  <SelectItem value="heart_remove">Hearts Removed</SelectItem>
                  <SelectItem value="settings_change">Settings Changes</SelectItem>
                  <SelectItem value="media_upload">Media Uploads</SelectItem>
                  <SelectItem value="media_upload_failed">Media Upload Failures</SelectItem>
                  <SelectItem value="message_submit">Message Submissions</SelectItem>
                  <SelectItem value="message_submit_failed">Message Submission Failures</SelectItem>
                  <SelectItem value="comment_add">Comments Added</SelectItem>
                  <SelectItem value="user_login">Logins</SelectItem>
                  <SelectItem value="user_login_failed">Login Failures</SelectItem>
                  <SelectItem value="user_signup">Account Creations</SelectItem>
                  <SelectItem value="user_signup_failed">Account Creation Failures</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-center py-8 text-muted-foreground">Loading...</div>
              ) : activityLogs.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">No activity logs found</div>
              ) : (
                <div className="space-y-3">
                  {activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col gap-2 p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <Badge className={ACTION_COLORS[log.action] || "bg-gray-100 text-gray-800"}>
                            {formatAction(log.action)}
                          </Badge>
                          <p className="text-sm text-muted-foreground">
                            by{" "}
                            <span
                              className={
                                log.user_display_name === DELETED_USER_DISPLAY_NAME
                                  ? "italic text-muted-foreground"
                                  : "font-medium text-foreground"
                              }
                            >
                              {log.user_display_name || DELETED_USER_DISPLAY_NAME}
                            </span>
                          </p>
                        </div>
                        <p className="text-xs text-muted-foreground shrink-0">
                          {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {log.target_type && (
                          <Badge variant="outline">{log.target_type}</Badge>
                        )}
                        {(() => {
                          const href = buildContentLink(log.target_type, log.target_id, log.details)
                          if (!href) return null
                          return (
                            <Link href={href} className="text-primary underline underline-offset-2">
                              Open item
                            </Link>
                          )
                        })()}
                        {log.details && Object.keys(log.details).length > 0 && (
                          <span className="text-muted-foreground">
                            {JSON.stringify(log.details)}
                          </span>
                        )}
                        {log.content_summary && (
                          <span className="text-muted-foreground">
                            Content: {log.content_summary}
                          </span>
                        )}
                        <span className="text-muted-foreground ml-auto">
                          {format(new Date(log.created_at), "PPpp")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(activityPage > 0 || activityHasMore) && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Page {activityPage + 1}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActivityPage((p) => Math.max(0, p - 1))}
                      disabled={activityPage === 0}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActivityPage((p) => p + 1)}
                      disabled={!activityHasMore}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!selectedEmailLog} onOpenChange={(open) => !open && setSelectedEmailLog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Email Log Details</DialogTitle>
          </DialogHeader>
          {selectedEmailLog && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <p><span className="font-medium">Subject:</span> {selectedEmailLog.subject}</p>
                <p><span className="font-medium">Status:</span> {selectedEmailLog.status}</p>
                <p><span className="font-medium">Recipient:</span> {selectedEmailLog.recipient_email}</p>
                <p><span className="font-medium">Type:</span> {selectedEmailLog.email_type}</p>
                <p className="md:col-span-2"><span className="font-medium">Created:</span> {format(new Date(selectedEmailLog.created_at), "PPpp")}</p>
              </div>
              {selectedEmailLog.error_message ? (
                <div className="rounded-md bg-destructive/10 p-2 text-destructive">
                  <span className="font-medium">Error:</span> {selectedEmailLog.error_message}
                </div>
              ) : null}
              {(() => {
                const related = getEmailRelatedContent(selectedEmailLog)
                const href = buildContentLink(related.type, related.id, selectedEmailLog.metadata || undefined)
                if (!href) return null
                return (
                  <Link href={href} className="inline-block text-primary underline underline-offset-2">
                    Open related item
                  </Link>
                )
              })()}
              <div>
                <p className="mb-1 font-medium">Metadata</p>
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">
                  {JSON.stringify(selectedEmailLog.metadata || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
