import { z } from 'zod'

export const exemptionSchema = z.object({
  studentEmail: z.string().trim().min(1, 'Enter the student email').email('Enter a valid email'),
  extraMinutes: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, 'Enter whole minutes, 0 to 180')
    .refine((v) => Number(v) <= 180, 'Use 180 minutes or fewer'),
  noCamera: z.boolean(),
  note: z.string().trim().max(500, 'Use 500 characters or fewer'),
})
export type ExemptionValues = z.infer<typeof exemptionSchema>
