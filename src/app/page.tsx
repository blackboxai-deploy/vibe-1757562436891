'use client'

import React from 'react'
import ShootingGame from '@/components/ShootingGame'

export default function Home() {
  return (
    <main className="min-h-screen bg-black">
      <div className="relative w-full h-screen overflow-hidden">
        <ShootingGame />
      </div>
    </main>
  )
}