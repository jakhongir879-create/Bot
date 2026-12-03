// Background music for a montage: built-in tracks (server assets/music), with a short preview.
import { useRef, useState, useEffect } from 'react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { Play, Pause, Music } from 'lucide-react'
import { useT } from '../../i18n/index.jsx'

export const TRACKS = [['sokin', 'Sokin'], ['quvnoq', 'Quvnoq'], ['ilhom', 'Ilhom'], ['yoq', "Yo'q"]]

export function MusicPicker({ value = 'yoq', onChange }) {
  const t = useT()
  const audio = useRef(null)
  const [playing, setPlaying] = useState(null)
  useEffect(() => () => audio.current?.pause(), [])
  function preview(id) {
    if (playing === id) { audio.current?.pause(); setPlaying(null); return }
    audio.current?.pause()
    const a = new Audio(`${import.meta.env.BASE_URL}music/${id}.mp3`)
    a.onended = () => setPlaying(null)
    audio.current = a
    a.play().then(() => setPlaying(id), () => setPlaying(null))
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      <span className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Music size={16} aria-hidden />{t('Fon musiqasi')}</span>
      <RadioGroup.Root aria-label={t('Fon musiqasi')} value={value} onValueChange={onChange} className="flex flex-wrap gap-2">
        {TRACKS.map(([id, name]) => (
          <div key={id} className="inline-flex items-center rounded-pill bg-surface-2 p-0.5">
            <RadioGroup.Item value={id} className="rounded-pill px-3 py-1 text-sm font-semibold text-text-muted data-[state=checked]:bg-bg data-[state=checked]:text-text data-[state=checked]:shadow-card">{t(name)}</RadioGroup.Item>
            {id !== 'yoq' && (
              <button type="button" onClick={() => preview(id)} aria-label={`${t(name)}: ${t(playing === id ? "To'xtatish" : 'Eshitib ko\'rish')}`}
                className="grid h-8 w-8 place-items-center rounded-pill text-text-muted hover:text-text">
                {playing === id ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
              </button>
            )}
          </div>
        ))}
      </RadioGroup.Root>
      <p className="mt-2 text-sm text-text-muted">{t("Gapirganingizda musiqa o'zi pasayadi.")}</p>
    </div>
  )
}
