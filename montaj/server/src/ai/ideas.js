// Content ideas for one niche: Claude researches what currently does well on Instagram in that niche
// (web search) and returns ready-to-use ideas: reel scripts to film and carousels to post.
// AI_DRIVER=claude uses the Anthropic API (ANTHROPIC_API_KEY); AI_DRIVER=fake (default) returns a
// fixed set so the app and tests work without a key.
import Anthropic from '@anthropic-ai/sdk'
import { config } from '../config.js'

const IDEA = {
  type: 'object', additionalProperties: false,
  required: ['format', 'title', 'hook', 'why', 'caption', 'hashtags', 'scenes', 'slides', 'source_url', 'source_note'],
  properties: {
    source_url: { type: 'string', description: 'Link to the post/page this idea was adapted from; empty if none' },
    source_note: { type: 'string', description: 'Whose post it was and what was taken (format, structure, angle); empty if none' },
    format: { type: 'string', enum: ['reel', 'carousel'] },
    title: { type: 'string', description: 'Short working title, Uzbek' },
    hook: { type: 'string', description: 'The first sentence/frame that stops the scroll' },
    why: { type: 'string', description: 'Which trend or top-post pattern this follows, and why it should work' },
    caption: { type: 'string', description: 'Ready Instagram caption with a call to action, under 1500 characters' },
    hashtags: { type: 'array', items: { type: 'string' } },
    scenes: { type: 'array', description: 'reel only: shots in order (empty for a carousel)', items: {
      type: 'object', additionalProperties: false, required: ['say', 'show', 'text', 'seconds'],
      properties: { say: { type: 'string' }, show: { type: 'string' }, text: { type: 'string' }, seconds: { type: 'number' } } } },
    slides: { type: 'array', description: 'carousel only: 3-7 points, one per slide, WITHOUT a cover slide or a closing call-to-action slide (both are added automatically from the title and the profile) and without numbering (empty for a reel)', items: {
      type: 'object', additionalProperties: false, required: ['title', 'text'],
      properties: { title: { type: 'string' }, text: { type: 'string' } } } },
  },
}
const SCHEMA = { type: 'object', additionalProperties: false, required: ['ideas'], properties: { ideas: { type: 'array', items: IDEA } } }

const SYSTEM = `You are the SMM manager of an Uzbek small business. You plan Instagram content that gets reach and leads.
Write everything for the audience in the requested language (Uzbek Latin script unless told otherwise), plain and concrete, no clichés.
Before proposing ideas, use web search to look at what is working on Instagram in this niche right now (top reels and carousels,
formats, hooks, topics people save and share; Uzbek, Russian and global examples) and base each idea on a pattern you found.
Look beyond Uzbek content: the strongest carousels and reels in this niche are often in English or Russian. Adapt them: keep the idea,
the angle, the structure and the format, and write new text for this business. Never copy or literally translate another creator's wording
or reuse their images (that is their copyright and Instagram removes such posts); always fill source_url / source_note so the owner sees
what inspired each idea.
Never invent facts, prices or results about the business: use only what the profile says; where a number is needed, write it as a placeholder like [narx].
Reels: 15-45 seconds, the hook in the first 2 seconds, scenes the owner can film on a phone. Carousels: one clear promise on the cover, one point per slide.`

const LANG = { uz: 'Uzbek (Latin script)', ru: 'Russian', en: 'English' }
const profileText = (p) => [`Niche / business: ${p.niche}`, p.audience && `Audience: ${p.audience}`, p.tone && `Tone: ${p.tone}`,
  p.offer && `What we sell / the call to action: ${p.offer}`].filter(Boolean).join('\n')

function claude() {
  const client = new Anthropic() // ANTHROPIC_API_KEY (or another credential the SDK resolves)
  async function ask({ content, tools = [], effort = 'medium', schema = SCHEMA, system = SYSTEM }) {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5', max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', // a declined request is retried on a fallback model
      output_config: { effort, format: { type: 'json_schema', schema } },
      ...(tools.length ? { tools } : {}), system, messages: [{ role: 'user', content }],
    })
    if (r.stop_reason === 'refusal') throw Object.assign(new Error('AI so\'rovni rad etdi'), { status: 422, code: 'ai_refused' })
    return JSON.parse(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
  }
  const search = [{ type: 'web_search_20260209', name: 'web_search', max_uses: 6 }]
  return {
    async generate({ profile, count = 5, notes = '', lang = 'uz' }) {
      const prompt = [profileText(profile), notes && `Owner's notes or reference posts:\n${notes}`,
        `Give ${count} ideas: about half reels, half carousels. Include ideas adapted from the top-performing English and Russian posts of this niche.`,
        `Write in ${LANG[lang]}.`].filter(Boolean).join('\n')
      return (await ask({ content: prompt, tools: search })).ideas
    },
    /** References from the owner: screenshots of slides (base64 JPEG/PNG/WebP) and/or links. */
    async fromReference({ profile, images = [], links = [], notes = '', lang = 'uz', format = 'carousel' }) {
      const content = [
        ...images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })),
        { type: 'text', text: [profileText(profile),
          images.length ? `The images above are slides/frames of a post the owner liked (in order).` : '',
          links.length ? `Reference links the owner liked (open them with web_fetch; if a page cannot be read, say so in source_note):\n${links.join('\n')}` : '',
          notes && `Owner's notes: ${notes}`,
          `Study the reference: its hook, structure, number of points, format and why it works. Then write ONE ${format} for this business in ${LANG[lang]} that uses the same idea and structure with new wording and this business's facts. Put the reference in source_url / source_note.`,
        ].filter(Boolean).join('\n\n') },
      ]
      const tools = links.length ? [{ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 4 }] : []
      return (await ask({ content, tools })).ideas.slice(0, 1)
    },
    /** The same idea in another language (a translation of the owner's own content). */
    async translate({ idea, lang }) {
      const { source_url, source_note, ...body } = idea
      const r = await ask({ effort: 'low', schema: SCHEMA, system: `You translate Instagram content for an Uzbek business into ${LANG[lang]}. Keep meaning, tone, structure and placeholders like [narx] exactly; adapt hashtags to the language; natural, not literal.`,
        content: `Translate this idea to ${LANG[lang]}. Return it as the single item of "ideas", same fields.\n${JSON.stringify({ ...body, source_url, source_note })}` })
      return r.ideas[0]
    },
  }
}

function fake() {
  return {
    async fromReference({ profile, images = [], links = [] }) {
      const [first] = await this.generate({ profile, count: 2 }).then((xs) => xs.filter((x) => x.format === 'carousel'))
      return [{ ...first, title: `${first.title} (namunadan)`, source_url: links[0] ?? '', source_note: `Namuna: ${images.length} ta rasm, ${links.length} ta havola; tuzilma olindi, matn qayta yozildi (demo)` }]
    },
    async translate({ idea, lang }) {
      const tag = { ru: 'RU', en: 'EN', uz: 'UZ' }[lang]
      return { ...idea, title: `[${tag}] ${idea.title}`, caption: `[${tag}] ${idea.caption}`, slides: idea.slides.map((x) => ({ title: `[${tag}] ${x.title}`, text: x.text })),
        scenes: idea.scenes.map((x) => ({ ...x, text: `[${tag}] ${x.text}` })) }
    },
    async generate({ profile, count = 5 }) {
      const n = profile.niche || 'biznes'
      const base = [
        { format: 'reel', title: `${n}: mijozlar eng ko'p beradigan 3 savol`, hook: 'Bu 3 savolni har kuni eshitaman…', why: 'Savol-javob formatidagi reels nishada ko\'p saqlanadi (namuna)',
          caption: `Mijozlarimiz eng ko'p so'raydigan 3 savolga javob 👇\nSizda boshqa savol bormi? Izohda yozing.`, hashtags: ['#savoljavob', '#uzbekistan'],
          scenes: [{ say: 'Bu 3 savolni har kuni eshitaman.', show: 'Yuz, yaqin kadr', text: '3 TA SAVOL', seconds: 3 },
            { say: 'Birinchisi: narxi qancha?', show: 'Mahsulot yoki ish joyi', text: '1. Narxi?', seconds: 8 },
            { say: 'Ikkinchisi: qancha vaqtda?', show: 'Jarayon', text: '2. Muddati?', seconds: 8 },
            { say: 'Uchinchisi: kafolat bormi? Ha, [kafolat].', show: 'Natija', text: '3. Kafolat?', seconds: 8 },
            { say: 'Qolgan savollarni izohda yozing.', show: 'Yuz', text: 'Izohda yozing 👇', seconds: 3 }], slides: [] },
        { format: 'carousel', title: `${n}da 5 ta keng tarqalgan xato`, hook: '5 ta xato: siz ham qilyapsizmi?', why: 'Ro\'yxat ko\'rinishidagi carousellar saqlanishi yuqori (namuna)',
          caption: `Shu xatolardan qaysi birini qilgansiz? Raqamini izohda yozing 👇`, hashtags: ['#maslahat', '#biznes'], scenes: [],
          slides: [{ title: 'Narxni yashirish', text: 'Mijoz narxni topa olmasa, ketadi.' }, { title: 'Javob kech', text: '1 soatdan keyin javob — yo\'qotilgan mijoz.' },
            { title: 'Bitta post, ko\'p mavzu', text: 'Har postda bitta fikr.' }, { title: 'Chaqiriqsiz post', text: 'Har post oxirida nima qilishni ayting.' }, { title: 'Natija ko\'rsatmaslik', text: 'Oldin/keyin — eng kuchli dalil.' }] },
        { format: 'carousel', title: `${n}: boshlovchilar uchun qo'llanma`, hook: 'Saqlab qo\'ying, keyin kerak bo\'ladi', why: 'Qo\'llanma carousellari ko\'p ulashiladi (namuna)',
          caption: `Do'stingizga yuboring, unga ham kerak bo'ladi 📌`, hashtags: ['#qollanma'], scenes: [],
          slides: [{ title: '1-qadam', text: 'Maqsadni aniqlang.' }, { title: '2-qadam', text: 'To\'g\'ri tanlovni qiling.' }, { title: '3-qadam', text: 'Natijani tekshiring.' }] },
      ]
      return Array.from({ length: count }, (_, i) => ({ ...base[i % base.length], title: base[i % base.length].title + (i >= base.length ? ` (${i + 1})` : ''),
        source_url: '', source_note: i % 2 ? 'Ingliz tilidagi "5 mistakes" carousellari formatidan (demo)' : '' }))
    },
  }
}

export const ai = config.AI_DRIVER === 'claude' ? claude() : fake()
