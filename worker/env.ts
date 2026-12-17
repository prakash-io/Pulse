export interface WorkerEnv extends Omit<Env, 'ALLOW_DEMO_AUTH' | 'BETTER_AUTH_URL'> {
  ALLOW_DEMO_AUTH?: string
  BETTER_AUTH_SECRET: string
  BETTER_AUTH_URL?: string
  TRUSTED_ORIGINS?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
}
