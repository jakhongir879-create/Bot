export class HttpError extends Error {
  constructor(status, code, message) { super(message ?? code); this.status = status; this.code = code }
}
export const bad = (code, msg) => new HttpError(400, code, msg)
export const notFound = (msg = 'Topilmadi') => new HttpError(404, 'not_found', msg)
export const forbidden = (msg = 'Ruxsat yo\'q') => new HttpError(403, 'forbidden', msg)
export const conflict = (code, msg) => new HttpError(409, code, msg)
