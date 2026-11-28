// ERR-1: the one error catalogue. A code that has shipped is never renamed or removed.
// Clients switch on `code` and show `messageAr`; nothing else from the server reaches a user.

export interface CatalogueEntry {
  readonly status: number;
  readonly title: string;
  readonly messageAr: string;
  readonly retryable: boolean;
}

export const errorCatalogue = {
  MALFORMED_JSON: {
    status: 400,
    title: 'The request body is not valid JSON',
    messageAr: 'تعذّر قراءة الطلب.',
    retryable: false,
  },
  IDEMPOTENCY_KEY_MISSING: {
    status: 400,
    title: 'The Idempotency-Key header is missing or is not a UUID',
    messageAr: 'الطلب ناقص. أعد المحاولة من التطبيق.',
    retryable: false,
  },
  ENROLMENT_CODE_INVALID: {
    status: 400,
    title: 'The enrolment code is not valid',
    messageAr: 'رمز تسجيل الجهاز غير صحيح أو منتهي.',
    retryable: false,
  },
  UNAUTHENTICATED: {
    status: 401,
    title: 'The device or the session is not recognised',
    messageAr: 'انتهت الجلسة. سجّل الدخول من جديد.',
    retryable: false,
  },
  SIGN_IN_FAILED: {
    status: 401,
    title: 'Sign-in failed',
    messageAr: 'رمز المستخدم أو الرقم السري غير صحيح، أو الحساب موقوف.',
    retryable: false,
  },
  FORBIDDEN: {
    status: 403,
    title: 'This user or device may not do this',
    messageAr: 'لا تملك صلاحية هذا الإجراء.',
    retryable: false,
  },
  NOT_FOUND: {
    status: 404,
    title: 'Not found',
    messageAr: 'العنصر غير موجود.',
    retryable: false,
  },
  PRICE_CHANGED: {
    status: 409,
    title: 'A price changed while the sale was being saved',
    messageAr: 'تغيّر سعر صنف. أعد المحاولة.',
    retryable: true,
  },
  ITEM_UNAVAILABLE: {
    status: 409,
    title: 'An item in the sale is not for sale',
    messageAr: 'صنف في الفاتورة غير متاح للبيع.',
    retryable: false,
  },
  SALE_NOT_OPEN: {
    status: 409,
    title: 'The sale is not open',
    messageAr: 'هذه العملية مغلقة أو ملغاة.',
    retryable: false,
  },
  PAYMENT_IN_PROGRESS: {
    status: 409,
    title: 'Another payment for this sale is in progress',
    messageAr: 'يوجد دفع آخر قيد التنفيذ لهذه العملية.',
    retryable: true,
  },
  PAYMENT_UNRESOLVED: {
    status: 409,
    title: 'A payment of this sale is not resolved',
    messageAr: 'حالة الدفع غير معروفة. راجع المالك.',
    retryable: false,
  },
  PAYMENT_NOT_APPROVED: {
    status: 409,
    title: 'The payment was not approved',
    messageAr: 'لم تتم الموافقة على الدفع.',
    retryable: false,
  },
  USER_CODE_TAKEN: {
    status: 409,
    title: 'The user code is already in use',
    messageAr: 'رمز المستخدم مستخدم من قبل.',
    retryable: false,
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    title: 'The request body is too large',
    messageAr: 'الطلب أكبر من المسموح.',
    retryable: false,
  },
  UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    title: 'The request body must be application/json',
    messageAr: 'نوع الطلب غير مدعوم.',
    retryable: false,
  },
  VALIDATION_FAILED: {
    status: 422,
    title: 'The request is not valid',
    messageAr: 'بيانات الطلب غير صحيحة.',
    retryable: false,
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    title: 'The Idempotency-Key was already used for a different request',
    messageAr: 'تعارض في الطلب. أعد المحاولة من التطبيق.',
    retryable: false,
  },
  CARD_REFERENCE_REQUIRED: {
    status: 422,
    title: 'A card payment needs the approval reference',
    messageAr: 'أدخل رقم موافقة البطاقة.',
    retryable: false,
  },
  REFUND_EXCEEDS_SOLD: {
    status: 422,
    title: 'The refund returns more than was sold',
    messageAr: 'الكمية المرتجعة أكبر من المباعة.',
    retryable: false,
  },
  INTERNAL: {
    status: 500,
    title: 'Internal error',
    messageAr: 'حدث خطأ في النظام. أبلغ المالك.',
    retryable: false,
  },
  SIGNER_UNAVAILABLE: {
    status: 503,
    title: 'The invoice could not be signed now',
    messageAr: 'تعذّر إصدار الفاتورة الآن. أعد المحاولة.',
    retryable: true,
  },
  BUSY: {
    status: 503,
    title: 'The server is busy',
    messageAr: 'النظام مشغول. أعد المحاولة بعد لحظات.',
    retryable: true,
  },
} as const satisfies Readonly<Record<string, CatalogueEntry>>;

export type ErrorCode = keyof typeof errorCatalogue;

/** One problem with one field of the request, as a JSON pointer into the request. */
export interface FieldError {
  readonly pointer: string;
  readonly detail: string;
}

/** An expected failure, returned (not thrown) by feature functions (TS-6). */
export interface AppError {
  readonly code: ErrorCode;
  readonly errors?: readonly FieldError[];
}

export type Result<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: AppError };

export function success<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function failure(code: ErrorCode, errors?: readonly FieldError[]): Result<never> {
  return { ok: false, error: errors === undefined ? { code } : { code, errors } };
}
