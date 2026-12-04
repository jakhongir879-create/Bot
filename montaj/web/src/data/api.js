// Picks the data layer: VITE_FAKE_API=1 runs the whole app in the browser with no server (demo).
import * as fake from './api.fake.js'
import * as real from './api.real.js'

const impl = import.meta.env.VITE_FAKE_API === '1' ? fake : real
export const isFake = impl === fake

export const {
  ApiError, loginWithTelegram, logout, getMe, updateMe, deleteMe, listTypes, listStyles, listPackages,
  createMontage, uploadMontageFile, getMontage, listMontages, saveTranscript, approveMontage, cancelMontage,
  requestFix, setMontageOptions, createPayment, completeTestPayment, listPayments,
  getInstagram, connectInstagram, disconnectInstagram, getSlots, setSlots, listPosts, createPost, setPostCaption, approvePost, cancelPost, getPostMedia, createCarousel,
  getSmmProfile, setSmmProfile, listIdeas, generateIdeas, ideaToCarousel, dismissIdea, ideaFromReference, translateIdea,
} = impl
export const getDownloadUrl = impl.getDownloadUrl ?? (async () => null)
export const downloadSrt = impl.downloadSrt ?? null
