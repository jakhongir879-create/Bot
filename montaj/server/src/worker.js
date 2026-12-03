// Job worker: transcribe, render, notify + crons. Run on the VPS with ffmpeg (Dockerfile).
import { getBoss, stopBoss } from './queue.js'
import { HANDLERS } from './jobs/handlers.js'

export async function startWorker({ renderConcurrency = Number(process.env.RENDER_CONCURRENCY ?? 2) } = {}) {
  const boss = await getBoss()
  const conc = { render: renderConcurrency, transcribe: 3, notify: 5 }
  for (const [name, fn] of Object.entries(HANDLERS)) {
    await boss.work(name, { localConcurrency: conc[name] ?? 1, batchSize: 1 }, async ([job]) => fn(job.data ?? {}))
  }
  await boss.schedule('expire-credits', '7 * * * *', null, { tz: 'Asia/Tashkent' })
  await boss.schedule('cleanup-files', '13 3 * * *', null, { tz: 'Asia/Tashkent' })
  await boss.schedule('stuck-montages', '*/10 * * * *', null, { tz: 'Asia/Tashkent' })
  await boss.schedule('publish-posts', '* * * * *', null, { tz: 'Asia/Tashkent' }) // due Instagram posts, every minute
  await boss.schedule('refresh-ig-tokens', '23 4 * * *', null, { tz: 'Asia/Tashkent' })
  await boss.schedule('smm-autopilot', '17 9 * * *', null, { tz: 'Asia/Tashkent' }) // fresh drafts every morning, approval in Telegram
  console.log('[worker] started')
  return boss
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await import('./migrate.js').then((m) => m.migrate())
  await startWorker()
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await stopBoss(); process.exit(0) })
}
