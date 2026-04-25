"use client"

import { useState, useTransition, useEffect } from "react"
import { Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { toggleHeart, getHeartData, type ContentType, type HeartData } from "@/app/actions/hearts"
import { cn } from "@/lib/utils"

interface HeartButtonProps {
  contentType: ContentType
  contentId: string
  initialData: HeartData
  size?: "sm" | "md"
  className?: string
}

export function HeartButton({
  contentType,
  contentId,
  initialData,
  size = "md",
  className,
}: HeartButtonProps) {
  const [data, setData] = useState<HeartData>(initialData)
  const [isPending, startTransition] = useTransition()
  const [isPopoverOpen, setIsPopoverOpen] = useState(false)

  // Sync with initialData when it changes from parent
  useEffect(() => {
    setData(initialData)
  }, [initialData])

  const handleToggle = () => {
    // Optimistic update
    setData((prev) => ({
      ...prev,
      hasHearted: !prev.hasHearted,
      count: prev.hasHearted ? prev.count - 1 : prev.count + 1,
    }))

    startTransition(async () => {
      const result = await toggleHeart(contentType, contentId)
      if (!result.success) {
        // Revert on error
        setData((prev) => ({
          ...prev,
          hasHearted: !prev.hasHearted,
          count: prev.hasHearted ? prev.count - 1 : prev.count + 1,
        }))
      } else {
        // Fetch fresh data to get updated users list
        const freshData = await getHeartData(contentType, contentId)
        setData(freshData)
      }
    })
  }

  const iconSize = size === "sm" ? "h-4 w-4" : "h-5 w-5"
  const buttonSize = size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-sm"

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleToggle}
        disabled={isPending}
        className={cn(
          buttonSize,
          "gap-1.5 transition-colors",
          data.hasHearted
            ? "text-red-500 hover:text-red-600 hover:bg-red-50"
            : "text-muted-foreground hover:text-red-500 hover:bg-red-50"
        )}
        aria-label={data.hasHearted ? "Remove heart" : "Add heart"}
      >
        <Heart
          className={cn(
            iconSize,
            "transition-all",
            data.hasHearted && "fill-current",
            isPending && "animate-pulse"
          )}
        />
        {data.count > 0 && <span>{data.count}</span>}
      </Button>

      {data.count > 0 && (
        <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Who?
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-2" align="start">
            <ul className="space-y-1 max-h-32 overflow-y-auto">
              {data.users.map((user) => (
                <li key={user.id} className="text-sm">
                  {user.full_name}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}
