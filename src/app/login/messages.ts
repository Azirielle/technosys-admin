/** Fixed allowlist of error keys shown on /login; unknown ?message= values render nothing. */
export const LOGIN_MESSAGES = {
  missing_credentials: 'Please enter your username and password',
  invalid_credentials: 'Invalid username or password',
  wrong_2_left: 'Wrong username or password. 2 tries left.',
  wrong_1_left: 'Wrong username or password. 1 try left.',
  locked_out: 'Too many wrong passwords. Try again in 15 minutes, or ask the CEO to reset your password.',
  inactive_account: 'This account is not active. Please contact HR.',
} as const

export type LoginMessageKey = keyof typeof LOGIN_MESSAGES

export function getLoginMessage(key: string | undefined): string | null {
  if (!key || !Object.hasOwn(LOGIN_MESSAGES, key)) return null
  return LOGIN_MESSAGES[key as LoginMessageKey]
}
