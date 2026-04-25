import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { format } from "date-fns"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { page } = await request.json()
    
    const today = format(new Date(), "yyyy-MM-dd")
    
    // Try to update existing record for today
    const { data: existing } = await supabase
      .from("site_analytics")
      .select("id, page_views")
      .eq("date", today)
      .single()
    
    if (existing) {
      await supabase
        .from("site_analytics")
        .update({ 
          page_views: existing.page_views + 1,
          unique_visitors: existing.page_views + 1 // Simplified - in production use proper tracking
        })
        .eq("id", existing.id)
    } else {
      await supabase
        .from("site_analytics")
        .insert({
          date: today,
          page_views: 1,
          unique_visitors: 1,
        })
    }
    
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to track" }, { status: 500 })
  }
}
