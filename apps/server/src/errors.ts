import type { ApiError } from "@resume/schema";

const STATUS: Record<ApiError["code"], number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  invalid_input: 400,
  conflict: 409,
  read_only_token: 403,
  rate_limited: 429,
  unavailable: 422,
  internal: 500,
};

/** A refusal with a reason a person (or an agent) can act on. */
export class AppError extends Error {
  readonly hint?: string;
  readonly example?: unknown;
  constructor(
    readonly code: ApiError["code"],
    message: string,
    extra: { hint?: string; example?: unknown } = {},
  ) {
    super(message);
    this.hint = extra.hint;
    this.example = extra.example;
  }
  get status(): number {
    return STATUS[this.code];
  }
  toApiError(): ApiError {
    return {
      code: this.code,
      message: this.message,
      ...(this.hint ? { hint: this.hint } : {}),
      ...(this.example !== undefined ? { example: this.example } : {}),
    };
  }
}

export const notFound = (what: string, id: string) =>
  new AppError("not_found", `There is no ${what} with the ID "${id}".`);
