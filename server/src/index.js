import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'

import { gameRouter } from './routes/game.js'

const app = express()

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  }),
)
app.use(express.json({ limit: '1mb' }))

app.get('/health', (_req, res) => res.json({ ok: true }))
app.use('/', gameRouter)

const port = Number(process.env.PORT || 4000)
const mongoUri = process.env.MONGODB_URI

if (!mongoUri) {
  console.error('Missing MONGODB_URI in environment')
  process.exit(1)
}

await mongoose.connect(mongoUri)
console.log('Connected to MongoDB')

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`)
})

