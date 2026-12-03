import { useQuery } from '@tanstack/react-query'
import * as api from './api.js'

export const qk = { me: ['me'], types: ['types'], styles: (t) => ['styles', t], packages: ['packages'],
  montages: ['montages'], montage: (id) => ['montage', id], payments: ['payments'], instagram: ['instagram'], slots: ['slots'], posts: ['posts'], smmProfile: ['smmProfile'], ideas: ['ideas'] }

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: api.getMe, retry: 1, networkMode: 'always' }) // offline must error, not pause (bug B3)
export const useTypes = () => useQuery({ queryKey: qk.types, queryFn: api.listTypes, staleTime: Infinity })
export const useStyles = (type) => useQuery({ queryKey: qk.styles(type), queryFn: () => api.listStyles(type), staleTime: Infinity })
export const usePackages = () => useQuery({ queryKey: qk.packages, queryFn: api.listPackages, staleTime: Infinity })
const ACTIVE = ['uploading', 'transcribing', 'queued', 'rendering']
export const useMontages = () => useQuery({ queryKey: qk.montages, queryFn: api.listMontages,
  refetchInterval: (q) => (q.state.data?.some((m) => ACTIVE.includes(m.status)) ? 1000 : false) })
export const useMontage = (id) => useQuery({ queryKey: qk.montage(id), queryFn: () => api.getMontage(id),
  refetchInterval: (q) => (ACTIVE.includes(q.state.data?.status) ? 1000 : false), retry: false })
export const useInstagram = () => useQuery({ queryKey: qk.instagram, queryFn: api.getInstagram })
export const useSlots = () => useQuery({ queryKey: qk.slots, queryFn: api.getSlots })
export const usePosts = () => useQuery({ queryKey: qk.posts, queryFn: api.listPosts,
  refetchInterval: (q) => (q.state.data?.some((p) => ['scheduled', 'publishing'].includes(p.status)) ? 15_000 : false) })
export const useSmmProfile = () => useQuery({ queryKey: qk.smmProfile, queryFn: api.getSmmProfile })
export const useIdeas = () => useQuery({ queryKey: qk.ideas, queryFn: api.listIdeas })
