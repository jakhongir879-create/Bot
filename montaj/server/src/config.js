import { z } from 'zod'

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1')
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET: at least 32 characters'),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  API_PUBLIC_URL: z.string().url().default('http://localhost:8080'),

  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  BOT_MODE: z.enum(['polling', 'webhook', 'off']).default('off'),
  ADMIN_TELEGRAM_IDS: z.string().default(''),

  STORAGE_DRIVER: z.enum(['r2', 'local']).default('local'),
  LOCAL_STORAGE_DIR: z.string().default('./.storage'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),

  STT_DRIVER: z.enum(['elevenlabs', 'fake']).default('fake'),
  ELEVENLABS_API_KEY: z.string().optional(),

  PAYMENT_TEST_MODE: bool.default('true'),
  PAYME_MERCHANT_ID: z.string().optional(),
  PAYME_KEY: z.string().optional(),
  CLICK_SERVICE_ID: z.string().optional(),
  CLICK_MERCHANT_ID: z.string().optional(),
  CLICK_SECRET_KEY: z.string().optional(),

  AI_DRIVER: z.enum(['claude', 'fake']).default('fake'), // claude: ANTHROPIC_API_KEY in the environment
  IG_DRIVER: z.enum(['graph', 'fake']).default('fake'),
  IG_APP_ID: z.string().optional(),
  IG_APP_SECRET: z.string().optional(),
  IG_REDIRECT_URI: z.string().url().optional(),
  IG_GRAPH_VERSION: z.string().default('v21.0'),

  RUN_JOBS: bool.default('true'),
  // per IP per minute. Mobile carriers put many users behind one IP (CGNAT), so not too low.
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(60),
})

function load() {
  const parsed = Env.safeParse(process.env)
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Invalid environment:\n${msg}`)
  }
  const c = parsed.data
  if (c.STORAGE_DRIVER === 'r2' && !(c.R2_ACCOUNT_ID && c.R2_ACCESS_KEY_ID && c.R2_SECRET_ACCESS_KEY && c.R2_BUCKET)) {
    throw new Error('STORAGE_DRIVER=r2 needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET')
  }
  if (c.STT_DRIVER === 'elevenlabs' && !c.ELEVENLABS_API_KEY) throw new Error('STT_DRIVER=elevenlabs needs ELEVENLABS_API_KEY')
  if (c.IG_DRIVER === 'graph' && !(c.IG_APP_ID && c.IG_APP_SECRET && c.IG_REDIRECT_URI)) throw new Error('IG_DRIVER=graph needs IG_APP_ID, IG_APP_SECRET, IG_REDIRECT_URI')
  if (c.BOT_MODE !== 'off' && !c.TELEGRAM_BOT_TOKEN) throw new Error('BOT_MODE needs TELEGRAM_BOT_TOKEN')
  if (c.NODE_ENV === 'production' && (c.STORAGE_DRIVER === 'local' || c.STT_DRIVER === 'fake')) {
    throw new Error('production needs STORAGE_DRIVER=r2 and a real STT_DRIVER')
  }
  c.adminIds = new Set(c.ADMIN_TELEGRAM_IDS.split(',').map((s) => s.trim()).filter(Boolean))
  return c
}

export const config = load()
