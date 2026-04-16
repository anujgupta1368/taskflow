import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password is required'),
})

export const registerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Minimum 8 characters'),
})

export const projectSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})

const dateRegex = /^\d{4}-\d{2}-\d{2}$/

export const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high']),
  assignee_id: z.string().optional(),
  due_date: z
    .string()
    .optional()
    .refine((v) => !v || dateRegex.test(v), { message: 'Invalid date' }),
})

export const editTaskSchema = createTaskSchema.partial().extend({
  title: z.string().min(1, 'Title is required'),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
})

export type LoginFormValues = z.infer<typeof loginSchema>
export type RegisterFormValues = z.infer<typeof registerSchema>
export type ProjectFormValues = z.infer<typeof projectSchema>
export type CreateTaskFormValues = z.infer<typeof createTaskSchema>
export type EditTaskFormValues = z.infer<typeof editTaskSchema>
