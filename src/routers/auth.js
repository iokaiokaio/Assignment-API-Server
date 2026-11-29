import express from 'express'
import rateLimit from 'express-rate-limit'
import { users, refreshSessions } from '../db/db.js'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  createTokenPair,
  getCookieOptions,
  getRefreshSession,
  verifyUserPassword
} from '../services/auth.js'

const router = express.Router()
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' }
})

function sendTokenPair(res, tokenPair) {
  res.cookie(REFRESH_COOKIE_NAME, tokenPair.refreshToken, {
    ...getCookieOptions(),
    maxAge: REFRESH_TOKEN_TTL_MS
  })
  return res.json({
    accessToken: tokenPair.accessToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_TTL_SECONDS
  })
}

router.post('/login', loginRateLimit, (req, res) => {
  if (users.length === 0) {
    return res.status(503).json({ error: 'No users are configured' })
  }

  const { username, password } = req.body ?? {}
  const user = users.find(candidate =>
    candidate.username === username && verifyUserPassword(candidate, password)
  )
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password' })
  }

  return sendTokenPair(res, createTokenPair(user))
})

router.post('/refresh', (req, res) => {
  const session = getRefreshSession(req)
  if (!session) {
    res.clearCookie(REFRESH_COOKIE_NAME, getCookieOptions())
    return res.status(401).json({ error: 'Invalid or expired refresh token' })
  }

  refreshSessions.delete(session.tokenId)
  return sendTokenPair(res, createTokenPair(session.user))
})

router.post('/logout', (req, res) => {
  const session = getRefreshSession(req)
  if (session) {
    refreshSessions.delete(session.tokenId)
  }

  res.clearCookie(REFRESH_COOKIE_NAME, getCookieOptions())
  return res.status(204).end()
})

export default router
