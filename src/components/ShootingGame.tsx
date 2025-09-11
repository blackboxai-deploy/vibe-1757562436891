'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'

// Game Constants
const GAME_WIDTH = 800
const GAME_HEIGHT = 600
const PLAYER_SPEED = 300
const BULLET_SPEED = 500
const ENEMY_SPEED = 150
const ENEMY_BULLET_SPEED = 250

// Game States
enum GameState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER'
}

// Entity Types
interface Position {
  x: number
  y: number
}

interface Velocity {
  x: number
  y: number
}

class GameObject {
  position: Position
  velocity: Velocity
  width: number
  height: number
  active: boolean

  constructor(x: number, y: number, width: number, height: number) {
    this.position = { x, y }
    this.velocity = { x: 0, y: 0 }
    this.width = width
    this.height = height
    this.active = true
  }

  update(deltaTime: number) {
    this.position.x += this.velocity.x * deltaTime
    this.position.y += this.velocity.y * deltaTime
  }

  getBounds() {
    return {
      left: this.position.x,
      right: this.position.x + this.width,
      top: this.position.y,
      bottom: this.position.y + this.height,
      centerX: this.position.x + this.width / 2,
      centerY: this.position.y + this.height / 2
    }
  }

  collidesWith(other: GameObject): boolean {
    const bounds1 = this.getBounds()
    const bounds2 = other.getBounds()
    
    return !(bounds1.right < bounds2.left || 
             bounds1.left > bounds2.right || 
             bounds1.bottom < bounds2.top || 
             bounds1.top > bounds2.bottom)
  }
}

class Player extends GameObject {
  health: number
  maxHealth: number
  weaponLevel: number
  shieldActive: boolean
  shieldTime: number
  invulnerable: boolean
  invulnerableTime: number

  constructor(x: number, y: number) {
    super(x, y, 50, 40)
    this.health = 3
    this.maxHealth = 3
    this.weaponLevel = 1
    this.shieldActive = false
    this.shieldTime = 0
    this.invulnerable = false
    this.invulnerableTime = 0
  }

  update(deltaTime: number) {
    super.update(deltaTime)
    
    if (this.shieldTime > 0) {
      this.shieldTime -= deltaTime
      if (this.shieldTime <= 0) {
        this.shieldActive = false
      }
    }

    if (this.invulnerableTime > 0) {
      this.invulnerableTime -= deltaTime
      if (this.invulnerableTime <= 0) {
        this.invulnerable = false
      }
    }
  }

  takeDamage() {
    if (this.invulnerable || this.shieldActive) return false
    
    this.health--
    this.invulnerable = true
    this.invulnerableTime = 2000 // 2 seconds of invulnerability
    return true
  }

  activateShield(duration: number) {
    this.shieldActive = true
    this.shieldTime = duration
  }

  upgradeWeapon() {
    this.weaponLevel = Math.min(this.weaponLevel + 1, 3)
  }

  heal() {
    this.health = Math.min(this.health + 1, this.maxHealth)
  }
}

class Enemy extends GameObject {
  health: number
  fireRate: number
  lastFireTime: number
  points: number
  type: string

  constructor(x: number, y: number, type: string = 'basic') {
    super(x, y, 40, 30)
    this.type = type
    this.fireRate = 1000 + Math.random() * 2000 // Random fire rate
    this.lastFireTime = 0
    
    switch (type) {
      case 'fast':
        this.health = 1
        this.points = 150
        this.velocity.y = ENEMY_SPEED * 1.5
        this.width = 35
        this.height = 25
        break
      case 'heavy':
        this.health = 3
        this.points = 300
        this.velocity.y = ENEMY_SPEED * 0.7
        this.width = 60
        this.height = 45
        break
      case 'boss':
        this.health = 15
        this.points = 1000
        this.velocity.y = ENEMY_SPEED * 0.3
        this.width = 100
        this.height = 80
        break
      default:
        this.health = 2
        this.points = 100
        this.velocity.y = ENEMY_SPEED
    }
  }

  update(deltaTime: number) {
    super.update(deltaTime)
    this.lastFireTime += deltaTime
  }

  canFire(): boolean {
    return this.lastFireTime >= this.fireRate
  }

  fire(): void {
    this.lastFireTime = 0
  }

  takeDamage(): boolean {
    this.health--
    return this.health <= 0
  }
}

class Bullet extends GameObject {
  damage: number
  isPlayerBullet: boolean

  constructor(x: number, y: number, isPlayerBullet: boolean = true) {
    super(x, y, 4, 10)
    this.damage = 1
    this.isPlayerBullet = isPlayerBullet
    this.velocity.y = isPlayerBullet ? -BULLET_SPEED : ENEMY_BULLET_SPEED
  }
}

class PowerUp extends GameObject {
  type: string
  duration: number

  constructor(x: number, y: number, type: string) {
    super(x, y, 25, 25)
    this.type = type
    this.velocity.y = 100
    this.duration = type === 'health' ? 0 : 5000 // 5 seconds for temporary powerups
  }
}

class Particle extends GameObject {
  life: number
  maxLife: number
  color: string

  constructor(x: number, y: number, vx: number, vy: number, life: number, color: string) {
    super(x, y, 2, 2)
    this.velocity.x = vx
    this.velocity.y = vy
    this.life = life
    this.maxLife = life
    this.color = color
  }

  update(deltaTime: number) {
    super.update(deltaTime)
    this.life -= deltaTime
    this.active = this.life > 0
  }

  getAlpha(): number {
    return this.life / this.maxLife
  }
}

const ShootingGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | undefined>(undefined)
  const lastTimeRef = useRef<number>(0)
  
  // Game State
  const [gameState, setGameState] = useState<GameState>(GameState.MENU)
  const [score, setScore] = useState(0)
  const [level, setLevel] = useState(1)
  const [highScore, setHighScore] = useState(() => {
    if (typeof window !== 'undefined') {
      return parseInt(localStorage.getItem('spaceShooterHighScore') || '0')
    }
    return 0
  })

  // Game Objects
  const gameObjectsRef = useRef({
    player: new Player(GAME_WIDTH / 2 - 25, GAME_HEIGHT - 60),
    enemies: [] as Enemy[],
    bullets: [] as Bullet[],
    powerUps: [] as PowerUp[],
    particles: [] as Particle[]
  })

  // Game Timers
  const gameTimersRef = useRef({
    enemySpawnTimer: 0,
    enemySpawnRate: 2000,
    waveTimer: 0,
    powerUpSpawnTimer: 0
  })

  // Input State
  const keysRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
    firing: false
  })

  // Mouse State
  const mouseRef = useRef({
    x: GAME_WIDTH / 2,
    y: GAME_HEIGHT / 2,
    isDown: false
  })

  // Active Power-ups
  const [activePowerUps, setActivePowerUps] = useState<{[key: string]: number}>({})

  // Audio Context
  const audioContextRef = useRef<AudioContext | null>(null)

  // Initialize Audio
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const AudioContextClass = window.AudioContext || (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (AudioContextClass) {
          audioContextRef.current = new AudioContextClass()
        }
      } catch (error) {
        console.warn('Audio not supported:', error)
      }
    }
  }, [])

  // Play Sound Effect
  const playSound = useCallback((frequency: number, duration: number, type: OscillatorType = 'square') => {
    if (!audioContextRef.current) return
    
    try {
      const oscillator = audioContextRef.current.createOscillator()
      const gainNode = audioContextRef.current.createGain()
      
      oscillator.connect(gainNode)
      gainNode.connect(audioContextRef.current.destination)
      
      oscillator.frequency.setValueAtTime(frequency, audioContextRef.current.currentTime)
      oscillator.type = type
      
      gainNode.gain.setValueAtTime(0.1, audioContextRef.current.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContextRef.current.currentTime + duration)
      
      oscillator.start(audioContextRef.current.currentTime)
      oscillator.stop(audioContextRef.current.currentTime + duration)
    } catch (error) {
      console.warn('Sound playback error:', error)
    }
  }, [])

  // Create Explosion Particles
  const createExplosion = useCallback((x: number, y: number, color: string = '#ff4444') => {
    const particles = gameObjectsRef.current.particles
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2
      const speed = 100 + Math.random() * 100
      const vx = Math.cos(angle) * speed
      const vy = Math.sin(angle) * speed
      particles.push(new Particle(x, y, vx, vy, 500, color))
    }
  }, [])

   // Spawn Enemy
  const spawnEnemy = useCallback(() => {
    const enemies = gameObjectsRef.current.enemies
    const x = Math.random() * (GAME_WIDTH - 60)
    let type = 'basic'
    
    // Determine enemy type based on level
    const rand = Math.random()
    if (level >= 3 && rand < 0.3) type = 'fast'
    else if (level >= 5 && rand < 0.6) type = 'heavy'
    else if (level % 5 === 0 && enemies.length === 0 && rand < 0.8) type = 'boss'
    
    enemies.push(new Enemy(x, -50, type))
  }, [level])

  // Spawn Power-up
  const spawnPowerUp = useCallback((x: number, y: number) => {
    if (Math.random() < 0.3) { // 30% chance
      const types = ['weapon', 'shield', 'health', 'speed']
      const type = types[Math.floor(Math.random() * types.length)]
      gameObjectsRef.current.powerUps.push(new PowerUp(x, y, type))
    }
  }, [])

  // Handle Player Fire
  const firePlayerBullet = useCallback(() => {
    const player = gameObjectsRef.current.player
    const bullets = gameObjectsRef.current.bullets
    const weaponLevel = player.weaponLevel
    
    playSound(800, 0.1)
    
    if (weaponLevel === 1) {
      bullets.push(new Bullet(player.position.x + player.width / 2 - 2, player.position.y))
    } else if (weaponLevel === 2) {
      bullets.push(new Bullet(player.position.x + player.width / 2 - 2, player.position.y))
      bullets.push(new Bullet(player.position.x + 10, player.position.y))
      bullets.push(new Bullet(player.position.x + player.width - 10, player.position.y))
    } else if (weaponLevel === 3) {
      bullets.push(new Bullet(player.position.x + player.width / 2 - 2, player.position.y))
      bullets.push(new Bullet(player.position.x + 5, player.position.y))
      bullets.push(new Bullet(player.position.x + player.width - 5, player.position.y))
      bullets.push(new Bullet(player.position.x + player.width / 4, player.position.y + 10))
      bullets.push(new Bullet(player.position.x + 3 * player.width / 4, player.position.y + 10))
    }
  }, [playSound])

  // Handle Enemy Fire
  const fireEnemyBullet = useCallback((enemy: Enemy) => {
    const bullets = gameObjectsRef.current.bullets
    bullets.push(new Bullet(enemy.position.x + enemy.width / 2 - 2, enemy.position.y + enemy.height, false))
    enemy.fire()
  }, [])

  // Apply Power-up
  const applyPowerUp = useCallback((powerUp: PowerUp) => {
    const player = gameObjectsRef.current.player
    
    switch (powerUp.type) {
      case 'weapon':
        player.upgradeWeapon()
        setActivePowerUps(prev => ({ ...prev, weapon: powerUp.duration }))
        break
      case 'shield':
        player.activateShield(powerUp.duration)
        setActivePowerUps(prev => ({ ...prev, shield: powerUp.duration }))
        break
      case 'health':
        player.heal()
        break
      case 'speed':
        setActivePowerUps(prev => ({ ...prev, speed: powerUp.duration }))
        break
    }
    
    playSound(600, 0.2, 'sine')
  }, [playSound])

   // Update Game
  const updateGame = useCallback((deltaTime: number) => {
    const { player, enemies, bullets, powerUps, particles } = gameObjectsRef.current
    const timers = gameTimersRef.current
    
    // Update Player
    const keys = keysRef.current
    const mouse = mouseRef.current
    const currentSpeed = activePowerUps.speed > 0 ? PLAYER_SPEED * 1.5 : PLAYER_SPEED
    
    player.velocity.x = 0
    player.velocity.y = 0
    
    if (keys.left || keys.right || keys.up || keys.down) {
      if (keys.left) player.velocity.x = -currentSpeed
      if (keys.right) player.velocity.x = currentSpeed
      if (keys.up) player.velocity.y = -currentSpeed
      if (keys.down) player.velocity.y = currentSpeed
    }
    
    player.update(deltaTime)
    
    // Keep player in bounds
    player.position.x = Math.max(0, Math.min(GAME_WIDTH - player.width, player.position.x))
    player.position.y = Math.max(0, Math.min(GAME_HEIGHT - player.height, player.position.y))
    
    // Player Firing
    if ((keys.space || mouse.isDown) && !keys.firing) {
      firePlayerBullet()
      keys.firing = true
    } else if (!keys.space && !mouse.isDown) {
      keys.firing = false
    }
    
    // Update Enemies
    enemies.forEach((enemy, enemyIndex) => {
      enemy.update(deltaTime)
      
      // Enemy firing
      if (enemy.canFire() && Math.random() < 0.001) {
        fireEnemyBullet(enemy)
      }
      
      // Remove enemies that went off screen
      if (enemy.position.y > GAME_HEIGHT) {
        enemies.splice(enemyIndex, 1)
      }
    })
    
    // Update Bullets
    bullets.forEach((bullet, bulletIndex) => {
      bullet.update(deltaTime)
      
      // Remove bullets that went off screen
      if (bullet.position.y < -10 || bullet.position.y > GAME_HEIGHT + 10) {
        bullets.splice(bulletIndex, 1)
      }
    })
    
    // Update Power-ups
    powerUps.forEach((powerUp, powerUpIndex) => {
      powerUp.update(deltaTime)
      
      // Remove power-ups that went off screen
      if (powerUp.position.y > GAME_HEIGHT) {
        powerUps.splice(powerUpIndex, 1)
      }
    })
    
    // Update Particles
    particles.forEach((particle, particleIndex) => {
      particle.update(deltaTime)
      
      if (!particle.active) {
        particles.splice(particleIndex, 1)
      }
    })
    
    // Collision Detection
    // Player bullets vs Enemies
    bullets.forEach((bullet, bulletIndex) => {
      if (!bullet.isPlayerBullet) return
      
      enemies.forEach((enemy, enemyIndex) => {
        if (bullet.collidesWith(enemy)) {
          bullets.splice(bulletIndex, 1)
          
          if (enemy.takeDamage()) {
            createExplosion(enemy.position.x + enemy.width / 2, enemy.position.y + enemy.height / 2)
            setScore(prev => prev + enemy.points)
            spawnPowerUp(enemy.position.x + enemy.width / 2, enemy.position.y + enemy.height / 2)
            enemies.splice(enemyIndex, 1)
            playSound(300, 0.3)
          }
        }
      })
    })
    
    // Enemy bullets vs Player
    bullets.forEach((bullet, bulletIndex) => {
      if (bullet.isPlayerBullet) return
      
      if (bullet.collidesWith(player)) {
        bullets.splice(bulletIndex, 1)
        if (player.takeDamage()) {
          createExplosion(player.position.x + player.width / 2, player.position.y + player.height / 2, '#44ff44')
          playSound(200, 0.5)
          
          if (player.health <= 0) {
            setGameState(GameState.GAME_OVER)
          }
        }
      }
    })
    
    // Player vs Enemies (collision damage)
    enemies.forEach((enemy, enemyIndex) => {
      if (player.collidesWith(enemy)) {
        if (player.takeDamage()) {
          createExplosion(player.position.x + player.width / 2, player.position.y + player.height / 2, '#44ff44')
          playSound(200, 0.5)
          
          if (player.health <= 0) {
            setGameState(GameState.GAME_OVER)
          }
        }
        
        // Destroy enemy on collision
        createExplosion(enemy.position.x + enemy.width / 2, enemy.position.y + enemy.height / 2)
        enemies.splice(enemyIndex, 1)
      }
    })
    
    // Player vs Power-ups
    powerUps.forEach((powerUp, powerUpIndex) => {
      if (player.collidesWith(powerUp)) {
        applyPowerUp(powerUp)
        powerUps.splice(powerUpIndex, 1)
      }
    })
    
    // Spawn Enemies
    timers.enemySpawnTimer += deltaTime
    if (timers.enemySpawnTimer >= timers.enemySpawnRate) {
      spawnEnemy()
      timers.enemySpawnTimer = 0
      timers.enemySpawnRate = Math.max(500, 2000 - level * 100) // Increase spawn rate with level
    }
    
    // Check for level progression
    timers.waveTimer += deltaTime
    if (timers.waveTimer >= 15000) { // New level every 15 seconds
      setLevel(prev => prev + 1)
      timers.waveTimer = 0
    }
    
    // Update active power-ups
    setActivePowerUps(prev => {
      const updated = { ...prev }
      Object.keys(updated).forEach(key => {
        const currentTime = updated[key] as number
        updated[key] = currentTime - deltaTime
        if (updated[key] <= 0) {
          delete updated[key]
        }
      })
      return updated
    })
  }, [level, activePowerUps, spawnEnemy, spawnPowerUp, applyPowerUp, createExplosion, firePlayerBullet, fireEnemyBullet, playSound])

  // Render Game
  const renderGame = useCallback((ctx: CanvasRenderingContext2D) => {
    const { player, enemies, bullets, powerUps, particles } = gameObjectsRef.current
    
    // Clear canvas
    ctx.fillStyle = '#000011'
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
    
    // Draw stars background
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 50; i++) {
      const x = (i * 137) % GAME_WIDTH
      const y = (i * 119 + Date.now() * 0.01) % GAME_HEIGHT
      ctx.fillRect(x, y, 1, 1)
    }
    
    // Draw Player
    if (player.invulnerable && Math.floor(Date.now() / 100) % 2) {
      ctx.globalAlpha = 0.5
    }
    
    ctx.fillStyle = player.shieldActive ? '#44ffff' : '#44ff44'
    ctx.fillRect(player.position.x, player.position.y, player.width, player.height)
    
    if (player.shieldActive) {
      ctx.strokeStyle = '#44ffff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(player.position.x + player.width / 2, player.position.y + player.height / 2, player.width / 2 + 10, 0, Math.PI * 2)
      ctx.stroke()
    }
    
    ctx.globalAlpha = 1
    
    // Draw Enemies
    enemies.forEach(enemy => {
      let color = '#ff4444'
      if (enemy.type === 'fast') color = '#ffff44'
      else if (enemy.type === 'heavy') color = '#ff8844'
      else if (enemy.type === 'boss') color = '#ff44ff'
      
      ctx.fillStyle = color
      ctx.fillRect(enemy.position.x, enemy.position.y, enemy.width, enemy.height)
      
      // Health bar for boss
      if (enemy.type === 'boss') {
        const healthRatio = enemy.health / 15
        ctx.fillStyle = '#ff0000'
        ctx.fillRect(enemy.position.x, enemy.position.y - 10, enemy.width, 5)
        ctx.fillStyle = '#00ff00'
        ctx.fillRect(enemy.position.x, enemy.position.y - 10, enemy.width * healthRatio, 5)
      }
    })
    
    // Draw Bullets
    bullets.forEach(bullet => {
      ctx.fillStyle = bullet.isPlayerBullet ? '#ffff00' : '#ff4444'
      ctx.fillRect(bullet.position.x, bullet.position.y, bullet.width, bullet.height)
    })
    
    // Draw Power-ups
    powerUps.forEach(powerUp => {
      let color = '#ffffff'
      if (powerUp.type === 'weapon') color = '#ffff44'
      else if (powerUp.type === 'shield') color = '#44ffff'
      else if (powerUp.type === 'health') color = '#44ff44'
      else if (powerUp.type === 'speed') color = '#ff44ff'
      
      ctx.fillStyle = color
      ctx.fillRect(powerUp.position.x, powerUp.position.y, powerUp.width, powerUp.height)
      
      // Pulsing effect
      const pulse = Math.sin(Date.now() * 0.01) * 0.3 + 0.7
      ctx.globalAlpha = pulse
      ctx.fillRect(powerUp.position.x - 2, powerUp.position.y - 2, powerUp.width + 4, powerUp.height + 4)
      ctx.globalAlpha = 1
    })
    
    // Draw Particles
    particles.forEach(particle => {
      ctx.globalAlpha = particle.getAlpha()
      ctx.fillStyle = particle.color
      ctx.fillRect(particle.position.x, particle.position.y, particle.width, particle.height)
    })
    ctx.globalAlpha = 1
  }, [])

  // Render HUD
  const renderHUD = useCallback((ctx: CanvasRenderingContext2D) => {
    const player = gameObjectsRef.current.player
    
    ctx.fillStyle = '#ffffff'
    ctx.font = '20px Arial'
    
    // Score
    ctx.fillText(`Score: ${score}`, 10, 30)
    ctx.fillText(`Level: ${level}`, 10, 55)
    ctx.fillText(`High Score: ${highScore}`, 10, 80)
    
    // Health
    ctx.fillText(`Health: `, 10, GAME_HEIGHT - 60)
    for (let i = 0; i < player.health; i++) {
      ctx.fillStyle = '#44ff44'
      ctx.fillRect(80 + i * 25, GAME_HEIGHT - 75, 20, 10)
    }
    
    // Weapon Level
    ctx.fillStyle = '#ffffff'
    ctx.fillText(`Weapon: ${player.weaponLevel}`, 10, GAME_HEIGHT - 35)
    
    // Active Power-ups
    let powerUpY = 30
    Object.entries(activePowerUps).forEach(([type, time]) => {
      const timeLeft = Math.ceil(time / 1000)
      ctx.fillStyle = '#ffff44'
      ctx.font = '14px Arial'
      ctx.fillText(`${type.toUpperCase()}: ${timeLeft}s`, GAME_WIDTH - 150, powerUpY)
      powerUpY += 20
    })
    
    ctx.font = '20px Arial'
  }, [score, level, highScore, activePowerUps])

  // Game Loop
  const gameLoop = useCallback((currentTime: number) => {
    if (!canvasRef.current) return
    
    const ctx = canvasRef.current.getContext('2d')
    if (!ctx) return
    
    const deltaTime = currentTime - lastTimeRef.current
    lastTimeRef.current = currentTime
    
    if (gameState === GameState.PLAYING) {
      updateGame(deltaTime)
    }
    
    // Render
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
    
    if (gameState === GameState.MENU) {
      ctx.fillStyle = '#000011'
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
      
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 48px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('SPACE SHOOTER', GAME_WIDTH / 2, 200)
      
      ctx.font = '24px Arial'
      ctx.fillText('Press SPACE to Start', GAME_WIDTH / 2, 300)
      ctx.fillText('WASD/Arrow Keys to Move', GAME_WIDTH / 2, 350)
      ctx.fillText('Mouse Click or SPACE to Shoot', GAME_WIDTH / 2, 380)
      
      ctx.fillText(`High Score: ${highScore}`, GAME_WIDTH / 2, 450)
    } else if (gameState === GameState.PLAYING || gameState === GameState.PAUSED) {
      renderGame(ctx)
      renderHUD(ctx)
      
      if (gameState === GameState.PAUSED) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
        ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
        
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 36px Arial'
        ctx.textAlign = 'center'
        ctx.fillText('PAUSED', GAME_WIDTH / 2, GAME_HEIGHT / 2)
        ctx.font = '18px Arial'
        ctx.fillText('Press P to Resume', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40)
      }
    } else if (gameState === GameState.GAME_OVER) {
      ctx.fillStyle = '#000011'
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
      
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 48px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('GAME OVER', GAME_WIDTH / 2, 200)
      
      ctx.font = '24px Arial'
      ctx.fillText(`Final Score: ${score}`, GAME_WIDTH / 2, 280)
      ctx.fillText(`Level Reached: ${level}`, GAME_WIDTH / 2, 320)
      
      if (score > highScore) {
        ctx.fillStyle = '#ffff44'
        ctx.fillText('NEW HIGH SCORE!', GAME_WIDTH / 2, 360)
      }
      
      ctx.fillStyle = '#ffffff'
      ctx.fillText('Press R to Restart', GAME_WIDTH / 2, 420)
    }
    
    ctx.textAlign = 'left'
    animationRef.current = requestAnimationFrame(gameLoop)
  }, [gameState, updateGame, renderGame, renderHUD, score, level, highScore])

  // Start Game
  const startGame = useCallback(() => {
    // Reset game state
    gameObjectsRef.current.player = new Player(GAME_WIDTH / 2 - 25, GAME_HEIGHT - 60)
    gameObjectsRef.current.enemies = []
    gameObjectsRef.current.bullets = []
    gameObjectsRef.current.powerUps = []
    gameObjectsRef.current.particles = []
    
    gameTimersRef.current.enemySpawnTimer = 0
    gameTimersRef.current.enemySpawnRate = 2000
    gameTimersRef.current.waveTimer = 0
    
    setScore(0)
    setLevel(1)
    setActivePowerUps({})
    setGameState(GameState.PLAYING)
  }, [])

  // Event Handlers
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    event.preventDefault()
    const key = event.code
    
    if (gameState === GameState.MENU) {
      if (key === 'Space') {
        startGame()
      }
    } else if (gameState === GameState.PLAYING) {
      if (key === 'KeyP') {
        setGameState(GameState.PAUSED)
      } else if (key === 'ArrowLeft' || key === 'KeyA') {
        keysRef.current.left = true
      } else if (key === 'ArrowRight' || key === 'KeyD') {
        keysRef.current.right = true
      } else if (key === 'ArrowUp' || key === 'KeyW') {
        keysRef.current.up = true
      } else if (key === 'ArrowDown' || key === 'KeyS') {
        keysRef.current.down = true
      } else if (key === 'Space') {
        keysRef.current.space = true
      }
    } else if (gameState === GameState.PAUSED) {
      if (key === 'KeyP') {
        setGameState(GameState.PLAYING)
      }
    } else if (gameState === GameState.GAME_OVER) {
      if (key === 'KeyR') {
        startGame()
      }
    }
  }, [gameState, startGame])

  const handleKeyUp = useCallback((event: KeyboardEvent) => {
    const key = event.code
    
    if (key === 'ArrowLeft' || key === 'KeyA') {
      keysRef.current.left = false
    } else if (key === 'ArrowRight' || key === 'KeyD') {
      keysRef.current.right = false
    } else if (key === 'ArrowUp' || key === 'KeyW') {
      keysRef.current.up = false
    } else if (key === 'ArrowDown' || key === 'KeyS') {
      keysRef.current.down = false
    } else if (key === 'Space') {
      keysRef.current.space = false
    }
  }, [])

  const handleMouseDown = useCallback((event: React.MouseEvent) => {
    mouseRef.current.isDown = true
    event.preventDefault()
  }, [])

  const handleMouseUp = useCallback((event: React.MouseEvent) => {
    mouseRef.current.isDown = false
    event.preventDefault()
  }, [])

  const handleMouseMove = useCallback((event: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (rect) {
      const scaleX = GAME_WIDTH / rect.width
      const scaleY = GAME_HEIGHT / rect.height
      mouseRef.current.x = (event.clientX - rect.left) * scaleX
      mouseRef.current.y = (event.clientY - rect.top) * scaleY
    }
  }, [])

  // Touch Handlers
  const handleTouchStart = useCallback((event: React.TouchEvent) => {
    event.preventDefault()
    const touch = event.touches[0]
    const rect = canvasRef.current?.getBoundingClientRect()
    if (rect) {
      const scaleX = GAME_WIDTH / rect.width
      const scaleY = GAME_HEIGHT / rect.height
      const touchX = (touch.clientX - rect.left) * scaleX
      const touchY = (touch.clientY - rect.top) * scaleY
      
      // Move player towards touch
      const player = gameObjectsRef.current.player
      if (touchX < player.position.x + player.width / 2) {
        keysRef.current.left = true
        keysRef.current.right = false
      } else {
        keysRef.current.right = true
        keysRef.current.left = false
      }
      
      if (touchY < player.position.y + player.height / 2) {
        keysRef.current.up = true
        keysRef.current.down = false
      } else {
        keysRef.current.down = true
        keysRef.current.up = false
      }
      
      // Auto-fire on touch
      keysRef.current.space = true
    }
  }, [])

  const handleTouchEnd = useCallback((event: React.TouchEvent) => {
    event.preventDefault()
    keysRef.current.left = false
    keysRef.current.right = false
    keysRef.current.up = false
    keysRef.current.down = false
    keysRef.current.space = false
  }, [])

  // Effects
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [handleKeyDown, handleKeyUp])

  useEffect(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
    }
    animationRef.current = requestAnimationFrame(gameLoop)
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [gameLoop])

  useEffect(() => {
    if (score > highScore) {
      setHighScore(score)
      if (typeof window !== 'undefined') {
        localStorage.setItem('spaceShooterHighScore', score.toString())
      }
    }
  }, [score, highScore])

  return (
    <div className="flex items-center justify-center min-h-screen bg-black">
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={GAME_WIDTH}
          height={GAME_HEIGHT}
          className="border-2 border-gray-600 rounded-lg shadow-2xl cursor-crosshair"
          style={{ maxWidth: '100vw', maxHeight: '100vh' }}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseMove={handleMouseMove}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          tabIndex={0}
        />
        
        {/* Mobile Controls Help */}
        <div className="absolute bottom-4 left-4 text-white text-sm opacity-75 md:hidden">
          Touch to move and shoot
        </div>
        
        {/* Game Info */}
        <div className="absolute top-4 right-4 text-white text-right">
          <div className="text-sm opacity-75">
            {gameState === GameState.PLAYING && 'ESC: Pause'}
            {gameState === GameState.PAUSED && 'P: Resume'}
            {gameState === GameState.MENU && 'SPACE: Start'}
            {gameState === GameState.GAME_OVER && 'R: Restart'}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ShootingGame