/**
 * 统一错误类型与错误响应辅助。
 * 所有非 2xx 响应格式：{ error: { code, message, details? } }
 */

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }
}

export const badRequest = (message = '请求参数不正确', code = 'VALIDATION_ERROR', details?: unknown) =>
  new ApiError(400, code, message, details);

export const unauthorized = (message = '请先登录', code = 'UNAUTHENTICATED') =>
  new ApiError(401, code, message);

export const forbidden = (message = '无权执行此操作', code = 'FORBIDDEN') =>
  new ApiError(403, code, message);

export const notFound = (message = '内容不存在或已被删除', code = 'NOT_FOUND') =>
  new ApiError(404, code, message);

export const conflict = (message = '资源冲突', code = 'CONFLICT') =>
  new ApiError(409, code, message);

export const tooLarge = (message = '内容过大', code = 'TOO_LARGE') =>
  new ApiError(413, code, message);

export const unsupportedMedia = (message = '不支持的文件类型', code = 'UNSUPPORTED_FILE') =>
  new ApiError(415, code, message);

export const unprocessable = (message = '无法处理该内容', code = 'UNPROCESSABLE') =>
  new ApiError(422, code, message);

export const tooManyRequests = (message = '操作过于频繁，请稍后再试', retryAfterSec?: number) => {
  const err = new ApiError(429, 'RATE_LIMITED', message);
  (err as ApiError & { retryAfterSec?: number }).retryAfterSec = retryAfterSec;
  return err;
};

export const serviceUnavailable = (message = '服务暂时不可用，请稍后重试', code = 'SERVICE_UNAVAILABLE') =>
  new ApiError(503, code, message);
