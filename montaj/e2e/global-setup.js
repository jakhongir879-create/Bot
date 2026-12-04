import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'

export default async function () {
  // a "reference reel" with yellow captions at the top, made with our own renderer
  if (!existsSync('.tmp/ref.mp4')) {
    mkdirSync('.tmp', { recursive: true })
    const { renderStyle } = await import('../server/src/render/ffmpeg.js')
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'gradients=s=540x960:speed=0.02:c0=0x203040:c1=0x405060:d=8:r=25', '-f', 'lavfi', '-i', 'sine=frequency=200:duration=8', '-t', '8', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '.tmp/ref-src.mp4'])
    const words = 'Bugun sizga oddiy bir xato haqida gapiraman uni ko\'p odam qiladi'.split(' ')
    await renderStyle({ src: '.tmp/ref-src.mp4', out: '.tmp/ref.mp4', workdir: '.tmp', aspect: '9:16', style: { slug: 'sof', config: { cuts: false, denoise: false } },
      segments: [{ start_ms: 200, end_ms: 7800, text: words.join(' '), words: words.map((w, i) => ({ w, s: 200 + i * 700, e: 200 + i * 700 + 600 })) }],
      caption: { look: 'sariq', pos: 'tepa', size: 'm', on: true } })
  }
  mkdirSync('.tmp', { recursive: true })
  const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
  if (!existsSync('.tmp/clip.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=540x960:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '.tmp/clip.mp4'])
  if (!existsSync('.tmp/long.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=180x320:rate=5', '-t', '200', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '.tmp/long.mp4'])
  if (!existsSync('.tmp/podcast.mp4')) ff(['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=200', '-t', '100', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', '.tmp/podcast.mp4'])
  if (!existsSync('.tmp/slide.jpg')) ff(['-f', 'lavfi', '-i', 'color=c=0x111315:s=540x675', '-frames:v', '1', '.tmp/slide.jpg'])
  const longName = `${'Juda-uzun-nomli-video-'.repeat(5)}oxiri.mp4`
  copyFileSync('.tmp/clip.mp4', `.tmp/${longName}`)
  writeFileSync('.tmp/rasm.png', Buffer.from('89504e470d0a1a0a', 'hex'))
  writeFileSync('.tmp/names.json', JSON.stringify({ longName }))
}
