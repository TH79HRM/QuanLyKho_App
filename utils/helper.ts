import dayjs from 'dayjs';

/**
 * Formats a currency number into VND format.
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
}

/**
 * Formats a date string using dayjs.
 */
export function formatDate(date: string | Date, formatStr = 'DD/MM/YYYY HH:mm'): string {
  return dayjs(date).format(formatStr);
}

/**
 * Truncates text to a maximum length.
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}
