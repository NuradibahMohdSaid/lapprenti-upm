// api/index.js — Vercel serverless function: every /api/* request runs the Express app.
// (vercel.json sends /api/* here; the app itself lives in server/server.js)
import app from '../server/server.js'

export default app
