// Run from Admin-side: node --test src/lib/password.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PASSWORD_RULE, passwordProblem } from './password.ts'

test('password rule', () => {
  assert.notEqual(passwordProblem('        '), null) // only spaces
  assert.notEqual(passwordProblem(' Abc12345'), null) // space at the start
  assert.equal(passwordProblem('Ab1   c'), PASSWORD_RULE) // 4 characters plus spaces
  assert.equal(passwordProblem('abcdefgh'), PASSWORD_RULE) // no capital, no number
  assert.equal(passwordProblem('Abcdefgh'), PASSWORD_RULE) // no number
  assert.equal(passwordProblem('abcdefg1'), PASSWORD_RULE) // no capital
  assert.equal(passwordProblem('Abcdefg1'), null)
  assert.equal(passwordProblem('My pass 12'), null) // spaces inside are fine
})
