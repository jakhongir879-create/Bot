// Stub for screens planned in later milestones (S09–S14, S17).
import { useNavigate } from 'react-router'
import { Hourglass } from 'lucide-react'
import { EmptyState, Button } from '../ui/index.jsx'
import { useT } from '../i18n/index.jsx'

export default function ComingSoon({ title, text }) {
  const nav = useNavigate()
  const t = useT()
  return <EmptyState icon={Hourglass} title={t(title)} text={t(text ?? 'Bu bo\'lim ustida ishlayapmiz.')} action={<Button variant="secondary" onClick={() => nav('/app')}>{t('Yangi montaj')}</Button>} />
}

export function NotFound() {
  const nav = useNavigate()
  const t = useT()
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <EmptyState title={t('Sahifa topilmadi')} text={t("Havola noto'g'ri yoki sahifa ko'chirilgan.")} action={<Button onClick={() => nav('/')}>{t('Bosh sahifa')}</Button>} />
    </main>
  )
}
