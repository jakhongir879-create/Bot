// Caption look / position / size for a montage, with a live 9:16 preview. Same values as server CAPTION_LOOKS.
import * as RadioGroup from '@radix-ui/react-radio-group'
import { useT } from '../../i18n/index.jsx'

export const LOOKS = [
  { id: 'klassik', name: 'Klassik', text: '#fff', hi: '#ffd43b', stroke: '#000' },
  { id: 'sariq', name: 'Sariq', text: '#ffd43b', hi: '#fff', stroke: '#000' },
  { id: 'blok', name: 'Qora fon', text: '#fff', hi: '#ffd43b', box: 'rgba(0,0,0,.7)' },
  { id: 'yashil', name: 'Yashil', text: '#fff', hi: '#22c55e', stroke: '#000' },
  { id: 'kuchli', name: 'Katta harf', text: '#fff', hi: '#ffd43b', stroke: '#000', upper: true },
]
const POS = [['tepa', 'Tepada'], ['orta', "O'rtada"], ['past', 'Pastda']]
const SIZE = [['s', 'Kichik'], ['m', "O'rta"], ['l', 'Katta']]
const SCALE = { s: 0.85, m: 1, l: 1.2 }

function Sample({ look, size, words }) {
  const fs = 15 * SCALE[size] * (look.upper ? 1.1 : 1)
  const style = look.box
    ? { background: look.box, padding: '1px 5px', borderRadius: 3 }
    : { textShadow: `0 0 ${look.upper ? 2 : 1.5}px ${look.stroke}, 0 0 1px ${look.stroke}, 1px 1px 0 ${look.stroke}, -1px -1px 0 ${look.stroke}` }
  return (
    <span className="inline-block max-w-full text-center font-bold leading-tight" style={{ fontSize: fs, color: look.text, ...style }}>
      {words.map((w, i) => <span key={i} style={i === 1 ? { color: look.hi } : undefined}>{(look.upper ? w.toLocaleUpperCase('uz') : w) + ' '}</span>)}
    </span>
  )
}

const chip = 'rounded-pill px-3 py-1 text-sm font-semibold text-text-muted data-[state=checked]:bg-bg data-[state=checked]:text-text data-[state=checked]:shadow-card'

export function CaptionPicker({ value, onChange, sample = 'Siz gapiring biz montaj qilamiz', defaultOn = true }) {
  const t = useT()
  const v = { look: 'klassik', pos: 'past', size: 'm', on: defaultOn, ...value }
  const look = LOOKS.find((l) => l.id === v.look) ?? LOOKS[0]
  const words = sample.split(/\s+/).filter(Boolean).slice(0, 3)
  const set = (patch) => onChange({ ...v, ...patch })
  const place = { tepa: 'top-[14%]', orta: 'top-1/2 -translate-y-1/2', past: 'bottom-[22%]' }[v.pos]
  return (
    <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-[120px_minmax(0,1fr)]">
      <div aria-hidden className="relative mx-auto aspect-[9/16] w-[120px] overflow-hidden rounded-md bg-gradient-to-b from-[#4b5b6b] via-[#2c3a45] to-[#151c22]">
        <div className="absolute left-1/2 top-[38%] h-14 w-14 -translate-x-1/2 rounded-full bg-[#d9b99b]/80" />
        <div className="absolute left-1/2 top-[58%] h-24 w-24 -translate-x-1/2 rounded-t-full bg-[#2a6f6a]/90" />
        {v.on && <div className={`absolute inset-x-1 ${place} text-center`}><Sample look={look} size={v.size} words={words} /></div>}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold">{t("Subtitr ko'rinishi")}</span>
          <RadioGroup.Root aria-label={t('Subtitr')} value={v.on ? 'on' : 'off'} onValueChange={(x) => set({ on: x === 'on' })} className="inline-flex rounded-pill bg-surface-2 p-0.5">
            <RadioGroup.Item value="on" className={chip}>{t('Subtitr bor')}</RadioGroup.Item>
            <RadioGroup.Item value="off" className={chip}>{t('Subtitrsiz')}</RadioGroup.Item>
          </RadioGroup.Root>
        </div>
        {v.on && (<>
        <RadioGroup.Root aria-label={t("Subtitr ko'rinishi")} value={v.look} onValueChange={(lk) => set({ look: lk })} className="flex flex-wrap gap-2">
          {LOOKS.map((l) => (
            <RadioGroup.Item key={l.id} value={l.id} style={{ background: '#1f2930' }} className="rounded-md border border-border px-2.5 py-1.5 data-[state=checked]:outline data-[state=checked]:outline-2 data-[state=checked]:outline-primary">
              <Sample look={l} size="s" words={[t(l.name)]} />
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        <div className="flex flex-wrap gap-3">
          <RadioGroup.Root aria-label={t('Joylashuvi')} value={v.pos} onValueChange={(pos) => set({ pos })} className="inline-flex rounded-pill bg-surface-2 p-0.5">
            {POS.map(([id, l]) => <RadioGroup.Item key={id} value={id} className={chip}>{t(l)}</RadioGroup.Item>)}
          </RadioGroup.Root>
          <RadioGroup.Root aria-label={t("O'lchami")} value={v.size} onValueChange={(size) => set({ size })} className="inline-flex rounded-pill bg-surface-2 p-0.5">
            {SIZE.map(([id, l]) => <RadioGroup.Item key={id} value={id} className={chip}>{t(l)}</RadioGroup.Item>)}
          </RadioGroup.Root>
        </div>
        </>)}
      </div>
    </div>
  )
}
