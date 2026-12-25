import type { EmailInput } from '../../../lib/promo/types.ts';
import type { Box } from '../../../lib/types.ts';

export interface Sample {
  name: string;
  email: EmailInput;
  expect: {
    box: Box;
    codes: string[]; // exactly as printed. The order does not matter
    headlines?: Record<string, string[]>; // for each code, words its headline must contain
    expiresOn?: Record<string, string | null>; // for each code. Left out when people could disagree
    store?: string;
  };
  traps?: string[]; // printed in the email, looks like a code, and is not a promo code
}
