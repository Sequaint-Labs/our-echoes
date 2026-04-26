import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  getAuthCookieDomain,
  isSupabaseAuthCookieName,
} from '../lib/auth/cookie-domain.mjs'

test('returns undefined (host-only) for bare localhost — Chromium drops Domain=localhost writes', () => {
  assert.equal(getAuthCookieDomain('localhost'), undefined)
})

test('returns undefined (host-only) for tenant subdomain on localhost', () => {
  // Chromium refuses Set-Cookie with Domain=localhost/.localhost from any
  // *.localhost host because the registered domain lookup returns empty for
  // the single-label TLD. Firefox partitions localhost cookies by port. We
  // therefore fall back to host-only in dev; cross-subdomain SSO works on the
  // canonical .ourechoes.org apex in production.
  assert.equal(getAuthCookieDomain('alex.localhost:3000'), undefined)
  assert.equal(
    getAuthCookieDomain('alexrutherford.localhost:3000'),
    undefined,
  )
})

test('returns .ourechoes.org for canonical apex', () => {
  assert.equal(getAuthCookieDomain('ourechoes.org'), '.ourechoes.org')
  assert.equal(getAuthCookieDomain('www.ourechoes.org'), '.ourechoes.org')
})

test('returns .ourechoes.org for tenant subdomain', () => {
  assert.equal(getAuthCookieDomain('alex.ourechoes.org'), '.ourechoes.org')
})

test('returns undefined for Vercel preview hosts', () => {
  assert.equal(
    getAuthCookieDomain('our-echoes-git-foo.vercel.app'),
    undefined,
  )
})

test('returns undefined for missing/unknown hosts', () => {
  assert.equal(getAuthCookieDomain(undefined), undefined)
  assert.equal(getAuthCookieDomain(null), undefined)
  assert.equal(getAuthCookieDomain(''), undefined)
  assert.equal(getAuthCookieDomain('127.0.0.1'), undefined)
  assert.equal(getAuthCookieDomain('example.com'), undefined)
  // Legacy domain is intentionally NOT in scope — it gets redirected to the
  // canonical host before any auth cookie would be set.
  assert.equal(getAuthCookieDomain('ourechoes.com'), undefined)
})

test('handles uppercase + trailing dot defensively', () => {
  assert.equal(getAuthCookieDomain('ALEX.LOCALHOST'), undefined)
  assert.equal(getAuthCookieDomain('alex.ourechoes.org.'), '.ourechoes.org')
})

test('isSupabaseAuthCookieName accepts sb-* and rejects others', () => {
  assert.equal(isSupabaseAuthCookieName('sb-abc-auth-token'), true)
  assert.equal(isSupabaseAuthCookieName('sb-abc-auth-token-code-verifier'), true)
  assert.equal(isSupabaseAuthCookieName('ph_xyz'), false)
  assert.equal(isSupabaseAuthCookieName('oe_consent'), false)
  assert.equal(isSupabaseAuthCookieName(''), false)
})
