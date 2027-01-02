import { apiRequest } from './client'
import type { NotesAnswer, Recommendation, Roadmap, RoadmapSetup } from './roadmap-types'

export const roadmapApi = {
  get: () => apiRequest<Roadmap>('/student/roadmap'),
  setup: (body: RoadmapSetup) => apiRequest<Roadmap>('/student/roadmap', { method: 'PUT', body }),
  replan: () => apiRequest<Roadmap>('/student/roadmap/replan', { method: 'POST' }),
  tick: (taskId: string, done: boolean) =>
    apiRequest<Roadmap>(`/student/roadmap/tasks/${taskId}`, { method: 'PATCH', body: { done } }),
  recommendations: () => apiRequest<Recommendation[]>('/student/roadmap/recommendations'),
  notes: () => apiRequest<NotesAnswer>('/student/roadmap/notes', { method: 'POST' }),
}
