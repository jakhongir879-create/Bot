// API (+ bot). With RUN_JOBS=true the worker runs in the same process (one small server).
import { config } from './config.js'
import { migrate } from './migrate.js'
import { createApp } from './app.js'
import { startBot } from './bot.js'
import { stopBoss } from './queue.js'
import { pool } from './db.js'

await migrate()
const { bot, telegramWebhook } = await startBot()
const app = createApp({ telegramWebhook })
const server = app.listen(config.PORT, () => console.log(`[api] :${config.PORT} (${config.NODE_ENV})`))
if (config.RUN_JOBS) await (await import('./worker.js')).startWorker()

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => {
  server.close(); await bot?.stop?.(); await stopBoss(); await pool.end(); process.exit(0)
})
