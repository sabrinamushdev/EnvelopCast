import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import { getDb } from '../db/index.js'
import { config } from '../config.js'
import { AppError } from '../middleware/errorHandler.js'

export const authRouter = Router()

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
})

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
})

authRouter.post('/register', async (req, res, next) => {
  try {
    const { email, password } = RegisterSchema.parse(req.body)
    const db = getDb()

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
    if (existing) throw new AppError(409, 'Email already registered')

    const passwordHash = await bcrypt.hash(password, 12)
    const id = randomUUID()

    db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, email, passwordHash)

    const token = jwt.sign({ sub: id }, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN as `${number}${'s' | 'm' | 'h' | 'd' | 'w' | 'y'}` })
    res.status(201).json({ token, userId: id })
  } catch (err) {
    next(err)
  }
})

authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = LoginSchema.parse(req.body)
    const db = getDb()

    const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email) as
      | { id: string; password_hash: string }
      | undefined

    if (!user) throw new AppError(401, 'Invalid credentials')

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) throw new AppError(401, 'Invalid credentials')

    const token = jwt.sign({ sub: user.id }, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN as `${number}${'s' | 'm' | 'h' | 'd' | 'w' | 'y'}` })
    res.json({ token, userId: user.id })
  } catch (err) {
    next(err)
  }
})
