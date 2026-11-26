import { afterEach, describe, expect, it, vi } from 'vitest'
import { isInstalled } from './platform'

function stubWindow(standaloneMatch: boolean, iosStandalone?: boolean) {
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: standaloneMatch }),
    navigator: { standalone: iosStandalone },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('isInstalled', () => {
  it('is true for display-mode: standalone', () => {
    stubWindow(true)
    expect(isInstalled()).toBe(true)
  })
  it('is true for iOS navigator.standalone', () => {
    stubWindow(false, true)
    expect(isInstalled()).toBe(true)
  })
  it('is false in a normal browser tab', () => {
    stubWindow(false, false)
    expect(isInstalled()).toBe(false)
  })
})
