/**
 * Checks if a string is a valid email address.
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Checks if a string is a valid phone number.
 */
export function isValidPhone(phone: string): boolean {
  const phoneRegex = /^(0|84)(3|5|7|8|9)[0-9]{8}$/;
  return phoneRegex.test(phone);
}

/**
 * Checks if a string is empty or whitespace only.
 */
export function isEmpty(value: string | null | undefined): boolean {
  return !value || value.trim().length === 0;
}
