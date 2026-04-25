import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Bug, Lightbulb, HelpCircle, User, Clock, Globe, Monitor } from "lucide-react"
import { FeedbackActions } from "@/components/admin/feedback-actions"

export const dynamic = "force-dynamic"

type FeedbackType = "bug" | "suggestion" | "other"
type FeedbackStatus = "new" | "reviewed" | "resolved"

interface Feedback {
  id: string
  user_id: string | null
  type: FeedbackType
  message: string
  page_url: string | null
  user_agent: string | null
  status: FeedbackStatus
  created_at: string
  profiles: { full_name: string; email?: string } | null
}

const typeConfig: Record<FeedbackType, { label: string; icon: typeof Bug; color: string }> = {
  bug: { label: "Bug Report", icon: Bug, color: "bg-red-100 text-red-800 border-red-200" },
  suggestion: { label: "Suggestion", icon: Lightbulb, color: "bg-amber-100 text-amber-800 border-amber-200" },
  other: { label: "Other", icon: HelpCircle, color: "bg-gray-100 text-gray-800 border-gray-200" },
}

const statusConfig: Record<FeedbackStatus, { label: string; color: string }> = {
  new: { label: "New", color: "bg-blue-100 text-blue-800 border-blue-200" },
  reviewed: { label: "Reviewed", color: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  resolved: { label: "Resolved", color: "bg-green-100 text-green-800 border-green-200" },
}

function parseUserAgent(ua: string | null): string {
  if (!ua) return "Unknown"
  
  // Simple browser detection
  if (ua.includes("Chrome") && !ua.includes("Edg")) return "Chrome"
  if (ua.includes("Firefox")) return "Firefox"
  if (ua.includes("Safari") && !ua.includes("Chrome")) return "Safari"
  if (ua.includes("Edg")) return "Edge"
  return "Other browser"
}

export default async function AdminFeedbackPage() {
  const supabase = await createClient()

  const { data: feedback, error } = await supabase
    .from("feedback")
    .select(`
      id,
      user_id,
      type,
      message,
      page_url,
      user_agent,
      status,
      created_at,
      profiles(full_name)
    `)
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching feedback:", error)
  }

  const feedbackItems = (feedback as Feedback[] | null) || []
  const newCount = feedbackItems.filter(f => f.status === "new").length

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl font-semibold text-primary">Feedback</h1>
        <p className="text-muted-foreground">
          View and manage user feedback and bug reports
          {newCount > 0 && (
            <Badge variant="secondary" className="ml-2 bg-blue-100 text-blue-800">
              {newCount} new
            </Badge>
          )}
        </p>
      </div>

      {feedbackItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No feedback received yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {feedbackItems.map((item) => {
            const TypeIcon = typeConfig[item.type].icon
            return (
              <Card key={item.id} className={item.status === "new" ? "border-blue-300 bg-blue-50/30" : ""}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${typeConfig[item.type].color}`}>
                        <TypeIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-base">
                          {typeConfig[item.type].label}
                        </CardTitle>
                        <CardDescription className="flex items-center gap-2 mt-1">
                          <User className="h-3 w-3" />
                          {item.profiles?.full_name || "Anonymous user"}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={statusConfig[item.status].color}>
                        {statusConfig[item.status].label}
                      </Badge>
                      <FeedbackActions feedbackId={item.id} currentStatus={item.status} />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm whitespace-pre-wrap">{item.message}</p>
                  
                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-2 border-t">
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(item.created_at).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                    {item.page_url && (
                      <div className="flex items-center gap-1">
                        <Globe className="h-3 w-3" />
                        <span className="truncate max-w-[200px]" title={item.page_url}>
                          {new URL(item.page_url).pathname}
                        </span>
                      </div>
                    )}
                    {item.user_agent && (
                      <div className="flex items-center gap-1">
                        <Monitor className="h-3 w-3" />
                        {parseUserAgent(item.user_agent)}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
