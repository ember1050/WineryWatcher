import { strings } from '../../strings'
import type { PasswordRule } from '../../ui/PasswordInput'

/** The server's only rule (Supabase auth, password_min_length): at least 8 characters, no others. */
export const passwordMinLength = 8

/** What a new password needs, ticked as it's typed. */
export const newPasswordRules = (password: string): PasswordRule[] => [
  { text: strings.common.password.minLength(passwordMinLength), met: password.length >= passwordMinLength },
]
