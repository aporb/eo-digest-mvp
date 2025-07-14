import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: {
    default: 'EO Digest',
    template: '%s | EO Digest'
  },
  description: 'Executive Orders Digest - AI-powered intelligence for government contractors and policy professionals',
  keywords: [
    'executive orders',
    'federal policy',
    'government contracting',
    'policy analysis',
    'compliance requirements',
    'federal register',
    'AI analysis',
    'govcon intelligence'
  ],
  authors: [
    {
      name: 'EO Digest Team',
      url: 'https://eo-digest.com'
    }
  ],
  creator: 'EO Digest Team',
  publisher: 'EO Digest',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL('https://eo-digest.vercel.app'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://eo-digest.vercel.app',
    title: 'EO Digest - Executive Orders Intelligence',
    description: 'AI-powered analysis of federal Executive Orders for government contractors and policy professionals',
    siteName: 'EO Digest',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'EO Digest - Executive Orders Intelligence'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EO Digest - Executive Orders Intelligence',
    description: 'AI-powered analysis of federal Executive Orders',
    creator: '@eo_digest',
    images: ['/og-image.jpg']
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    google: 'your-google-verification-code',
    yandex: 'your-yandex-verification-code',
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className={`${inter.className} h-full antialiased`}>
        <div className="relative min-h-full">
          {/* Background gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 -z-10" />
          
          {/* Main content */}
          <main className="relative z-10">
            {children}
          </main>
        </div>
      </body>
    </html>
  )
}