import { z, ZodTypeAny } from 'zod';
import { AppError } from '../lib/errors';

/** Parse untrusted input with a Zod schema; throws a 422 with per-field messages on failure. */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new AppError(422, 'Please correct the highlighted fields', 'VALIDATION_ERROR', { fields });
  }
  return result.data;
}

export const idParam = z.object({ id: z.string().min(1).max(64) });
