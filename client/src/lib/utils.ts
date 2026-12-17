import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Format currency strictly without float precision corruption.
 */
export function formatMoney(amount: number | string | undefined | null, currency = 'USD'): string {
  if (amount === undefined || amount === null || amount === '') {
    return `$0.00 ${currency}`;
  }

  const num = typeof amount === 'number' ? amount : parseFloat(String(amount));
  if (isNaN(num)) {
    return `$0.00 ${currency}`;
  }

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);

  const symbols: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: 'CA$',
    AUD: 'AU$',
    JPY: '¥',
    CHF: 'CHF ',
    NZD: 'NZ$',
  };

  const symbol = symbols[currency.toUpperCase()] || `${currency} `;
  return `${symbol}${formattedNumber}`;
}

/** Formats a timestamp as a date input value using the viewer's local calendar. */
export function toLocalDateInput(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatDate(date: string | Date | undefined | null): string {
  if (!date) return '—';
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTime(date: string | Date | undefined | null): string {
  if (!date) return '—';
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

/**
 * Extracts a safe, user-friendly error message from API errors.
 * Never leaks raw server traces, tokens, or unhandled internals.
 */
export function getFriendlyErrorMessage(err: unknown): string {
  if (!err) return 'An unexpected error occurred. Please try again.';

  if (typeof err === 'string') {
    return err;
  }

  const apiErr = err as {
    response?: {
      status?: number;
      data?: {
        error?: {
          code?: string;
          message?: string;
          details?: Array<{ field?: string; message: string }> | unknown;
        };
        message?: string;
      };
    };
    code?: string;
    message?: string;
    status?: number;
  };

  const status = apiErr.response?.status || apiErr.status;
  const errorCode = apiErr.response?.data?.error?.code || apiErr.code;
  const serverMsg = apiErr.response?.data?.error?.message || apiErr.response?.data?.message || apiErr.message;

  if (status === 429 || errorCode === 'RATE_LIMIT_EXCEEDED') {
    return serverMsg || 'Too many requests. Please wait a moment before trying again.';
  }

  if (status === 401 || errorCode === 'UNAUTHORIZED' || errorCode === 'INVALID_CREDENTIALS') {
    return 'Invalid email or password.';
  }

  if (errorCode === 'PLAN_LIMIT_REACHED') {
    return serverMsg || 'You have reached your current plan limit. Please upgrade your organization plan.';
  }

  if (status === 403 || errorCode === 'FORBIDDEN' || errorCode === 'TENANT_FORBIDDEN') {
    return serverMsg || 'You do not have permission to perform this action.';
  }

  if (errorCode === 'DUPLICATE_ENTRY') {
    return serverMsg || 'A record with these details already exists.';
  }

  if (errorCode === 'RECORD_NOT_FOUND' || status === 404) {
    return 'The requested resource was not found.';
  }

  if (errorCode === 'VALIDATION_ERROR') {
    const details = apiErr.response?.data?.error?.details;
    if (Array.isArray(details) && details.length > 0 && details[0]?.message) {
      return details[0].message;
    }
    return serverMsg || 'Invalid input data. Please check the fields and try again.';
  }

  if (serverMsg && typeof serverMsg === 'string') {
    const lower = serverMsg.toLowerCase();
    if (lower.includes("can't reach database") || lower.includes('econnrefused')) {
      return 'Unable to reach the database server. Please ensure the backend database is running.';
    }
    if (
      !lower.includes('stack') &&
      !lower.includes('error:') &&
      !lower.includes('prisma') &&
      !lower.includes('invocation') &&
      !serverMsg.includes('\n')
    ) {
      return serverMsg;
    }
  }

  return 'An unexpected error occurred while processing your request. Please try again.';
}

/** Saves cross-origin documents using a local blob URL. */
export async function downloadDocument(rawUrl: string, fileName: string): Promise<void> {
  const response = await fetch(resolveDocumentUrl(rawUrl));
  if (!response.ok) throw new Error(`Failed to download document (HTTP ${response.status})`);
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') || contentType.includes('text/html')) {
    throw new Error('The server returned an error page instead of the document.');
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // Allow the browser to start saving before releasing the file data.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Resolves document uploads to the appropriate host/environment. */
export function resolveDocumentUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const uploadIndex = rawUrl.indexOf('/uploads/');
  if (uploadIndex !== -1) {
    const relativeUpload = rawUrl.slice(uploadIndex);
    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (isLocalhost) {
      // In local dev, use relative URL proxied by Vite or direct localhost:5000
      return relativeUpload;
    } else {
      // On live production (e.g. Vercel), route through production Render backend over HTTPS
      return `https://cliently-backend.onrender.com${relativeUpload}`;
    }
  }
  return rawUrl;
}

