import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Space Shooter - Epic Shooting Game',
  description: 'Modern space shooting game with progressive difficulty, power-ups, and boss battles',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-black text-white overflow-hidden`}>
        <div className="min-h-screen bg-gradient-to-b from-gray-900 via-black to-gray-900">
          {children}
        </div>
      </body>
    </html>
  )
}