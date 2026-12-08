export const EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MIN_PASSWORD_LENGTH = 8;

export function validateName(value: string): string | undefined {
  if (!value.trim()) return "Please enter your full name.";
  if (value.trim().length < 2) return "Please enter your full name.";
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  if (!value.trim()) return "Please enter your email address.";
  if (!EMAIL_PATTERN.test(value.trim())) {
    return "Enter a valid email address, like you@example.com.";
  }
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (!value) return "Please enter a password.";
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return undefined;
}

export function validateConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) return "Please confirm your password.";
  if (confirm !== password) return "Passwords don't match.";
  return undefined;
}
