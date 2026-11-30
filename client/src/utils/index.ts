/**
 * Utility functions barrel export.
 *
 * Add shared utilities here:
 * - formatCurrency
 * - formatDate
 * - classNames / cn helper
 */

import axios from 'axios';
import { clsx, type ClassValue } from 'clsx';

/** Extract a human-readable error message from an API or unexpected error. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: unknown; details?: { errors?: Array<{ message?: unknown }> } }>(error)) {
    const validationMsg = error.response?.data?.details?.errors?.[0]?.message;
    if (typeof validationMsg === 'string' && validationMsg.trim()) {
      return validationMsg;
    }
    const serverMsg = error.response?.data?.message;
    if (typeof serverMsg === 'string' && serverMsg.trim()) {
      return serverMsg;
    }
  }
  if (error instanceof Error && error.message && !/^Request failed with status code \d+$/.test(error.message)) {
    return error.message;
  }
  return fallback;
}

/** Utility for conditionally joining class names */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** Format a number as USD currency */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

/** Format an ISO date string to a human-readable format */
export function formatDate(dateString: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(dateString));
}
