import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface UiState {
  onboardingComplete: boolean
  disclaimerAcknowledged: boolean
  completeOnboarding: () => void
  acknowledgeDisclaimer: () => void
  resetOnboarding: () => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      onboardingComplete: false,
      disclaimerAcknowledged: false,
      completeOnboarding: () => set({ onboardingComplete: true }),
      acknowledgeDisclaimer: () => set({ disclaimerAcknowledged: true }),
      resetOnboarding: () => set({ onboardingComplete: false }),
    }),
    { name: 'calory-ui' },
  ),
)
