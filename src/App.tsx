import { Routes, Route } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { AuthProvider } from '@/lib/auth-context'
import { ConsentProvider } from '@/lib/consent-context'
import { CookieConsentManager } from '@/components/legal/CookieConsent'

// Lazy-loaded routes for code splitting
const LandingPage = lazy(() => import('@/pages/LandingPage'))
const PrivacyPolicyPage = lazy(() => import('@/pages/legal/PrivacyPolicyPage'))
const TermsPage = lazy(() => import('@/pages/legal/TermsPage'))
const CookiePolicyPage = lazy(() => import('@/pages/legal/CookiePolicyPage'))
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const SignupPage = lazy(() => import('@/pages/auth/SignupPage'))
const AppLayout = lazy(() => import('@/pages/app/AppLayout'))
const Dashboard = lazy(() => import('@/pages/app/Dashboard'))
const OnboardingPage = lazy(() => import('@/pages/app/OnboardingPage'))
const HabitsPage = lazy(() => import('@/pages/app/HabitsPage'))
const CalendarPage = lazy(() => import('@/pages/app/CalendarPage'))
const AnalyticsPage = lazy(() => import('@/pages/app/AnalyticsPage'))
const FriendsPage = lazy(() => import('@/pages/app/FriendsPage'))
const CommunitiesPage = lazy(() => import('@/pages/app/CommunitiesPage'))
const ChallengesPage = lazy(() => import('@/pages/app/ChallengesPage'))
const FocusPage = lazy(() => import('@/pages/app/FocusPage'))
const ProfilePage = lazy(() => import('@/pages/app/ProfilePage'))
const SettingsPage = lazy(() => import('@/pages/app/SettingsPage'))

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-[#080808] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-8 h-8 border-2 border-[#303030] border-t-[#C7F36B] rounded-full animate-spin" />
        <p className="text-[#858585] text-sm">Loading...</p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ConsentProvider>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {/* Marketing & Legal */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/cookies" element={<CookiePolicyPage />} />

            {/* Auth */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          {/* Application */}
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="onboarding" element={<OnboardingPage />} />
            <Route path="habits" element={<HabitsPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="friends" element={<FriendsPage />} />
            <Route path="communities" element={<CommunitiesPage />} />
            <Route path="challenges" element={<ChallengesPage />} />
            <Route path="focus" element={<FocusPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
        <CookieConsentManager />
        </Suspense>
      </ConsentProvider>
    </AuthProvider>
  )
}
