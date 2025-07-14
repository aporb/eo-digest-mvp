import Link from 'next/link'
import { FileText, Zap, Shield, Building, ArrowRight, Clock, Target, BarChart3 } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero Section */}
      <section className="container py-24 md:py-32 lg:py-40">
        <div className="text-center space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl text-balance">
              Executive Orders
              <span className="block text-gradient">Digest</span>
            </h1>
            <p className="mx-auto max-w-2xl text-lg text-muted-foreground md:text-xl text-pretty">
              AI-powered intelligence for government contractors. Get 30-minute analysis of every Executive Order 
              with business impact, compliance requirements, and strategic opportunities.
            </p>
          </div>
          
          <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
            <Link
              href="/digest"
              className="btn-primary inline-flex items-center gap-2 text-lg px-8 py-4 h-auto"
            >
              View Latest EOs
              <ArrowRight className="h-5 w-5" />
            </Link>
            <Link
              href="/auth"
              className="btn-outline inline-flex items-center gap-2 text-lg px-8 py-4 h-auto"
            >
              Get Started
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="container py-24 md:py-32">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
            Why EO Digest?
          </h2>
          <p className="mx-auto max-w-2xl text-muted-foreground md:text-lg">
            Transform complex federal policy into actionable business intelligence. Never miss an opportunity or compliance requirement again.
          </p>
        </div>
        
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          <FeatureCard
            icon={<Clock className="h-10 w-10" />}
            title="30-Minute Analysis"
            description="Get comprehensive AI-powered analysis within 30 minutes of every Executive Order publication."
          />
          <FeatureCard
            icon={<Building className="h-10 w-10" />}
            title="GovCon Focus"
            description="Specialized analysis for government contractors with business impact and opportunity identification."
          />
          <FeatureCard
            icon={<Shield className="h-10 w-10" />}
            title="Compliance Alerts"
            description="Never miss mandatory requirements, deadlines, or regulatory changes that affect your contracts."
          />
          <FeatureCard
            icon={<BarChart3 className="h-10 w-10" />}
            title="Strategic Intelligence"
            description="Multi-layered analysis covering policy implications, stakeholder impact, and implementation requirements."
          />
        </div>
      </section>

      {/* Use Cases Section */}
      <section className="container py-24 md:py-32 bg-muted/50">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
            Analysis Types
          </h2>
          <p className="mx-auto max-w-2xl text-muted-foreground md:text-lg">
            Five specialized analysis types powered by advanced AI to give you complete intelligence on every Executive Order.
          </p>
        </div>
        
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          <UseCaseCard
            title="Executive Summary"
            description="Get the key points, policy changes, and strategic implications in clear, executive-level language."
            examples={["Key provisions", "Affected stakeholders", "Implementation timeline"]}
          />
          <UseCaseCard
            title="GovCon Business Impact"
            description="Identify new opportunities, risks, and competitive advantages for government contractors."
            examples={["Contract opportunities", "Market shifts", "Competitive positioning"]}
          />
          <UseCaseCard
            title="Compliance Requirements"
            description="Extract mandatory requirements, deadlines, and potential penalties to ensure full compliance."
            examples={["Legal obligations", "Key deadlines", "Enforcement mechanisms"]}
          />
          <UseCaseCard
            title="Policy Analysis"
            description="Deep dive into political context, stakeholder impacts, and long-term policy implications."
            examples={["Historical precedents", "Stakeholder mapping", "Political feasibility"]}
          />
          <UseCaseCard
            title="Technical Implementation"
            description="Understand systems requirements, process changes, and resource needs for implementation."
            examples={["Technology needs", "Process workflows", "Resource planning"]}
          />
        </div>
      </section>

      {/* CTA Section */}
      <section className="container py-24 md:py-32">
        <div className="text-center space-y-8">
          <div className="space-y-4">
            <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
              Ready to stay ahead?
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground md:text-lg">
              Join government contractors, policy analysts, and business leaders who rely on EO Digest for critical federal intelligence.
            </p>
          </div>
          
          <Link
            href="/auth"
            className="btn-primary inline-flex items-center gap-2 text-lg px-8 py-4 h-auto"
          >
            Get Early Access
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8 md:py-12">
        <div className="container flex flex-col items-center gap-4 md:flex-row md:justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <span className="font-semibold">EO Digest</span>
          </div>
          <p className="text-sm text-muted-foreground">
            © 2024 EO Digest. Executive Orders intelligence for government professionals.
          </p>
        </div>
      </footer>
    </div>
  )
}

function FeatureCard({ 
  icon, 
  title, 
  description 
}: { 
  icon: React.ReactNode
  title: string
  description: string 
}) {
  return (
    <div className="card p-6 text-center space-y-4 hover:shadow-lg transition-shadow">
      <div className="flex justify-center text-primary">
        {icon}
      </div>
      <div className="space-y-2">
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}

function UseCaseCard({ 
  title, 
  description, 
  examples 
}: { 
  title: string
  description: string
  examples: string[]
}) {
  return (
    <div className="card p-6 space-y-4 hover:shadow-lg transition-shadow">
      <div className="space-y-2">
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-2">
        <h4 className="text-sm font-medium text-muted-foreground">Examples:</h4>
        <ul className="space-y-1">
          {examples.map((example, index) => (
            <li key={index} className="text-sm flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-primary" />
              {example}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}