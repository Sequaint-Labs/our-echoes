"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Image, FileText, MessageSquare, TrendingUp, Eye } from "lucide-react"
import { format, subDays, startOfDay, endOfDay } from "date-fns"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts"

type Stats = {
  totalUsers: number
  totalMedia: number
  totalMessages: number
  totalComments: number
  pendingModeration: number
  recentSignups: number
}

type DailyVisit = {
  date: string
  visits: number
}

type ContentByDay = {
  date: string
  media: number
  messages: number
}

export default function AnalyticsPage() {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    totalMedia: 0,
    totalMessages: 0,
    totalComments: 0,
    pendingModeration: 0,
    recentSignups: 0,
  })
  const [dailyVisits, setDailyVisits] = useState<DailyVisit[]>([])
  const [contentByDay, setContentByDay] = useState<ContentByDay[]>([])
  const [dateRange, setDateRange] = useState("7")
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  const fetchAnalytics = useCallback(async () => {
    setLoading(true)
    const days = parseInt(dateRange)
    const startDate = startOfDay(subDays(new Date(), days))
    const endDate = endOfDay(new Date())

    // Fetch counts
    const [
      usersRes,
      mediaRes,
      messagesRes,
      commentsRes,
      pendingMediaRes,
      pendingMessagesRes,
      recentUsersRes,
    ] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("media").select("id", { count: "exact", head: true }).eq("status", "approved"),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", "approved"),
      supabase.from("comments").select("id", { count: "exact", head: true }).eq("status", "approved"),
      supabase.from("media").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", startDate.toISOString()),
    ])

    setStats({
      totalUsers: usersRes.count || 0,
      totalMedia: mediaRes.count || 0,
      totalMessages: messagesRes.count || 0,
      totalComments: commentsRes.count || 0,
      pendingModeration: (pendingMediaRes.count || 0) + (pendingMessagesRes.count || 0),
      recentSignups: recentUsersRes.count || 0,
    })

    // Fetch daily analytics
    const { data: analyticsData } = await supabase
      .from("site_analytics")
      .select("date, page_views")
      .gte("date", format(startDate, "yyyy-MM-dd"))
      .lte("date", format(endDate, "yyyy-MM-dd"))
      .order("date", { ascending: true })

    // Generate daily visits data (fill missing days with 0)
    const visitsMap = new Map(analyticsData?.map((d) => [d.date, d.page_views]) || [])
    const dailyVisitsData: DailyVisit[] = []
    for (let i = days; i >= 0; i--) {
      const date = format(subDays(new Date(), i), "yyyy-MM-dd")
      dailyVisitsData.push({
        date: format(subDays(new Date(), i), "MMM d"),
        visits: visitsMap.get(date) || 0,
      })
    }
    setDailyVisits(dailyVisitsData)

    // Fetch content creation by day
    const { data: mediaByDay } = await supabase
      .from("media")
      .select("created_at")
      .gte("created_at", startDate.toISOString())
      .lte("created_at", endDate.toISOString())

    const { data: messagesByDay } = await supabase
      .from("messages")
      .select("created_at")
      .gte("created_at", startDate.toISOString())
      .lte("created_at", endDate.toISOString())

    // Group by day
    const contentMap = new Map<string, { media: number; messages: number }>()
    for (let i = days; i >= 0; i--) {
      const date = format(subDays(new Date(), i), "yyyy-MM-dd")
      contentMap.set(date, { media: 0, messages: 0 })
    }

    mediaByDay?.forEach((m) => {
      const date = format(new Date(m.created_at), "yyyy-MM-dd")
      const existing = contentMap.get(date)
      if (existing) {
        existing.media++
      }
    })

    messagesByDay?.forEach((m) => {
      const date = format(new Date(m.created_at), "yyyy-MM-dd")
      const existing = contentMap.get(date)
      if (existing) {
        existing.messages++
      }
    })

    const contentData: ContentByDay[] = Array.from(contentMap.entries()).map(([date, counts]) => ({
      date: format(new Date(date), "MMM d"),
      ...counts,
    }))
    setContentByDay(contentData)

    setLoading(false)
  }, [supabase, dateRange])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  return (
    <div className="mx-auto w-full min-w-0 max-w-full space-y-8">
      <div className="flex flex-col gap-4 pl-12 md:pl-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl text-foreground">Analytics</h1>
          <p className="text-muted-foreground mt-1">Memorial site usage and statistics</p>
        </div>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-full sm:w-[180px] sm:shrink-0">
            <SelectValue placeholder="Select range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary Cards */}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : stats.totalUsers}</div>
            <p className="text-xs text-muted-foreground">
              +{stats.recentSignups} in the last {dateRange} days
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Photos & Videos</CardTitle>
            <Image className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : stats.totalMedia}</div>
            <p className="text-xs text-muted-foreground">Approved media items</p>
          </CardContent>
        </Card>
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Messages & Tributes</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : stats.totalMessages}</div>
            <p className="text-xs text-muted-foreground">Approved messages</p>
          </CardContent>
        </Card>
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Comments</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : stats.totalComments}</div>
            <p className="text-xs text-muted-foreground">Community engagement</p>
          </CardContent>
        </Card>
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? "—" : stats.pendingModeration}</div>
            <p className="text-xs text-muted-foreground">Items awaiting moderation</p>
          </CardContent>
        </Card>
        <Card className="min-w-0 max-w-full">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Page Views</CardTitle>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? "—" : dailyVisits.reduce((sum, d) => sum + d.visits, 0)}
            </div>
            <p className="text-xs text-muted-foreground">In the last {dateRange} days</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts — Recharts needs min-w-0 + overflow containment or it can expand past padded main */}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="min-w-0 max-w-full overflow-hidden">
          <CardHeader>
            <CardTitle>Daily Page Views</CardTitle>
            <CardDescription>Site visits over time</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0 overflow-hidden">
            <div className="h-[300px] w-full min-w-0 max-w-full">
              {loading ? (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  Loading...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailyVisits}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="visits"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ fill: "hsl(var(--primary))" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 max-w-full overflow-hidden">
          <CardHeader>
            <CardTitle>Content Submissions</CardTitle>
            <CardDescription>New media and messages by day</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0 overflow-hidden">
            <div className="h-[300px] w-full min-w-0 max-w-full">
              {loading ? (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  Loading...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={contentByDay}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                    <Bar dataKey="media" name="Media" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="messages" name="Messages" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
