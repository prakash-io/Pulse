import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/sqlite-core'

/* ── Better Auth Managed Tables ── */

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  username: text('username').unique(),
  displayUsername: text('display_username'),
  timezone: text('timezone').notNull().default('UTC'),
  onboarded: integer('onboarded', { mode: 'boolean' }).notNull().default(false),
  onboardingStep: integer('onboarding_step').notNull().default(0),
  dailyHabitGoal: integer('daily_habit_goal').notNull().default(3),
  habitInterests: text('habit_interests').notNull().default('[]'),
  reminderTime: text('reminder_time'),
  notificationsEnabled: integer('notifications_enabled', { mode: 'boolean' }).notNull().default(false),
  ghostMode: integer('ghost_mode', { mode: 'boolean' }).notNull().default(false),
  profileVisibility: text('profile_visibility').notNull().default('friends'),
  activityVisibility: text('activity_visibility').notNull().default('friends'),
  dailyReminders: integer('daily_reminders', { mode: 'boolean' }).notNull().default(true),
  deletionRequestedAt: integer('deletion_requested_at', { mode: 'timestamp_ms' }),
  scheduledPurgeAt: integer('scheduled_purge_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)]
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('account_user_id_idx').on(table.userId),
    uniqueIndex('account_provider_account_uq').on(table.providerId, table.accountId),
  ]
)

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)]
)

export const rateLimit = sqliteTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
})

/* ── Pulse Application Domain Tables ── */

export const habits = sqliteTable(
  'habits',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category').notNull(),
    icon: text('icon').notNull(),
    accentColor: text('accent_color').notNull(),
    type: text('type').notNull(),
    targetValue: real('target_value').notNull(),
    unit: text('unit').notNull(),
    frequency: text('frequency').notNull(),
    selectedDays: text('selected_days').notNull(),
    reminderTime: text('reminder_time'),
    timezone: text('timezone').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    restDays: text('rest_days').notNull().default('[]'),
    privacy: text('privacy').notNull().default('friends'),
    tags: text('tags').notNull().default('[]'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    order: integer('sort_order').notNull().default(0),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('habits_user_archived_idx').on(table.userId, table.archived, table.order)]
)

export const habitCompletions = sqliteTable(
  'habit_completions',
  {
    id: text('id').primaryKey(),
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    value: real('value').notNull(),
    notes: text('notes'),
    mood: text('mood'),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    completedAt: text('completed_at').notNull(),
  },
  (table) => [
    index('completions_user_date_idx').on(table.userId, table.date),
    index('completions_habit_date_idx').on(table.habitId, table.date),
  ]
)

export const focusSessions = sqliteTable(
  'focus_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    habitId: text('habit_id').references(() => habits.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    duration: integer('duration').notNull(),
    elapsed: integer('elapsed').notNull().default(0),
    status: text('status').notNull(),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    startedAt: text('started_at').notNull(),
    completedAt: text('completed_at'),
  },
  (table) => [index('focus_user_started_idx').on(table.userId, table.startedAt)]
)

export const friendships = sqliteTable(
  'friendships',
  {
    id: text('id').primaryKey(),
    requesterId: text('requester_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    addresseeId: text('addressee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').notNull(), // 'pending' | 'accepted' | 'blocked'
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('friendships_pair_uq').on(table.requesterId, table.addresseeId),
    index('friendships_addressee_idx').on(table.addresseeId, table.status),
  ]
)

export const challenges = sqliteTable(
  'challenges',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    habitType: text('habit_type').notNull(),
    targetPerDay: real('target_per_day').notNull(),
    unit: text('unit').notNull(),
    durationDays: integer('duration_days').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    creatorId: text('creator_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    privacy: text('privacy').notNull().default('public'),
    status: text('status').notNull().default('active'),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('challenges_creator_idx').on(table.creatorId),
    index('challenges_privacy_idx').on(table.privacy),
  ]
)

export const challengeParticipants = sqliteTable(
  'challenge_participants',
  {
    id: text('id').primaryKey(),
    challengeId: text('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    progress: integer('progress').notNull().default(0),
    daysCompleted: integer('days_completed').notNull().default(0),
    currentStreak: integer('current_streak').notNull().default(0),
    lastLoggedDate: text('last_logged_date'),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    joinedAt: text('joined_at').notNull(),
  },
  (table) => [
    uniqueIndex('challenge_participant_uq').on(table.challengeId, table.userId),
    index('challenge_participant_user_idx').on(table.userId),
  ]
)

export const communities = sqliteTable(
  'communities',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    creatorId: text('creator_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    privacy: text('privacy').notNull().default('open'),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('communities_privacy_idx').on(table.privacy)]
)

export const communityMembers = sqliteTable(
  'community_members',
  {
    communityId: text('community_id')
      .notNull()
      .references(() => communities.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    joinedAt: text('joined_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.communityId, table.userId] }),
    index('community_members_user_idx').on(table.userId),
  ]
)

export const activityFeed = sqliteTable(
  'activity_feed',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    message: text('message').notNull(),
    metadata: text('metadata'),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('activity_feed_user_created_idx').on(table.userId, table.createdAt)]
)

export const userAchievements = sqliteTable(
  'user_achievements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id').notNull(),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    earnedAt: text('earned_at').notNull(),
  },
  (table) => [uniqueIndex('user_achievements_uq').on(table.userId, table.achievementId)]
)

export const emailOtps = sqliteTable(
  'email_otps',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull().default('email-verification'),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    consumedAt: integer('consumed_at', { mode: 'timestamp_ms' }),
    lastSentAt: integer('last_sent_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('email_otps_lookup_idx').on(table.email, table.purpose, table.consumedAt, table.expiresAt),
    index('email_otps_user_idx').on(table.userId),
  ]
)

export const cookieConsents = sqliteTable(
  'cookie_consents',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id').notNull(),
    policyVersion: text('policy_version').notNull(),
    necessary: integer('necessary', { mode: 'boolean' }).notNull().default(true),
    functional: integer('functional', { mode: 'boolean' }).notNull().default(false),
    analytics: integer('analytics', { mode: 'boolean' }).notNull().default(false),
    marketing: integer('marketing', { mode: 'boolean' }).notNull().default(false),
    source: text('source').notNull().default('banner'),
    consentedAt: integer('consented_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('cookie_consents_subject_uq').on(table.subjectId),
    index('cookie_consents_user_idx').on(table.userId),
  ]
)

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    eventType: text('event_type').notNull(),
    outcome: text('outcome').notNull(),
    ipMasked: text('ip_masked'),
    userAgent: text('user_agent'),
    metadata: text('metadata'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('audit_logs_user_created_idx').on(table.userId, table.createdAt),
    index('audit_logs_event_created_idx').on(table.eventType, table.createdAt),
  ]
)

export const schema = {
  user,
  session,
  account,
  verification,
  rateLimit,
  habits,
  habitCompletions,
  focusSessions,
  friendships,
  challenges,
  challengeParticipants,
  communities,
  communityMembers,
  activityFeed,
  userAchievements,
  emailOtps,
  cookieConsents,
  auditLogs,
}
