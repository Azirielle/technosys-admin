/** Fixed allowlist of error keys shown on /login; unknown ?message= values render nothing. */
export const LOGIN_MESSAGES = {
  missing_credentials: 'Please enter your username and password',
  invalid_credentials: 'Invalid username or password',
  inactive_account: 'This account is not active. Please contact HR.',
} as const

export type LoginMessageKey = keyof typeof LOGIN_MESSAGES

export function getLoginMessage(key: string | undefined): string | null {
  if (!key || !Object.hasOwn(LOGIN_MESSAGES, key)) return null
  return LOGIN_MESSAGES[key as LoginMessageKey]
}
