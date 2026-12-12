/** Operational error with an HTTP status and a stable machine code for the apps. */
export class AppError extends Error {
  constructor(public statusCode: number, public code: string, message: string, public details?: Record<string, unknown>) {
    super(message)
  }
  static badRequest(message = 'Bad request', code = 'BAD_REQUEST') { return new AppError(400, code, message) }
  static unauthorized(message = 'Not logged in', code = 'UNAUTHORIZED') { return new AppError(401, code, message) }
  static forbidden(message = 'Not allowed', code = 'FORBIDDEN') { return new AppError(403, code, message) }
  static notFound(what = 'Resource') { return new AppError(404, 'NOT_FOUND', `${what} not found`) }
  static conflict(message: string, code = 'CONFLICT') { return new AppError(409, code, message) }
  static limit(message: string) { return new AppError(403, 'PLAN_LIMIT', message) }
}
