/**
 * Username rules — mirror of SocialRegistry.isValidUsername (the contract is
 * the final authority; this only gives instant feedback).
 */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

/** Lowercases, trims, and drops a leading "@" the user may type. */
export function normalizeUsernameInput(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export type UsernameFormatError =
  | "empty"
  | "too_short"
  | "too_long"
  | "invalid_chars";

export function validateUsernameFormat(username: string): UsernameFormatError | null {
  if (username.length === 0) return "empty";
  if (!/^[a-z0-9_]*$/.test(username)) return "invalid_chars";
  if (username.length < USERNAME_MIN_LENGTH) return "too_short";
  if (username.length > USERNAME_MAX_LENGTH) return "too_long";
  return null;
}

export const USERNAME_ERROR_MESSAGE: Record<UsernameFormatError, string> = {
  empty: "Enter a username.",
  too_short: `Use at least ${USERNAME_MIN_LENGTH} characters.`,
  too_long: `Use at most ${USERNAME_MAX_LENGTH} characters.`,
  invalid_chars: "Use only lowercase letters, numbers and underscores.",
};

/** Route-safe check for /u/[username] params. */
export function isCanonicalUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value);
}
