/**
 * HTML sanitization utilities to prevent XSS attacks
 */

/**
 * Escapes HTML special characters to prevent XSS
 */
export function escapeHtml(unsafe: string): string {
  if (typeof unsafe !== 'string') {
    return '';
  }
  
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Sanitizes text for use in PDF generation
 * Removes/replaces potentially dangerous characters
 */
export function sanitizeForPdf(input: string | null | undefined): string {
  if (!input) {
    return '';
  }
  
  // Convert to string and escape HTML
  const escaped = escapeHtml(String(input));
  
  // Remove or replace potentially problematic characters
  return escaped
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // Remove control characters
    .replace(/\r\n/g, '\n') // Normalize line endings
    .replace(/\r/g, '\n')
    .trim();
}

/**
 * Truncates text to a maximum length with ellipsis
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - 3) + '...';
}

/**
 * Validates and sanitizes phone numbers
 */
export function sanitizePhone(phone: string | null | undefined): string {
  if (!phone) {
    return '';
  }
  
  // Remove all non-digit, non-space, non-bracket, non-dash, non-plus characters
  return phone.replace(/[^\d\s\+\-\(\)]/g, '').trim();
}