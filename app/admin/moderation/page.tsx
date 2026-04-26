"use client"

import { ModerationQueue } from "@/components/admin/moderation-queue"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import Link from "next/link"

export default function ModerationPage() {
  return (
    <div className="space-y-6">
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg text-amber-900">Moderation policy reminder</CardTitle>
          <CardDescription className="text-amber-800">
            Abuse is not tolerated. Platform Owner/Admin may suspend accounts immediately while review continues.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/platform-admin/moderation/accounts">Account moderation queue</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/platform-admin/reporting/media">Media usage reporting</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/acceptable-use">Acceptable Use policy</Link>
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm">
            <Link href="/platform-admin/logs">Open moderation logs</Link>
        </Button>
      </div>
      <ModerationQueue />
    </div>
  )
}
