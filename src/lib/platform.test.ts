import { afterEach, describe, expect, it, vi } from 'vitest'
import { detectPlatform, gateVariant, isInstalled } from './platform'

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

const UA = {
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  iosChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1',
  instagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
}

describe('gateVariant', () => {
  it.each([
    [UA.iosSafari, 'ios-safari'],
    [UA.iosChrome, 'ios-other-browser'],
    [UA.instagram, 'in-app'],
    [UA.androidChrome, 'android'],
    [UA.desktop, 'desktop'],
  ] as const)('%s', (ua, expected) => {
    expect(gateVariant(detectPlatform(ua))).toBe(expected)
  })
})
