import express from 'express'
import rateLimit from 'express-rate-limit'
import authRouter from './routers/auth.js'
import docsRouter from './routers/docs.js'
import todosRouter from './routers/todos.js'
import { authenticateAccessToken } from './services/auth.js'

const app = express()

app.use(express.json())
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
}))
app.use(authRouter)
app.use(authenticateAccessToken)
app.use('/doc', docsRouter)
app.use('/', todosRouter)

export default app
