import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { GoldFlourish } from "@/components/gold-flourish"
import { HydrangeaCorner } from "@/components/hydrangea-decoration"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { Heart, Camera, Clock } from "lucide-react"

export const metadata = {
  title: "About | Our Echoes",
  description: "Learn about Our Echoes and how the platform helps families celebrate memorial stories.",
}

type AboutPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function AboutPage({ searchParams }: AboutPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  if (!siteContext.site) {
    return (
      <div className="py-8 md:py-12">
        <div className="container mx-auto max-w-4xl px-4 space-y-6">
          <div className="text-center">
            <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">About Our Echoes</h1>
            <p className="text-muted-foreground">
              A free, respectful platform for creating memorial sites and sharing memories.
            </p>
          </div>
          <Card className="border-gold/20">
            <CardContent className="space-y-3 p-6 text-muted-foreground">
              <p>
                Our Echoes helps families create memorial spaces with template-first setup, site-level administration,
                and dignity-first support options.
              </p>
              <p>
                Start with a template, invite contributors, and preserve stories, photos, and milestones in one place.
              </p>
            </CardContent>
          </Card>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
              <Link href="/create">
                <Heart className="w-5 h-5 mr-2" />
                Create Memorial
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/?site=legacy">
                <Camera className="w-5 h-5 mr-2" />
                Preview Template
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/our-story">
                <Clock className="w-5 h-5 mr-2" />
                Read Our Story
              </Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            About Peter
          </h1>
          <p className="text-muted-foreground">
            A life of love, laughter, and lasting impact
          </p>
        </div>
        
        {/* Main Content */}
        <div className="max-w-4xl mx-auto">
          {/* Portrait and intro */}
          <div className="flex flex-col md:flex-row gap-8 mb-12 items-center">
            <div className="relative">
              <div className="w-64 h-64 md:w-80 md:h-80 rounded-lg overflow-hidden border-4 border-gold/30 shadow-xl">
                <Image
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Peter-Nelson-Portrait-UGXHR3CMroNC9S96rEZDdEEzu43FNH.png"
                  alt="Peter Norman Tudhope Nelson"
                  width={320}
                  height={320}
                  className="object-cover w-full h-full"
                  priority
                />
              </div>
              <HydrangeaCorner position="bottom-right" className="opacity-50" />
            </div>
            
            <div className="flex-1 text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-semibold text-primary mb-2">
                Peter Norman Tudhope Nelson
              </h2>
              <p className="text-lg text-muted-foreground mb-4">
                14 June 1952 - 24 March 2026
              </p>
              <GoldFlourish variant="ornate" className="max-w-xs mx-auto md:mx-0" />
              <p className="text-muted-foreground mt-4 leading-relaxed">
                Peter was a devoted husband, loving father, and cherished friend to many. 
                His warmth, wisdom, and unwavering kindness touched the lives of everyone 
                who had the privilege of knowing him.
              </p>
            </div>
          </div>
          
          {/* Prayer / Poem from the booklet */}
          <Card className="border-gold/20 mb-12 relative overflow-hidden">
            <HydrangeaCorner position="bottom-left" className="opacity-30" />
            <HydrangeaCorner position="bottom-right" className="opacity-30" />
            <CardContent className="p-8 md:p-12">
              <h3 className="text-xl md:text-2xl font-semibold text-primary text-center mb-6">
                Build Me a Son
              </h3>
              <div className="prose prose-lg max-w-2xl mx-auto text-center text-muted-foreground italic">
                <p className="mb-4">
                  Build me a son, O Lord, who will be strong enough to know when he is weak, 
                  and brave enough to face himself when he is afraid; one who will be proud 
                  and unbending in honest defeat, and humble and gentle in victory.
                </p>
                <p className="mb-4">
                  Build me a son whose wishbone will not be where his backbone should be; 
                  a son who will know Thee and that to know himself is the foundation stone of knowledge.
                </p>
                <p className="mb-4">
                  Lead him, I pray, not in the path of ease and comfort, but under the stress 
                  and spur of difficulties and challenge. Here let him learn to stand up in the storm; 
                  here let him learn compassion for those who fail.
                </p>
                <p className="mb-4">
                  Build me a son whose heart will be clear, whose goal will be high; a son who will 
                  master himself before he seeks to master other men; one who will learn to laugh, 
                  yet never forget how to weep; one who will reach into the future, yet never forget the past.
                </p>
                <p>
                  And after all these things are his, add, I pray, enough of a sense of humour, 
                  so that he may always be serious, yet never take himself too seriously. Give him humility, 
                  so that he may always remember the simplicity of true greatness, the open mind of true wisdom, 
                  the meekness of true strength.
                </p>
                <p className="mt-6 text-sm not-italic text-muted-foreground/70">
                  — General Douglas MacArthur
                </p>
              </div>
            </CardContent>
          </Card>
          
          {/* Family */}
          <div className="mb-12">
            <h3 className="text-xl md:text-2xl font-semibold text-primary text-center mb-6">
              Beloved Family
            </h3>
            <GoldFlourish className="max-w-xs mx-auto mb-6" />
            <div className="text-center text-muted-foreground">
              <p className="text-lg mb-4">
                Peter is survived by his loving wife <strong className="text-primary">Elaine</strong> 
                {" "}and their children <strong className="text-primary">Bryan</strong>, 
                {" "}<strong className="text-primary">Nadine</strong>, and <strong className="text-primary">John</strong>.
              </p>
              <p className="text-muted-foreground/80">
                Together, they invite you to join them in celebrating Peter&apos;s life 
                and the lasting legacy of love he leaves behind.
              </p>
            </div>
          </div>
          
          {/* Service Details */}
          <Card className="border-gold/20 mb-12 bg-secondary/30">
            <CardContent className="p-8 text-center">
              <h3 className="text-xl font-semibold text-primary mb-4">
                Celebration of Life
              </h3>
              <p className="text-lg text-muted-foreground mb-2">
                <strong>Monday, 30 March 2026</strong>
              </p>
              <p className="text-muted-foreground mb-2">
                11:00 AM - 12:30 PM
              </p>
              <p className="text-muted-foreground mb-4">
                The Riverside Manor<br />
                101 Leeuwkop Rd, Sunninghill, Sandton
              </p>
              <p className="text-sm text-muted-foreground/70 italic">
                A simple ceremony followed by time to share memories together over refreshments.
              </p>
            </CardContent>
          </Card>
          
          {/* CTAs */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
              <Link href={`/contribute${siteQuery}`}>
                <Heart className="w-5 h-5 mr-2" />
                Share a Memory
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/gallery${siteQuery}`}>
                <Camera className="w-5 h-5 mr-2" />
                View Gallery
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/timeline${siteQuery}`}>
                <Clock className="w-5 h-5 mr-2" />
                Life Timeline
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
