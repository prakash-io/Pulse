import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { username } from 'better-auth/plugins/username'
import { and, eq } from 'drizzle-orm'
import { createDb } from './db'
import { account as accountTable, emailOtps, schema, user as userTable } from './db/schema'
import type { WorkerEnv } from './env'

function sanitizeHandleBase(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20)

  if (cleaned.length >= 3) return cleaned
  return `pulse_${cleaned || 'user'}`.slice(0, 20)
}

function parseTrustedOrigins(env: WorkerEnv, baseURL: string): string[] {
  const origins = new Set<string>()

  try {
    origins.add(new URL(baseURL).origin)
  } catch {
    // ignore malformed baseURL
  }

  if (env.TRUSTED_ORIGINS) {
    for (const part of env.TRUSTED_ORIGINS.split(',')) {
      const trimmed = part.trim()
      if (trimmed) origins.add(trimmed)
    }
  }

  if (baseURL.startsWith('http://localhost') || baseURL.startsWith('http://127.0.0.1')) {
    origins.add('http://localhost:5173')
    origins.add('http://127.0.0.1:5173')
    origins.add('http://localhost:8787')
    origins.add('http://127.0.0.1:8787')
  }

  return Array.from(origins)
}

export function resolveBaseURL(env: WorkerEnv, requestUrl?: string): string {
  if (env.BETTER_AUTH_URL && env.BETTER_AUTH_URL.trim().length > 0) {
    return env.BETTER_AUTH_URL.trim().replace(/\/+$/, '')
  }
  if (requestUrl) {
    return new URL(requestUrl).origin
  }
  return 'http://localhost:5173'
}

export function createAuth(env: WorkerEnv, requestUrl?: string) {
  const db = createDb(env.DB)
  const baseURL = resolveBaseURL(env, requestUrl)
  const isHttps = baseURL.startsWith('https://')

  const socialProviders: NonNullable<Parameters<typeof betterAuth>[0]['socialProviders']> = {}

  const googleClientId = env.GOOGLE_CLIENT_ID?.trim()
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET?.trim()
  if (googleClientId && googleClientSecret) {
    socialProviders.google = {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    }
  }

  const githubClientId = env.GITHUB_CLIENT_ID?.trim()
  const githubClientSecret = env.GITHUB_CLIENT_SECRET?.trim()
  if (githubClientId && githubClientSecret) {
    socialProviders.github = {
      clientId: githubClientId,
      clientSecret: githubClientSecret,
    }
  }

  return betterAuth({
    appName: 'PULSE',
    baseURL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: parseTrustedOrigins(env, baseURL),
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: false,
      requireEmailVerification: true,
    },
    emailVerification: {
      autoSignInAfterVerification: true,
    },
    socialProviders,
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['google', 'github'],
      },
    },
    user: {
      additionalFields: {
        timezone: {
          type: 'string',
          required: false,
          defaultValue: 'UTC',
          input: true,
        },
        onboarded: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
        onboardingStep: {
          type: 'number',
          required: false,
          defaultValue: 0,
          input: false,
        },
        dailyHabitGoal: {
          type: 'number',
          required: false,
          defaultValue: 3,
          input: false,
        },
        habitInterests: {
          type: 'string',
          required: false,
          defaultValue: '[]',
          input: false,
        },
        reminderTime: {
          type: 'string',
          required: false,
          input: false,
        },
        notificationsEnabled: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
        ghostMode: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
        profileVisibility: {
          type: 'string',
          required: false,
          defaultValue: 'friends',
          input: false,
        },
        activityVisibility: {
          type: 'string',
          required: false,
          defaultValue: 'friends',
          input: false,
        },
        dailyReminders: {
          type: 'boolean',
          required: false,
          defaultValue: true,
          input: false,
        },
      },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
        displayUsername: true,
      }),
    ],
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh every 24h
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      storage: 'database',
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'],
      },
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (incomingUser) => {
            const rawUsername =
              typeof incomingUser.username === 'string' && incomingUser.username.trim().length >= 3
                ? incomingUser.username.trim()
                : ''

            let finalUsername = rawUsername
              ? sanitizeHandleBase(rawUsername)
              : sanitizeHandleBase(
                  (incomingUser.email?.split('@')[0] || incomingUser.name || 'member').toString()
                )

            // Ensure uniqueness for OAuth / auto-generated usernames
            const existing = await db
              .select({ id: userTable.id })
              .from(userTable)
              .where(eq(userTable.username, finalUsername))
              .limit(1)

            if (existing.length > 0) {
              const suffix = crypto.randomUUID().slice(0, 6)
              finalUsername = `${finalUsername.slice(0, 22)}_${suffix}`
            }

            return {
              data: {
                ...incomingUser,
                username: finalUsername,
                displayUsername:
                  typeof incomingUser.displayUsername === 'string' && incomingUser.displayUsername.trim()
                    ? incomingUser.displayUsername.trim()
                    : finalUsername,
                timezone:
                  typeof incomingUser.timezone === 'string' && incomingUser.timezone.trim()
                    ? incomingUser.timezone.trim()
                    : 'UTC',
                onboarded: false,
                onboardingStep: 0,
                dailyHabitGoal: 3,
                habitInterests: '[]',
                reminderTime: null,
                notificationsEnabled: false,
                ghostMode: false,
                profileVisibility: 'friends',
                activityVisibility: 'friends',
                dailyReminders: true,
              },
            }
          },
        },
      },
      account: {
        create: {
          before: async (incomingAccount) => {
            // Prevent pre-hijacking: if an attacker planted an unverified password signup before the real
            // owner signed in with a trusted OAuth provider, wipe the unverified credential & pending OTPs.
            if (incomingAccount.providerId !== 'credential' && incomingAccount.userId) {
              const targetUser = await db
                .select({ emailVerified: userTable.emailVerified })
                .from(userTable)
                .where(eq(userTable.id, incomingAccount.userId))
                .limit(1)

              if (targetUser[0] && !targetUser[0].emailVerified) {
                await db
                  .delete(accountTable)
                  .where(
                    and(
                      eq(accountTable.userId, incomingAccount.userId),
                      eq(accountTable.providerId, 'credential')
                    )
                  )
                await db.delete(emailOtps).where(eq(emailOtps.userId, incomingAccount.userId))
              }
            }
            return { data: incomingAccount }
          },
        },
      },
    },
  })
}

export type PulseAuth = ReturnType<typeof createAuth>
