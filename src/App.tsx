import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { InstalledOnly } from './components/InstalledOnly'
import { SessionGate } from './components/SessionGate'
import { queryClient } from './lib/queryClient'
import { TabLayout } from './components/TabLayout'
import { Analyzing } from './screens/Analyzing'
import { Detail } from './screens/Detail'
import { History } from './screens/History'
import { Onboarding } from './screens/Onboarding'
import { Photo } from './screens/Photo'
import { Result } from './screens/Result'
import { Settings } from './screens/Settings'
import { useUiStore } from './stores/uiStore'

function AppRoutes() {
  const onboardingComplete = useUiStore((s) => s.onboardingComplete)

  if (!onboardingComplete) {
    return (
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/photo" replace />} />
      <Route path="/onboarding" element={<Navigate to="/photo" replace />} />
      <Route element={<TabLayout />}>
        <Route path="/photo" element={<Photo />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      {/* Modal pushes (no tab bar) */}
      <Route path="/analyzing" element={<Analyzing />} />
      <Route path="/result" element={<Result />} />
      <Route path="/history/:id" element={<Detail />} />
      <Route path="*" element={<Navigate to="/photo" replace />} />
    </Routes>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <InstalledOnly>
        <SessionGate>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </SessionGate>
      </InstalledOnly>
    </QueryClientProvider>
  )
}
