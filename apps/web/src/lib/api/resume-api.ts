import { apiDownload, apiRequest, apiUpload, type UploadOptions } from './client'
import type {
  AnalysisDetail,
  AnalysisSummary,
  AnalyzeInput,
  CareerInterests,
  JdMatchDetail,
  JdMatchSummary,
  Page,
  RoleAdviceView,
  RoleDefinition,
  SkillDefinition,
  SkillEditsInput,
  UploadedFile,
} from './resume-types'

export const resumeApi = {
  roles: () => apiRequest<RoleDefinition[]>('/roles'),
  skills: () => apiRequest<SkillDefinition[]>('/skills'),
  analyze: (body: AnalyzeInput) =>
    apiRequest<AnalysisDetail>('/resumes/analyze', { method: 'POST', body }),
  analyses: (page: number, size: number) =>
    apiRequest<Page<AnalysisSummary>>(`/resumes/analyses?page=${page}&size=${size}`),
  analysis: (id: string) => apiRequest<AnalysisDetail>(`/resumes/analyses/${id}`),
  updateSkills: (id: string, body: SkillEditsInput) =>
    apiRequest<AnalysisDetail>(`/resumes/analyses/${id}/skills`, { method: 'PATCH', body }),
  deleteAnalysis: (id: string) => apiRequest<void>(`/resumes/analyses/${id}`, { method: 'DELETE' }),
  jdMatches: (id: string) => apiRequest<JdMatchSummary[]>(`/resumes/analyses/${id}/jd-matches`),
  jdMatch: (id: string, matchId: string) =>
    apiRequest<JdMatchDetail>(`/resumes/analyses/${id}/jd-matches/${matchId}`),
  createJdMatch: (id: string, text: string) =>
    apiRequest<JdMatchDetail>(`/resumes/analyses/${id}/jd-matches`, {
      method: 'POST',
      body: { text },
    }),
  deleteJdMatch: (id: string, matchId: string) =>
    apiRequest<void>(`/resumes/analyses/${id}/jd-matches/${matchId}`, { method: 'DELETE' }),
  roleAdvice: (id: string) => apiRequest<RoleAdviceView>(`/resumes/analyses/${id}/role-advice`),
  generateRoleAdvice: (id: string, refresh: boolean) =>
    apiRequest<RoleAdviceView>(
      `/resumes/analyses/${id}/role-advice${refresh ? '?refresh=true' : ''}`,
      {
        method: 'POST',
      },
    ),
  uploadFile: (file: File, options?: UploadOptions) => {
    const form = new FormData()
    form.append('file', file)
    return apiUpload<UploadedFile>('/resumes/files', form, options)
  },
  deleteFile: (id: string) => apiRequest<void>(`/resumes/files/${id}`, { method: 'DELETE' }),
  downloadFile: (id: string) => apiDownload(`/resumes/files/${id}/download`),
  careerInterests: () => apiRequest<CareerInterests>('/me/career-interests'),
  saveCareerInterests: (roleSlugs: string[]) =>
    apiRequest<CareerInterests>('/me/career-interests', { method: 'PUT', body: { roleSlugs } }),
}
