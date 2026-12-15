import type {
  AuthResponse,
  Comparison,
  FeedbackRequest,
  Finding,
  FindingStatus,
  HealthResponse,
  LibraryItem,
  MissingClause,
  NegotiationRequest,
  NegotiationResponse,
  PlatformMeta,
  QuickCheckResponse,
  ReviewCreateResponse,
  ReviewDetail,
  ReviewListResponse,
  SampleDetail,
  SampleMeta,
  SamplePreview,
  ShareInfo,
  ShareReport,
  UpdateReviewRequest,
  User,
  WaitlistRequest,
} from '../../shared/types';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(message: string, code = 'UNKNOWN', status = 0, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const finalHeaders: Record<string, string> = { Accept: 'application/json', ...(headers as Record<string, string> | undefined) };
  let finalBody: BodyInit | undefined;
  if (isForm) {
    finalBody = body as FormData;
  } else if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...rest,
      headers: finalHeaders,
      body: finalBody,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('网络连接失败，请检查服务是否正在运行后重试。', 'NETWORK_ERROR', 0);
  }

  if (!res.ok) {
    let payload: { error?: { code?: string; message?: string; details?: unknown } } | null = null;
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    const err = payload?.error;
    throw new ApiError(err?.message || `请求失败（${res.status}）`, err?.code || 'REQUEST_FAILED', res.status, err?.details);
  }

  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return (await res.text()) as unknown as T;
  return (await res.json()) as T;
}

export const api = {
  // ---------- public ----------
  health: () => request<HealthResponse>('/health'),
  getMeta: () => request<PlatformMeta>('/meta'),
  getSamples: () => request<{ samples: SampleMeta[] }>('/samples'),
  getSample: (id: string) => request<{ sample: SampleDetail }>(`/samples/${encodeURIComponent(id)}`),
  getSamplePreview: (id: string) => request<{ preview: SamplePreview }>(`/samples/${encodeURIComponent(id)}/preview`),
  quickCheck: (text: string) => request<QuickCheckResponse>('/quick-check', { method: 'POST', body: { text } }),
  getLibrary: (params: { type?: string; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.type) sp.set('type', params.type);
    if (params.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<{ items: LibraryItem[] }>(`/library${qs ? `?${qs}` : ''}`);
  },
  getLibraryItem: (slug: string) => request<{ item: LibraryItem }>(`/library/${encodeURIComponent(slug)}`),
  getPublicReport: (token: string) => request<{ report: ShareReport }>(`/public/reports/${encodeURIComponent(token)}`),

  // ---------- auth ----------
  session: () => request<{ user: User | null }>('/auth/session'),
  me: () => request<AuthResponse>('/auth/me'),
  register: (input: { email: string; name: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: input }),
  login: (input: { email: string; password: string }) => request<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  demoLogin: () => request<AuthResponse>('/auth/demo', { method: 'POST' }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  updateProfile: (input: { name: string }) => request<AuthResponse>('/auth/profile', { method: 'PATCH', body: input }),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/auth/change-password', { method: 'POST', body: input }),

  // ---------- reviews ----------
  listReviews: () => request<ReviewListResponse>('/reviews'),
  getReview: (id: string) => request<ReviewDetail>(`/reviews/${encodeURIComponent(id)}`),
  createReviewText: (input: {
    title?: string;
    contractType?: string;
    role?: string;
    text: string;
    parentId?: string;
    sourceType?: string;
  }) => request<ReviewCreateResponse>('/reviews', { method: 'POST', body: input }),
  createReviewFile: (input: {
    file: File;
    title?: string;
    contractType?: string;
    role?: string;
    parentId?: string;
  }) => {
    const fd = new FormData();
    fd.append('file', input.file);
    if (input.title) fd.append('title', input.title);
    if (input.contractType) fd.append('contractType', input.contractType);
    if (input.role) fd.append('role', input.role);
    if (input.parentId) fd.append('parentId', input.parentId);
    return request<ReviewCreateResponse>('/reviews', { method: 'POST', body: fd });
  },
  updateReview: (id: string, input: UpdateReviewRequest) =>
    request<ReviewDetail>(`/reviews/${encodeURIComponent(id)}`, { method: 'PATCH', body: input }),
  deleteReview: (id: string) => request<{ ok: boolean }>(`/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateFinding: (reviewId: string, findingId: string, input: { status?: FindingStatus }) =>
    request<{ finding: Finding }>(`/reviews/${encodeURIComponent(reviewId)}/findings/${encodeURIComponent(findingId)}`, {
      method: 'PATCH',
      body: input,
    }),
  updateMissing: (reviewId: string, missingId: string, input: { accepted?: boolean }) =>
    request<{ missing: MissingClause }>(
      `/reviews/${encodeURIComponent(reviewId)}/missing/${encodeURIComponent(missingId)}`,
      { method: 'PATCH', body: input },
    ),
  generateNegotiation: (reviewId: string, input: NegotiationRequest) =>
    request<NegotiationResponse>(`/reviews/${encodeURIComponent(reviewId)}/negotiation`, { method: 'POST', body: input }),
  getComparison: (reviewId: string) =>
    request<{ comparison: Comparison | null }>(`/reviews/${encodeURIComponent(reviewId)}/compare`),
  setShare: (reviewId: string, enabled: boolean) =>
    request<ShareInfo>(`/reviews/${encodeURIComponent(reviewId)}/share`, { method: 'POST', body: { enabled } }),
  createPrintToken: (reviewId: string) =>
    request<{ token: string; expiresAt: string }>(`/reviews/${encodeURIComponent(reviewId)}/print-token`, { method: 'POST' }),
  downloadReviewPdf: async (reviewId: string, filename?: string) => {
    let res: Response;
    try {
      res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}/export.pdf`, { credentials: 'same-origin' });
    } catch {
      throw new ApiError('网络连接失败，无法导出 PDF。', 'NETWORK_ERROR', 0);
    }
    if (!res.ok) {
      let payload: { error?: { code?: string; message?: string } } | null = null;
      try {
        payload = await res.json();
      } catch {
        // ignore
      }
      throw new ApiError(payload?.error?.message || 'PDF 导出失败', payload?.error?.code || 'PDF_FAILED', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `qianheng-report-${reviewId.slice(0, 8)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  // ---------- account / misc ----------
  exportAccount: async () => {
    const res = await fetch('/api/account/export', { credentials: 'same-origin' });
    if (!res.ok) throw new ApiError('导出失败', 'EXPORT_FAILED', res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qianheng-data-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  deleteAccount: (confirm: string) =>
    request<{ ok: boolean }>('/account', { method: 'DELETE', body: { confirm } }),
  sendFeedback: (input: FeedbackRequest) => request<{ ok: boolean }>('/feedback', { method: 'POST', body: input }),
  joinWaitlist: (input: WaitlistRequest) => request<{ ok: boolean }>('/waitlist', { method: 'POST', body: input }),
};

export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return '操作失败，请稍后重试。';
}
