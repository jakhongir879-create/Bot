import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'

export default async function () {
  mkdirSync('.tmp', { recursive: true })
  const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
  if (!existsSync('.tmp/clip.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=540x960:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '.tmp/clip.mp4'])
  if (!existsSync('.tmp/long.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=180x320:rate=5', '-t', '200', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '.tmp/long.mp4'])
  if (!existsSync('.tmp/podcast.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=200', '-t', '100', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '.tmp/podcast.mp4'])
  const longName = `${'Juda-uzun-nomli-video-'.repeat(5)}oxiri.mp4`
  copyFileSync('.tmp/clip.mp4', `.tmp/${longName}`)
  writeFileSync('.tmp/rasm.png', Buffer.from('89504e470d0a1a0a', 'hex'))
  writeFileSync('.tmp/names.json', JSON.stringify({ longName }))
}
