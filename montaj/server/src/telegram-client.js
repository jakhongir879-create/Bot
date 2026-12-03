// grammY uses its own HTTPS agent and ignores HTTPS_PROXY. Where an outbound proxy is required
// (some hosts and sandboxes), route Bot API calls through it. Without HTTPS_PROXY this is a no-op.
import { HttpsProxyAgent } from 'https-proxy-agent'

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
export const telegramClientOptions = proxy ? { baseFetchConfig: { agent: new HttpsProxyAgent(proxy), compress: true } } : {}
