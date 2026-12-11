export const DEVELOPER_ROLES = ['Frontend', 'Backend', 'Full-stack', 'Mobile', 'Game development', 'DevOps / infrastructure', 'QA / testing', 'Other', 'Still exploring'] as const
export type DeveloperRole = typeof DEVELOPER_ROLES[number]
export const validUsername = (username: string): boolean => /^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/.test(username.trim())
export const suggestedUsername = (username: string): string => username.replace(/[^A-Za-z0-9_-]/g, '').replace(/^[^A-Za-z0-9]+/, '').slice(0, 24)
