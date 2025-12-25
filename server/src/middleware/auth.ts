import jwt from 'jsonwebtoken'
import type { Request, Response, NextFunction } from 'express'
import { config } from '../config.js'

export interface AuthenticatedRequest extends Request {
  userId: string
}

// Type-safe helper to read userId from a route handler's req without casting issues
export function userId(req: Request): string {
  return (req as AuthenticatedRequest).userId
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authorization header' })
    return
  }

  const token = header.slice(7)
  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as { sub: string }
    ;(req as AuthenticatedRequest).userId = payload.sub
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
