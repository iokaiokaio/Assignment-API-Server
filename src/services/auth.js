import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual
} from 'node:crypto'
import jwt from 'jsonwebtoken'
import { users, refreshSessions } from '../db/db.js'

const jwtSecret = process.env.JWT_SECRET || randomBytes(32).toString('hex')
export const REFRESH_COOKIE_NAME = 'refreshToken'
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function verifyUserPassword(user, password) {
  if (typeof password !== 'string') {
    return false
  }

  const expectedHash = Buffer.from(user.passwordHash, 'hex')
  const actualHash = scryptSync(password, user.passwordSalt, 64)
  return expectedHash.length === actualHash.length &&
    timingSafeEqual(expectedHash, actualHash)
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  }
}

export function createTokenPair(user) {
  const accessToken = jwt.sign(
    { tokenUse: 'access' },
    jwtSecret,
    {
      subject: user.id,
      jwtid: randomUUID(),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS
    }
  )
  const refreshTokenId = randomUUID()
  const refreshToken = jwt.sign(
    { tokenUse: 'refresh' },
    jwtSecret,
    { subject: user.id, jwtid: refreshTokenId, expiresIn: '7d' }
  )

  refreshSessions.set(refreshTokenId, user.id)
  return { accessToken, refreshToken }
}

function readCookie(req, name) {
  const cookie = req.headers.cookie
    ?.split(';')
    .map(value => value.trim())
    .find(value => value.startsWith(`${name}=`))

  return cookie?.slice(name.length + 1)
}

function verifyJwt(token) {
  try {
    return jwt.verify(token, jwtSecret)
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return null
    }
    throw error
  }
}

export function getRefreshSession(req) {
  const token = readCookie(req, REFRESH_COOKIE_NAME)
  if (!token) {
    return null
  }

  const payload = verifyJwt(token)
  if (
    !payload ||
    typeof payload === 'string' ||
    payload.tokenUse !== 'refresh' ||
    typeof payload.sub !== 'string' ||
    typeof payload.jti !== 'string' ||
    refreshSessions.get(payload.jti) !== payload.sub
  ) {
    return null
  }

  const user = users.find(candidate => candidate.id === payload.sub)
  return user ? { user, tokenId: payload.jti } : null
}

export function authenticateAccessToken(req, res, next) {
  if (req.method === 'GET' && req.path === '/') {
    return next()
  }

  const authorization = req.get('authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access token required' })
  }

  const payload = verifyJwt(authorization.slice('Bearer '.length))
  if (
    !payload ||
    typeof payload === 'string' ||
    payload.tokenUse !== 'access' ||
    typeof payload.sub !== 'string' ||
    !users.some(user => user.id === payload.sub)
  ) {
    return res.status(401).json({ error: 'Invalid or expired access token' })
  }

  return next()
}
