"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { Check, Copy, Download, QrCode, RefreshCw, Share2, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { generateQrSvg } from "@/lib/qr/qr-svg.mjs"
import { getFamilyInviteUrlAction, rotateFamilyInviteUrlAction } from "@/app/actions/family-invite"

type ShareServiceKitModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  siteSlug: string
  memorialName: string
  justPublished?: boolean
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function ShareServiceKitModal({
  open,
  onOpenChange,
  siteId,
  siteSlug,
  memorialName,
  justPublished = false,
}: ShareServiceKitModalProps) {
  const memorialUrl = `https://${siteSlug}.ourechoes.org`
  const defaultShareText = useMemo(
    () =>
      `We have created an online memorial space to celebrate the life of ${memorialName}. Feel free to visit, look through photographs, and share your own memories or tributes:\n\n${memorialUrl}`,
    [memorialName, memorialUrl],
  )
  const defaultEmailText = useMemo(
    () =>
      `Dear family and friends,\n\nWe've put together an online memorial for ${memorialName} so everyone can gather photos, stories, and messages in one calm place:\n\n${memorialUrl}\n\nThank you for helping us remember ${memorialName}.`,
    [memorialName, memorialUrl],
  )

  const [whatsappCopy, setWhatsappCopy] = useState(defaultShareText)
  const [emailCopy, setEmailCopy] = useState(defaultEmailText)
  const [familyInviteUrl, setFamilyInviteUrl] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [isRotating, startRotating] = useTransition()

  useEffect(() => {
    setWhatsappCopy(defaultShareText)
    setEmailCopy(defaultEmailText)
  }, [defaultShareText, defaultEmailText])

  useEffect(() => {
    if (!open || familyInviteUrl) return
    let cancelled = false
    getFamilyInviteUrlAction({ siteId, siteSlug })
      .then((res) => {
        if (cancelled) return
        if (res.ok) {
          setFamilyInviteUrl(res.url)
          setInviteError(null)
        } else {
          setInviteError(res.error)
        }
      })
      .catch(() => {
        if (!cancelled) setInviteError("Could not load family invite link.")
      })
    return () => {
      cancelled = true
    }
  }, [open, familyInviteUrl, siteId, siteSlug])

  const qrSvg = useMemo(
    () =>
      generateQrSvg(memorialUrl, {
        pixelSize: 280,
        margin: 4,
        darkColor: "#3a2d21",
        lightColor: "#fdfbf7",
      }).svg,
    [memorialUrl],
  )

  async function copyText(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      toast.success(`${label} copied`)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      toast.error("Could not copy automatically — please copy the text manually.")
    }
  }

  function handleDownloadSvg() {
    const svgLarge = generateQrSvg(memorialUrl, {
      pixelSize: 1000,
      margin: 4,
      darkColor: "#2a2017",
      lightColor: "#ffffff",
    }).svg
    downloadBlob(
      new Blob([svgLarge], { type: "image/svg+xml;charset=utf-8" }),
      `${siteSlug}-memorial-qr.svg`,
    )
  }

  async function handleDownloadPng() {
    const svgLarge = generateQrSvg(memorialUrl, {
      pixelSize: 1200,
      margin: 4,
      darkColor: "#2a2017",
      lightColor: "#ffffff",
    }).svg
    const svgBlob = new Blob([svgLarge], { type: "image/svg+xml;charset=utf-8" })
    const url = URL.createObjectURL(svgBlob)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = url
      })
      const canvas = document.createElement("canvas")
      canvas.width = 1200
      canvas.height = 1200
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("Canvas unsupported")
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, 1200, 1200)
      ctx.drawImage(img, 0, 0, 1200, 1200)
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png"),
      )
      if (!pngBlob) throw new Error("PNG export failed")
      downloadBlob(pngBlob, `${siteSlug}-memorial-qr.png`)
    } catch {
      toast.error("PNG export unavailable — use Download SVG for print shops.")
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  function handleRotateFamilyInvite() {
    startRotating(async () => {
      const res = await rotateFamilyInviteUrlAction({ siteId, siteSlug })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setFamilyInviteUrl(res.url)
      toast.success("Generated a fresh Family Invite link (previous link deactivated).")
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-2xl font-medium text-primary">
            <Share2 className="h-5 w-5" />
            {justPublished ? "Memorial Published — Share & Service Kit" : "Share & Service Kit"}
          </DialogTitle>
          <DialogDescription>
            Share <span className="font-mono">{siteSlug}.OurEchoes.org</span> with family and friends, download a
            print-ready funeral program QR code, or send a family-circle invite link.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="messages" className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-3">
            <TabsTrigger value="messages">WhatsApp &amp; Email</TabsTrigger>
            <TabsTrigger value="qr">Service QR Code</TabsTrigger>
            <TabsTrigger value="family">Family Invite Link</TabsTrigger>
          </TabsList>

          <TabsContent value="messages" className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="kit-whatsapp">WhatsApp / SMS message</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText("whatsapp", whatsappCopy, "WhatsApp/SMS message")}
                >
                  {copiedKey === "whatsapp" ? (
                    <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Copy text
                </Button>
              </div>
              <Textarea
                id="kit-whatsapp"
                rows={4}
                value={whatsappCopy}
                onChange={(e) => setWhatsappCopy(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="kit-email">Email invitation</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText("email", emailCopy, "Email invitation")}
                >
                  {copiedKey === "email" ? (
                    <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Copy email
                </Button>
              </div>
              <Textarea
                id="kit-email"
                rows={5}
                value={emailCopy}
                onChange={(e) => setEmailCopy(e.target.value)}
              />
            </div>
          </TabsContent>

          <TabsContent value="qr" className="space-y-4">
            <div className="flex flex-col items-center gap-4 rounded-xl border border-gold/25 bg-secondary/35 p-6 text-center sm:flex-row sm:text-left">
              <div
                className="shrink-0 overflow-hidden rounded-lg border border-gold/30 bg-[#fdfbf7] p-2 shadow-sm"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="space-y-3">
                <div>
                  <h3 className="flex items-center justify-center gap-1.5 font-medium text-foreground sm:justify-start">
                    <QrCode className="h-4 w-4 text-primary" /> Print-ready QR code
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Add to printed orders of service, reception welcome cards, or table signs so guests can view
                    tributes and add photos from their phones.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Button type="button" size="sm" onClick={handleDownloadSvg}>
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download SVG (Print)
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handleDownloadPng}>
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download PNG (1200px)
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="family" className="space-y-4">
            <div className="space-y-2 rounded-xl border border-gold/25 bg-secondary/35 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Users className="h-4 w-4 text-primary" />
                Reusable Family Circle Invite Link
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Anyone who opens this link and signs in is added to the memorial&apos;s family circle (
                <code>is_family = true</code>), unlocking family-only memories and allowing their tributes to publish
                directly without waiting in moderation.
              </p>
              {inviteError ? (
                <p className="text-xs text-destructive">{inviteError}</p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    readOnly
                    value={familyInviteUrl ?? "Generating link..."}
                    aria-label="Reusable family invite link"
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={!familyInviteUrl}
                    onClick={() =>
                      familyInviteUrl &&
                      copyText("family-invite", familyInviteUrl, "Family invite link")
                    }
                  >
                    {copiedKey === "family-invite" ? (
                      <Check className="mr-1.5 h-3.5 w-3.5" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Copy link
                  </Button>
                </div>
              )}
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isRotating}
                  onClick={handleRotateFamilyInvite}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  {isRotating ? "Resetting..." : "Reset & invalidate old invite link"}
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
