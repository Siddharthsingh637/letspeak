export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < 2) return "Please enter your full name.";
  if (trimmed.length > 100) return "Full name must be 100 characters or fewer.";
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const normalized = normalizeEmail(value);
  if (!normalized) return "Please enter your email address.";
  if (normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    return "Enter a valid email address, like you@example.com.";
  }
  return undefined;
}

export function validatePassword(value: string, email?: string): string | undefined {
  if (!value) return "Please enter a password.";
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (value.length > MAX_PASSWORD_LENGTH) {
    return `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  }
  if (!value.trim()) {
    return "Password cannot be blank.";
  }
  if (email && value.trim().toLowerCase() === normalizeEmail(email)) {
    return "Password cannot be the same as your email address.";
  }
  return undefined;
}

export function validateConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) return "Please confirm your password.";
  if (confirm !== password) return "Passwords don't match.";
  return undefined;
}
