import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { logger } from './logger.js'
import { errorHandler } from './middleware/errorHandler.js'
import { authRouter } from './routes/auth.js'
import { accountsRouter } from './routes/accounts.js'
import { envelopesRouter } from './routes/envelopes.js'
import { transactionsRouter } from './routes/transactions.js'
import { importRouter } from './routes/import.js'
import { forecastRouter } from './routes/forecast.js'
import { reportsRouter } from './routes/reports.js'
import { rulesRouter } from './routes/rules.js'

const app = express()

app.use(cors({ origin: 'http://localhost:5173', credentials: true }))

// Parse JSON for all routes except the CSV import endpoint
app.use((req, res, next) => {
  if (req.headers['content-type']?.includes('text/csv')) return next()
  express.json()(req, res, next)
})

app.use('/api/auth', authRouter)
app.use('/api/accounts', accountsRouter)
app.use('/api/envelopes', envelopesRouter)
app.use('/api/transactions', transactionsRouter)
app.use('/api/import', importRouter)
app.use('/api/forecast', forecastRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/rules', rulesRouter)

app.use(errorHandler)

app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'envelope-cast server started')
})
