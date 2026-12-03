// Built-in icons for explainer cards (Lucide, ISC licence: assets/icons/LICENSE-lucide), pre-rendered as PNG.
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ICON_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/icons')
export const ICONS = readdirSync(ICON_DIR).filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, ''))
