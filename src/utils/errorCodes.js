export default {
  BAD_REQUEST: {
    code: "BAD_REQUEST",
    message: { en: "Invalid request parameters", ar: "معلمات الطلب غير صالحة" },
    status: 400,
  },
  UNAUTHORIZED: {
    code: "UNAUTHORIZED",
    message: { en: "Authentication required", ar: "المصادقة مطلوبة" },
    status: 401,
  },
  FORBIDDEN: {
    code: "FORBIDDEN",
    message: { en: "Access denied", ar: "تم رفض الوصول" },
    status: 403,
  },
  NOT_FOUND: {
    code: "NOT_FOUND",
    message: { en: "Resource not found", ar: "المورد غير موجود" },
    status: 200,
  },
  INVALID_OTP: {
    code: "INVALID_OTP",
    message: {
      en: "Invalid or expired OTP",
      ar: "رمز التحقق غير صالح أو منتهي الصلاحية",
    },
    status: 400,
  },
  INVALID_CREDENTIALS: {
    code: "INVALID_CREDENTIALS",
    message: {
      en: "Email or Password not valid",
      ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    },
    status: 400,
  },
  CONFLICT: {
    code: "CONFLICT",
    message: { en: "Data conflict occurred", ar: "حدث تعارض في البيانات" },
    status: 409,
  },
  TOO_MANY_REQUESTS: {
    code: "TOO_MANY_REQUESTS",
    message: {
      en: "Too many requests, slow down",
      ar: "عدد كبير جدًا من الطلبات، يرجى التمهل",
    },
    status: 429,
  },
  RIDE_ALREADY_ASSIGNED: {
    code: "RIDE_ALREADY_ASSIGNED",
    message: {
      en: "This ride is already assigned to another driver.",
      ar: "تم تعيين هذه الرحلة بالفعل إلى سائق آخر.",
    },
    status: 409,
  },
  PAYMENT_ALREADY_RECEIVED: {
    code: "PAYMENT_ALREADY_RECEIVED",
    message: {
      en: "Payment has already been received for this transaction.",
      ar: "تم استلام الدفع بالفعل لهذه المعاملة.",
    },
    status: 409,
  },
  INVALID_PAYMENT_METHOD: {
    code: "INVALID_PAYMENT_METHOD",
    message: {
      en: "The selected payment method is invalid or not supported.",
      ar: "طريقة الدفع المحددة غير صالحة أو غير مدعومة.",
    },
    status: 400,
  },
  TOKEN_EXPIRED: {
    code: "TOKEN_EXPIRED",
    message: { en: "Token has expired", ar: "انتهت صلاحية الرمز" },
    status: 401,
  },
  INVALID_TOKEN: {
    code: "INVALID_TOKEN",
    message: {
      en: "Invalid or malformed token",
      ar: "رمز غير صالح أو غير صحيح البنية",
    },
    status: 401,
  },
  SESSION_EXPIRED: {
    code: "SESSION_EXPIRED",
    message: {
      en: "Your session has expired, please log in again",
      ar: "انتهت صلاحية جلستك، يرجى تسجيل الدخول مرة أخرى",
    },
    status: 401,
  },
  ACCESS_TOKEN_REQUIRED: {
    code: "ACCESS_TOKEN_REQUIRED",
    message: { en: "Access token is missing", ar: "رمز الوصول مفقود" },
    status: 401,
  },
  REFRESH_TOKEN_REQUIRED: {
    code: "REFRESH_TOKEN_REQUIRED",
    message: { en: "Refresh token is missing", ar: "رمز التحديث مفقود" },
    status: 401,
  },
  REFRESH_TOKEN_EXPIRED: {
    code: "REFRESH_TOKEN_EXPIRED",
    message: {
      en: "Refresh token has expired",
      ar: "انتهت صلاحية رمز التحديث",
    },
    status: 401,
  },

  TOKEN_BLACKLISTED: {
    code: "TOKEN_BLACKLISTED",
    message: { en: "Token has been revoked", ar: "تم إلغاء صلاحية الرمز" },
    status: 401,
  },
  PERMISSION_DENIED: {
    code: "PERMISSION_DENIED",
    message: {
      en: "You do not have permission to perform this action",
      ar: "ليس لديك إذن لتنفيذ هذا الإجراء",
    },
    status: 403,
  },
  INVALID_REFRESH_TOKEN: {
    code: "INVALID_REFRESH_TOKEN",
    message: { en: "Invalid refresh token.", ar: "رمز التحديث غير صالح." },
    status: 401,
  },
  PHONE_NUMBER_ALREADY_VERIFIED: {
    code: "PHONE_NUMBER_ALREADY_VERIFIED",
    message: {
      en: "Phone number already verified.",
      ar: "رقم الهاتف تم التحقق منه بالفعل.",
    },
    status: 400,
  },
  OTP_SENDING_FAILED: {
    code: "OTP_SENDING_FAILED",
    message: { en: "OTP sending failed.", ar: "فشل في إرسال رمز التحقق." },
    status: 500,
  },
  OTP_RESEND_FAILED: {
    code: "OTP_RESEND_FAILED",
    message: { en: "OTP resend failed.", ar: "فشل في إعادة إرسال رمز التحقق." },
    status: 500,
  },
  INVALID_OTP: {
    code: "INVALID_OTP",
    message: {
      en: "Invalid OTP. Please try again.",
      ar: "رمز التحقق غير صالح. حاول مرة أخرى.",
    },
    status: 400,
  },
  USER_NOT_FOUND: {
    code: "USER_NOT_FOUND",
    message: {
      en: "User not found. Please register first.",
      ar: "المستخدم غير موجود. يرجى التسجيل أولاً.",
    },
    status: 400,
  },
  USER_SUSPENDED: {
    code: "USER_SUSPENDED",
    message: {
      en: "Your account has been suspended due to policy violations or pending issues. Please contact support for assistance.",
      ar: "تم تعليق حسابك بسبب انتهاكات للسياسة أو مشكلات معلقة. يرجى الاتصال بالدعم للحصول على المساعدة.",
    },
    status: 400,
  },
  USER_NOT_REGISTERED: {
    code: "USER_NOT_REGISTERED",
    message: {
      en: "User not registered or not verified.",
      ar: "المستخدم غير مسجل أو غير مُحقق.",
    },
    status: 400,
  },
  USER_ALREADY_REGISTERED: {
    code: "USER_ALREADY_REGISTERED",
    message: {
      en: "User is already registered and verified.",
      ar: "المستخدم مسجل ومُحقق بالفعل.",
    },
    status: 400,
  },
  WALLET_NOT_FOUND: {
    code: "WALLET_NOT_FOUND",
    message: { en: "Wallet not found", ar: "المحفظة غير موجودة." },
    status: 200,
  },
  WALLET_BALANCE_LOW: {
    code: "WALLET_BALANCE_LOW",
    message: {
      en: "Insufficient wallet balance",
      ar: "رصيد المحفظة غير كافٍ.",
    },
    status: 402,
  },
  WALLET_LOCKED: {
    code: "WALLET_LOCKED",
    message: {
      en: "Wallet is locked for security reasons",
      ar: "المحفظة مقفلة لأسباب أمنية.",
    },
    status: 403,
  },
  WALLET_TRANSACTION_FAILED: {
    code: "WALLET_TRANSACTION_FAILED",
    message: { en: "Wallet transaction failed", ar: "فشلت عملية المحفظة." },
    status: 500,
  },
  INSUFFICIENT_FUNDS: {
    code: "INSUFFICIENT_FUNDS",
    message: {
      en: "Insufficient funds in the wallet",
      ar: "رصيد غير كافٍ في المحفظة",
    },
    status: 400,
  },

  WALLET_INVALID_INPUT: {
    code: "WALLET_INVALID_INPUT",
    message: {
      en: "walletId and valid amount are required",
      ar: "مطلوب معرف المحفظة ومبلغ صالح",
    },
    status: 400,
  },

  ALREADY_PROCESSED: {
    code: "ALREADY_PROCESSED",
    message: {
      en: "This request has already been processed.",
      ar: "تمت معالجة هذا الطلب بالفعل.",
    },
    status: 400,
  },

  WITHDRAWAL_NOT_FOUND: {
    code: "WITHDRAWAL_NOT_FOUND",
    message: {
      en: "No withdrawals found.",
      ar: "لم يتم العثور على أي عمليات سحب.",
    },
    status: 200,
  },

  NOT_FOUND: {
    code: "NOT_FOUND",
    message: {
      en: "No transactions found.",
      ar: "لم يتم العثور على أي معاملات.",
    },
    status: 200,
  },

  PENDING_WITHDRAWAL_ALREADY_EXISTS: {
    code: "PENDING_WITHDRAWAL_ALREADY_EXISTS",
    message: {
      en: "A pending withdrawal already exists.",
      ar: "هناك عملية سحب معلقة بالفعل.",
    },
    status: 409,
  },

  PAYMENT_REQUIRED: {
    code: "PAYMENT_REQUIRED",
    message: { en: "Payment is required", ar: "الدفع مطلوب" },
    status: 402,
  },

  PAYMENT_FAILED: {
    code: "PAYMENT_FAILED",
    message: { en: "Payment processing failed", ar: "فشلت معالجة الدفع" },
    status: 402,
  },

  CARD_DECLINED: {
    code: "CARD_DECLINED",
    message: {
      en: "Your payment card was declined",
      ar: "تم رفض بطاقة الدفع الخاصة بك",
    },
    status: 402,
  },

  PAYMENT_METHOD_NOT_SUPPORTED: {
    code: "PAYMENT_METHOD_NOT_SUPPORTED",
    message: {
      en: "Payment method is not supported",
      ar: "طريقة الدفع غير مدعومة",
    },
    status: 403,
  },

  TRANSACTION_LIMIT_EXCEEDED: {
    code: "TRANSACTION_LIMIT_EXCEEDED",
    message: {
      en: "Transaction exceeds allowed limit",
      ar: "تجاوزت المعاملة الحد المسموح به",
    },
    status: 403,
  },
  DUPLICATE_ENTRY: {
    code: "DUPLICATE_ENTRY",
    message: {
      en: "Duplicate entry, unique constraint violated",
      ar: "إدخال مكرر، تم انتهاك القيد الفريد",
    },
    status: 409,
  },
  RECORD_NOT_FOUND: {
    code: "RECORD_NOT_FOUND",
    message: {
      en: "Requested record does not exist",
      ar: "السجل المطلوب غير موجود",
    },
    status: 200,
  },
  VALIDATION_ERROR: {
    code: "VALIDATION_ERROR",
    message: { en: "Data validation failed", ar: "فشل التحقق من صحة البيانات" },
    status: 400,
  },
  DATABASE_ERROR: {
    code: "DATABASE_ERROR",
    message: { en: "Database error occurred", ar: "حدث خطأ في قاعدة البيانات" },
    status: 500,
  },
  FILE_TOO_LARGE: {
    code: "FILE_TOO_LARGE",
    message: {
      en: "Uploaded file size exceeds the limit",
      ar: "يتجاوز حجم الملف المرفوع الحد المسموح به",
    },
    status: 413,
  },
  UNSUPPORTED_FILE_TYPE: {
    code: "UNSUPPORTED_FILE_TYPE",
    message: {
      en: "File format is not supported",
      ar: "تنسيق الملف غير مدعوم",
    },
    status: 415,
  },
  THIRD_PARTY_SERVICE_ERROR: {
    code: "THIRD_PARTY_SERVICE_ERROR",
    message: { en: "External service error", ar: "خطأ في الخدمة الخارجية" },
    status: 502,
  },
  NETWORK_ERROR: {
    code: "NETWORK_ERROR",
    message: { en: "Network connectivity issue", ar: "مشكلة في اتصال الشبكة" },
    status: 503,
  },
  TIMEOUT_ERROR: {
    code: "TIMEOUT_ERROR",
    message: { en: "Request timeout", ar: "انتهت مهلة الطلب" },
    status: 504,
  },
  WS_CONNECTION_FAILED: {
    code: "WS_CONNECTION_FAILED",
    message: {
      en: "WebSocket connection failed",
      ar: "فشل الاتصال بـ WebSocket",
    },
    status: 500,
  },
  WS_DISCONNECTED: {
    code: "WS_DISCONNECTED",
    message: {
      en: "WebSocket disconnected unexpectedly",
      ar: "تم قطع اتصال WebSocket بشكل غير متوقع",
    },
    status: 500,
  },
  API_RATE_LIMIT: {
    code: "API_RATE_LIMIT",
    message: {
      en: "API rate limit exceeded, please try again later",
      ar: "تم تجاوز حد معدل واجهة برمجة التطبيقات، يرجى المحاولة لاحقًا",
    },
    status: 429,
  },
  API_KEY_INVALID: {
    code: "API_KEY_INVALID",
    message: {
      en: "Invalid API key provided",
      ar: "تم توفير مفتاح API غير صالح",
    },
    status: 403,
  },
  API_ACCESS_RESTRICTED: {
    code: "API_ACCESS_RESTRICTED",
    message: {
      en: "This API is restricted to authorized users only",
      ar: "هذه الواجهة البرمجية مقصورة على المستخدمين المصرح لهم فقط",
    },
    status: 403,
  },
  SERVER_ERROR: {
    code: "SERVER_ERROR",
    message: {
      en: "An internal server error occurred.",
      ar: "حدث خطأ داخلي في الخادم.",
    },
    status: 500,
  },
  ROLE_NAME_REQUIRED: {
    code: "ROLE_NAME_REQUIRED",
    message: { en: "Role name is required.", ar: "اسم الدور مطلوب." },
    status: 400,
  },
  ROLE_ALREADY_EXISTS: {
    code: "ROLE_ALREADY_EXISTS",
    message: { en: "Role already exists.", ar: "الدور موجود بالفعل." },
    status: 400,
  },
  ROLE_NOT_FOUND: {
    code: "ROLE_NOT_FOUND",
    message: { en: "Role not found.", ar: "لم يتم العثور على الدور." },
    status: 200,
  },
  PERMISSION_NOT_FOUND: {
    code: "PERMISSION_NOT_FOUND",
    message: { en: "Permission not found", ar: "لم يتم العثور على الإذن" },
    status: 200,
  },
  PERMISSION_EXISTS: {
    code: "PERMISSION_EXISTS",
    message: { en: "Permission already exists", ar: "الإذن موجود بالفعل" },
    status: 400,
  },
  PERMISSION_ALREADY_ASSIGNED: {
    code: "PERMISSION_ALREADY_ASSIGNED",
    message: {
      en: "Permission is already assigned to this role",
      ar: "تم تعيين الإذن لهذا الدور بالفعل",
    },
    status: 400,
  },
  PERMISSION_NOT_ASSIGNED: {
    code: "PERMISSION_NOT_ASSIGNED",
    message: {
      en: "Permission is not assigned to this role",
      ar: "لم يتم تعيين الإذن لهذا الدور",
    },
    status: 400,
  },
  TICKET_NOT_FOUND: {
    code: "TICKET_NOT_FOUND",
    message: { en: "Ticket not found", ar: "لم يتم العثور على التذكرة" },
    status: 200,
  },
  MESSAGE_NOT_FOUND: {
    code: "MESSAGE_NOT_FOUND",
    message: { en: "Message not found", ar: "لم يتم العثور على الرسالة" },
    status: 200,
  },
  ATTACHMENT_NOT_FOUND: {
    code: "ATTACHMENT_NOT_FOUND",
    message: { en: "Attachment not found", ar: "لم يتم العثور على المرفق" },
    status: 200,
  },
  ADDRESS_NOT_FOUND: {
    code: "ADDRESS_NOT_FOUND",
    message: { en: "Address not found", ar: "لم يتم العثور على العنوان" },
    status: 200,
  },
  UNAUTHORIZED: {
    code: "UNAUTHORIZED",
    message: { en: "Unauthorized access", ar: "وصول غير مصرح به" },
    status: 401,
  },
  INTERNAL_SERVER_ERROR: {
    code: "INTERNAL_SERVER_ERROR",
    message: { en: "Internal server error", ar: "خطأ في الخادم الداخلي" },
    status: 500,
  },
  BANK_ACCOUNT_NOT_FOUND: {
    code: "BANK_ACCOUNT_NOT_FOUND",
    message: {
      en: "Bank account not found",
      ar: "لم يتم العثور على الحساب البنكي",
    },
    status: 200,
  },
  ACCOUNT_ALREADY_EXISTS: {
    code: "ACCOUNT_ALREADY_EXISTS",
    message: {
      en: "Account number already exists",
      ar: "رقم الحساب موجود بالفعل",
    },
    status: 400,
  },
  INVALID_BANK_DETAILS: {
    code: "INVALID_BANK_DETAILS",
    message: { en: "Invalid bank details", ar: "تفاصيل البنك غير صالحة" },
    status: 400,
  },
  VEHICLE_TYPE_NOT_FOUND: {
    code: "VEHICLE_TYPE_NOT_FOUND",
    message: { en: "Vehicle type not found", ar: "نوع المركبة غير موجود" },
    status: 200,
  },
  VEHICLE_TYPE_EXISTS: {
    code: "VEHICLE_TYPE_EXISTS",
    message: {
      en: "Vehicle type with this name already exists",
      ar: "نوع المركبة بهذا الاسم موجود بالفعل",
    },
    status: 400,
  },
  VEHICLE_TYPE_UPDATE_FAILED: {
    code: "VEHICLE_TYPE_UPDATE_FAILED",
    message: {
      en: "Failed to update vehicle type",
      ar: "فشل في تحديث نوع المركبة",
    },
    status: 400,
  },
  VEHICLE_TYPE_DELETE_FAILED: {
    code: "VEHICLE_TYPE_DELETE_FAILED",
    message: {
      en: "Failed to delete vehicle type",
      ar: "فشل في حذف نوع المركبة",
    },
    status: 400,
  },
  VEHICLE_PRICING_NOT_FOUND: {
    code: "VEHICLE_PRICING_NOT_FOUND",
    message: { en: "Vehicle pricing not found", ar: "تسعير المركبة غير موجود" },
    status: 200,
  },
  VEHICLE_PRICING_INVALID: {
    code: "VEHICLE_PRICING_INVALID",
    message: {
      en: "Invalid vehicle pricing details",
      ar: "تفاصيل تسعير المركبة غير صالحة",
    },
    status: 400,
  },
  VEHICLE_PRICING_UPDATE_FAILED: {
    code: "VEHICLE_PRICING_UPDATE_FAILED",
    message: {
      en: "Failed to update vehicle pricing",
      ar: "فشل في تحديث تسعير المركبة",
    },
    status: 400,
  },
  VEHICLE_STATUS_UPDATE_FAILED: {
    code: "VEHICLE_STATUS_UPDATE_FAILED",
    message: {
      en: "Failed to update vehicle status",
      ar: "فشل في تحديث حالة المركبة",
    },
    status: 400,
  },
  VEHICLE_ALREADY_EXISTS: {
    code: "VEHICLE_ALREADY_EXISTS",
    message: {
      en: "A vehicle with this license plate already exists.",
      ar: "مركبة بهذا الرقم موجودة بالفعل.",
    },
    status: 400,
  },
  VEHICLE_NOT_FOUND: {
    code: "VEHICLE_NOT_FOUND",
    message: { en: "Vehicle not found.", ar: "المركبة غير موجودة." },
    status: 200,
  },
  INVALID_INPUT: {
    code: "INVALID_INPUT",
    message: { en: "Invalid input provided.", ar: "تم تقديم إدخال غير صالح." },
    status: 400,
  },
  DOCUMENT_NOT_FOUND: {
    code: "DOCUMENT_NOT_FOUND",
    message: { en: "Document not found.", ar: "المستند غير موجود." },
    status: 200,
  },
  INVALID_REQUEST: {
    code: "INVALID_REQUEST",
    message: { en: "Invalid request parameters", ar: "معلمات الطلب غير صالحة" },
    status: 400,
  },
  INVALID_COUPON: {
    code: "INVALID_COUPON",
    message: { en: "Invalid coupon code.", ar: "رمز القسيمة غير صالح." },
    status: 400,
  },
  COUPON_NOT_FOUND: {
    code: "COUPON_NOT_FOUND",
    message: { en: "Coupon not found.", ar: "لم يتم العثور على القسيمة." },
    status: 200,
  },
  COUPON_EXPIRED: {
    code: "COUPON_EXPIRED",
    message: {
      en: "Coupon has expired or is not active.",
      ar: "انتهت صلاحية القسيمة أو غير مفعلة.",
    },
    status: 400,
  },
  COUPON_LIMIT_REACHED: {
    code: "COUPON_LIMIT_REACHED",
    message: {
      en: "Coupon usage limit reached.",
      ar: "تم الوصول إلى الحد الأقصى لاستخدام القسيمة.",
    },
    status: 400,
  },
  PER_USER_LIMIT_REACHED: {
    code: "PER_USER_LIMIT_REACHED",
    message: {
      en: "You have used this coupon maximum times.",
      ar: "لقد استخدمت هذه القسيمة الحد الأقصى من المرات.",
    },
    status: 400,
  },
  COUPON_NOT_APPLICABLE: {
    code: "COUPON_NOT_APPLICABLE",
    message: {
      en: "Coupon is not applicable for this ride or vehicle type.",
      ar: "القسيمة غير قابلة للتطبيق على هذه الرحلة أو نوع المركبة.",
    },
    status: 400,
  },
  MIN_FARE_REQUIRED: {
    code: "MIN_FARE_REQUIRED",
    message: {
      en: "Minimum fare requirement not met.",
      ar: "لم يتم استيفاء الحد الأدنى للأجرة.",
    },
    status: 400,
  },
  MAX_FARE_EXCEEDED: {
    code: "MAX_FARE_EXCEEDED",
    message: {
      en: "Coupon not valid for fares above this amount.",
      ar: "القسيمة غير صالحة للأجرة التي تتجاوز هذا المبلغ.",
    },
    status: 400,
  },
  NO_REDEMPTIONS_FOUND: {
    code: "NO_REDEMPTIONS_FOUND",
    message: {
      en: "No redemptions found for this coupon.",
      ar: "لم يتم العثور على عمليات استرداد لهذه القسيمة.",
    },
    status: 200,
  },
  RIDE_NOT_FOUND: {
    code: "RIDE_NOT_FOUND",
    message: { en: "Ride not found.", ar: "لم يتم العثور على الرحلة." },
    status: 200,
  },
  DRIVER_NOT_AVAILABLE: {
    code: "DRIVER_NOT_AVAILABLE",
    message: {
      en: "No drivers available at the moment.",
      ar: "لا يوجد سائقون متاحون في الوقت الحالي.",
    },
    status: 503,
  },
  INVALID_RIDE_STATUS: {
    code: "INVALID_RIDE_STATUS",
    message: {
      en: "The current ride status does not allow this action.",
      ar: "حالة الرحلة الحالية لا تسمح بهذا الإجراء.",
    },
    status: 400,
  },
  RIDE_NOT_COMPLETED: {
    code: "RIDE_NOT_COMPLETED",
    message: {
      en: "Ride has not been completed yet.",
      ar: "لم تكتمل الرحلة بعد.",
    },
    status: 400,
  },
  RIDE_NOT_ENDED: {
    code: "RIDE_NOT_ENDED",
    message: { en: "Ride has not ended yet.", ar: "لم تنته الرحلة بعد." },
    status: 400,
  },
  RIDE_ALREADY_STARTED: {
    code: "RIDE_ALREADY_STARTED",
    message: {
      en: "Ride has already been started.",
      ar: "تم بدء الرحلة بالفعل.",
    },
    status: 400,
  },
  RIDE_ALREADY_COMPLETED: {
    code: "RIDE_ALREADY_COMPLETED",
    message: {
      en: "Ride has already been completed.",
      ar: "تم إكمال الرحلة بالفعل.",
    },
    status: 400,
  },
  RIDE_ALREADY_CANCELLED: {
    code: "RIDE_ALREADY_CANCELLED",
    message: {
      en: "Ride has already been cancelled.",
      ar: "تم إلغاء الرحلة بالفعل.",
    },
    status: 400,
  },
  LOCATION_UPDATE_FAILED: {
    code: "LOCATION_UPDATE_FAILED",
    message: { en: "Failed to update location.", ar: "فشل تحديث الموقع." },
    status: 500,
  },
  FARE_ESTIMATION_FAILED: {
    code: "FARE_ESTIMATION_FAILED",
    message: {
      en: "Unable to estimate fare at this time.",
      ar: "غير قادر على تقدير الأجرة في هذا الوقت.",
    },
    status: 500,
  },
  PAYMENT_FAILED: {
    code: "PAYMENT_FAILED",
    message: {
      en: "Payment failed. Please try again.",
      ar: "فشلت عملية الدفع. حاول مرة أخرى.",
    },
    status: 402,
  },
  UNAUTHORIZED_RIDE_ACCESS: {
    code: "UNAUTHORIZED_RIDE_ACCESS",
    message: {
      en: "You are not authorized to access this ride.",
      ar: "أنت غير مخول للوصول إلى هذه الرحلة.",
    },
    status: 403,
  },
  PAGE_NOT_FOUND: {
    code: "PAGE_NOT_FOUND",
    message: {
      en: "The requested page was not found.",
      ar: "لم يتم العثور على الصفحة المطلوبة.",
    },
    status: 200,
  },

  SERVER_ERROR: {
    code: "SERVER_ERROR",
    message: { en: "Internal server error.", ar: "خطأ داخلي في الخادم." },
    status: 500,
  },

  RIDE_PAYMENT_NOT_FOUND: {
    code: "RIDE_PAYMENT_NOT_FOUND",
    message: {
      en: "Payment record for this ride was not found.",
      ar: "لم يتم العثور على سجل الدفع لهذه الرحلة.",
    },
    status: 200,
  },

  RIDE_PAYMENT_ALREADY_PAID: {
    code: "RIDE_PAYMENT_ALREADY_PAID",
    message: {
      en: "This ride has already been paid.",
      ar: "تم دفع هذه الرحلة بالفعل.",
    },
    status: 400,
  },

  RIDE_PAYMENT_FAILED: {
    code: "RIDE_PAYMENT_FAILED",
    message: { en: "Ride payment failed.", ar: "فشل دفع الرحلة." },
    status: 500,
  },

  RIDE_NOT_FOUND: {
    code: "RIDE_NOT_FOUND",
    message: { en: "Ride not found.", ar: "لم يتم العثور على الرحلة." },
    status: 200,
  },

  NO_RIDES_FOUND: {
    code: "NO_RIDES_FOUND",
    message: { en: "No rides found.", ar: "لم يتم العثور على أي رحلات." },
    status: 200,
  },

  UPCOMING_RIDES_NOT_FOUND: {
    code: "UPCOMING_RIDES_NOT_FOUND",
    message: {
      en: "No upcoming rides found.",
      ar: "لم يتم العثور على رحلات قادمة.",
    },
    status: 200,
  },

  PAST_RIDES_NOT_FOUND: {
    code: "PAST_RIDES_NOT_FOUND",
    message: {
      en: "No past rides found.",
      ar: "لم يتم العثور على رحلات سابقة.",
    },
    status: 200,
  },

  RIDE_REQUEST_FAILED: {
    code: "RIDE_REQUEST_FAILED",
    message: { en: "Failed to request ride.", ar: "فشل في طلب الرحلة." },
    status: 500,
  },
  RIDE_ACCEPT_FAILED: {
    code: "RIDE_ACCEPT_FAILED",
    message: { en: "Failed to accept ride.", ar: "فشل في قبول الرحلة." },
    status: 500,
  },
  RIDE_START_FAILED: {
    code: "RIDE_START_FAILED",
    message: { en: "Failed to start ride.", ar: "فشل في بدء الرحلة." },
    status: 500,
  },
  RIDE_COMPLETE_FAILED: {
    code: "RIDE_COMPLETE_FAILED",
    message: { en: "Failed to complete ride.", ar: "فشل في إكمال الرحلة." },
    status: 500,
  },
  RIDE_CANCEL_FAILED: {
    code: "RIDE_CANCEL_FAILED",
    message: { en: "Failed to cancel ride.", ar: "فشل في إلغاء الرحلة." },
    status: 500,
  },
  RIDE_UPDATE_FAILED: {
    code: "RIDE_UPDATE_FAILED",
    message: { en: "Failed to update ride.", ar: "فشل في تحديث الرحلة." },
    status: 500,
  },
  RIDE_DELETE_FAILED: {
    code: "RIDE_DELETE_FAILED",
    message: { en: "Failed to delete ride.", ar: "فشل في حذف الرحلة." },
    status: 500,
  },
  RIDE_RESCHEDULE_FAILED: {
    code: "RIDE_RESCHEDULE_FAILED",
    message: {
      en: "Failed to reschedule ride.",
      ar: "فشل في إعادة جدولة الرحلة.",
    },
    status: 500,
  },
  RIDE_STATUS_UPDATE_FAILED: {
    code: "RIDE_STATUS_UPDATE_FAILED",
    message: {
      en: "Failed to update ride status.",
      ar: "فشل في تحديث حالة الرحلة.",
    },
    status: 500,
  },
  RIDE_LOCATION_UPDATE_FAILED: {
    code: "RIDE_LOCATION_UPDATE_FAILED",
    message: {
      en: "Failed to update ride location.",
      ar: "فشل في تحديث موقع الرحلة.",
    },
    status: 500,
  },
  RIDE_REVIEW_FAILED: {
    code: "RIDE_REVIEW_FAILED",
    message: {
      en: "Failed to submit ride review.",
      ar: "فشل في تقديم تقييم الرحلة.",
    },
    status: 500,
  },
  FARE_ESTIMATION_FAILED: {
    code: "FARE_ESTIMATION_FAILED",
    message: { en: "Failed to estimate fare.", ar: "فشل في تقدير الأجرة." },
    status: 500,
  },
  PAYMENT_FAILED: {
    code: "PAYMENT_FAILED",
    message: { en: "Payment failed.", ar: "فشل الدفع." },
    status: 402,
  },
  DRIVER_ASSIGN_FAILED: {
    code: "DRIVER_ASSIGN_FAILED",
    message: { en: "Failed to assign driver.", ar: "فشل في تعيين السائق." },
    status: 500,
  },
  INVALID_RIDE_ID: {
    code: "INVALID_RIDE_ID",
    message: {
      en: "Invalid ride ID provided.",
      ar: "تم تقديم معرف رحلة غير صالح.",
    },
    status: 400,
  },
  UNAUTHORIZED_RIDE_ACCESS: {
    code: "UNAUTHORIZED_RIDE_ACCESS",
    message: {
      en: "Unauthorized access to ride.",
      ar: "الوصول إلى الرحلة غير مصرح به.",
    },
    status: 403,
  },
  INVALID_RIDE_STATUS: {
    code: "INVALID_RIDE_STATUS",
    message: { en: "Invalid ride status.", ar: "حالة الرحلة غير صالحة." },
    status: 400,
  },
  RIDE_ALREADY_STARTED: {
    code: "RIDE_ALREADY_STARTED",
    message: { en: "Ride already started.", ar: "تم بدء الرحلة بالفعل." },
    status: 400,
  },
  RIDE_ALREADY_COMPLETED: {
    code: "RIDE_ALREADY_COMPLETED",
    message: { en: "Ride already completed.", ar: "تم إكمال الرحلة بالفعل." },
    status: 400,
  },
  RIDE_ALREADY_CANCELLED: {
    code: "RIDE_ALREADY_CANCELLED",
    message: { en: "Ride already cancelled.", ar: "تم إلغاء الرحلة بالفعل." },
    status: 400,
  },
  VEHICLE_CATEGORY_NOT_FOUND: {
    code: "VEHICLE_CATEGORY_NOT_FOUND",
    message: {
      en: "Vehicle category not found.",
      ar: "فئة المركبة غير موجودة.",
    },
    status: 200,
  },
  VEHICLE_CATEGORY_ALREADY_EXISTS: {
    code: "VEHICLE_CATEGORY_ALREADY_EXISTS",
    message: {
      en: "Vehicle category already exists.",
      ar: "فئة المركبة موجودة بالفعل.",
    },
    status: 400,
  },
  VEHICLE_CATEGORY_CREATE_FAILED: {
    code: "VEHICLE_CATEGORY_CREATE_FAILED",
    message: {
      en: "Failed to create vehicle category.",
      ar: "فشل في إنشاء فئة المركبة.",
    },
    status: 500,
  },
  VEHICLE_CATEGORY_UPDATE_FAILED: {
    code: "VEHICLE_CATEGORY_UPDATE_FAILED",
    message: {
      en: "Failed to update vehicle category.",
      ar: "فشل في تحديث فئة المركبة.",
    },
    status: 500,
  },
  VEHICLE_CATEGORY_DELETE_FAILED: {
    code: "VEHICLE_CATEGORY_DELETE_FAILED",
    message: {
      en: "Failed to delete vehicle category.",
      ar: "فشل في حذف فئة المركبة.",
    },
    status: 500,
  },
  NO_VEHICLE_CATEGORIES_FOUND: {
    code: "NO_VEHICLE_CATEGORIES_FOUND",
    message: {
      en: "No vehicle categories found.",
      ar: "لم يتم العثور على أي فئات للمركبات.",
    },
    status: 200,
  },
  VEHICLE_CATEGORY_IN_USE: {
    code: "VEHICLE_CATEGORY_IN_USE",
    message: {
      en: "Vehicle category is in use and cannot be deleted.",
      ar: "فئة المركبة مستخدمة ولا يمكن حذفها.",
    },
    status: 400,
  },
  RIDE_NOT_FOUND: {
    code: "RIDE_NOT_FOUND",
    message: { en: "Ride not found.", ar: "لم يتم العثور على الرحلة." },
    status: 200,
  },
  RIDE_NOT_STARTABLE: {
    code: "RIDE_NOT_STARTABLE",
    message: {
      en: "Ride is not in a state to be started.",
      ar: "الرحلة ليست في حالة يمكن البدء بها.",
    },
    status: 400,
  },
  RIDE_ALREADY_STARTED: {
    code: "RIDE_ALREADY_STARTED",
    message: {
      en: "Ride has already been started.",
      ar: "تم بدء الرحلة بالفعل.",
    },
    status: 409,
  },
  INVALID_RIDE_STATE: {
    code: "INVALID_RIDE_STATE",
    message: {
      en: "Ride is not in a state to be started.",
      ar: "الرحلة ليست في حالة يمكن البدء بها.",
    },
    status: 400,
  },
  BRAND_ALREADY_EXISTS: {
    code: "BRAND_ALREADY_EXISTS",
    message: {
      en: "Brand with this name already exists.",
      ar: "العلامة التجارية بهذا الاسم موجودة بالفعل.",
    },
    status: 400,
  },
  BRAND_NOT_FOUND: {
    code: "BRAND_NOT_FOUND",
    message: {
      en: "Brand not found.",
      ar: "لم يتم العثور على العلامة التجارية.",
    },
    status: 200,
  },
  BRAND_CREATE_ERROR: {
    code: "BRAND_CREATE_ERROR",
    message: {
      en: "Failed to create brand.",
      ar: "فشل في إنشاء العلامة التجارية.",
    },
    status: 500,
  },
  BRAND_UPDATE_ERROR: {
    code: "BRAND_UPDATE_ERROR",
    message: {
      en: "Failed to update brand.",
      ar: "فشل في تحديث العلامة التجارية.",
    },
    status: 400,
  },
  BRAND_DELETE_ERROR: {
    code: "BRAND_DELETE_ERROR",
    message: {
      en: "Failed to delete brand.",
      ar: "فشل في حذف العلامة التجارية.",
    },
    status: 400,
  },
  MISSING_PARAMETERS: {
    code: "MISSING_PARAMETERS",
    message: {
      en: "Origin and destination are required",
      ar: "المكان الأصلي والوجهة مطلوبان",
    },
    status: 400,
  },
  DIRECTIONS_FETCH_FAILED: {
    code: "DIRECTIONS_FETCH_FAILED",
    message: {
      en: "Failed to fetch directions from Google Maps",
      ar: "فشل في جلب الاتجاهات من خرائط جوجل",
    },
    status: 500,
  },
  POLYLINE_NOT_FOUND: {
    code: "POLYLINE_NOT_FOUND",
    message: {
      en: "No polyline found in directions response",
      ar: "لم يتم العثور على خط متعدد في استجابة الاتجاهات",
    },
    status: 200,
  },
  MISSING_FCM_TOKEN: {
    code: "MISSING_FCM_TOKEN",
    message: { en: "FCM token is required.", ar: "رمز FCM مطلوب." },
    status: 400,
  },
  MISSING_PARAMETERS: {
    code: "MISSING_PARAMETERS",
    message: {
      en: "Missing required query parameters: text and target",
      ar: "المعلمات المطلوبة مفقودة: النص واللغة الهدف",
    },
    status: 400,
  },
  TRANSLATION_FAILED: {
    code: "TRANSLATION_FAILED",
    message: {
      en: "Translation failed",
      ar: "فشل الترجمة",
    },
    status: 500,
  },
  MISSING_REQUIRED_FIELDS: {
    code: "MISSING_REQUIRED_FIELDS",
    message: {
      en: "Missing required fields",
      ar: "الحقول المطلوبة مفقودة",
    },
    status: 400,
  },
  INVALID_FOLDER_TYPE: {
    code: "INVALID_FOLDER_TYPE",
    message: {
      en: "Invalid folder type",
      ar: "نوع المجلد غير صالح",
    },
    status: 400,
  },

  FILENAME_REQUIRED: {
    code: "FILENAME_REQUIRED",
    message: {
      en: "fileName is required",
      ar: "اسم الملف مطلوب",
    },
    status: 400,
  },

  COUPON_NOT_APPLIED: {
    code: "COUPON_NOT_APPLIED",
    message: {
      en: "Coupon not applied",
      ar: "لم يتم تطبيق القسيمة",
    },
    status: 400,
  },
  INVALID_ROLE: {
    code: "INVALID_ROLE",
    message: {
      en: "Invalid role",
      ar: "دور غير صالح",
    },
    status: 400,
  },
  NOTIFICATION_NOT_FOUND: {
    code: "NOTIFICATION_NOT_FOUND",
    message: {
      en: "Notification not found",
      ar: "الإشعار غير موجود",
    },
    status: 200,
  },
  VEHICLE_TYPE_IN_USE: {
    code: "VEHICLE_TYPE_IN_USE",
    message: {
      en: "This vehicle type is currently assigned to one or more vehicles. It cannot be deleted, but you can disable it if needed.",
      ar: "نوع المركبة هذا مُعين حاليًا لمركبة واحدة أو أكثر. لا يمكن حذفه، ولكن يمكنك تعطيله إذا لزم الأمر.",
    },
    status: 409,
  },
  RIDE_SUMMARY_FETCH_FAILED: {
    code: "RIDE_SUMMARY_FETCH_FAILED",
    message: {
      en: "Failed to fetch ride summary",
      ar: "فشل في جلب ملخص الرحلة",
    },
    status: 500,
  },
  DRIVER_SESSION_NOT_FOUND: {
    code: "DRIVER_SESSION_NOT_FOUND",
    message: {
      en: "No driver session found",
      ar: "لم يتم العثور على جلسة سائق",
    },
    status: 200,
  },

  NOT_ENOUGH_SEATS: {
    code: "NOT_ENOUGH_SEATS",
    message: {
      en: "Not enough available seats",
      ar: "لا توجد مقاعد متاحة كافية",
    },
    status: 400,
  },

  STATUS_REQUIRED: {
    code: "STATUS_REQUIRED",
    message: { en: "Status is required", ar: "الحالة مطلوبة" },
    status: 400,
  },

  RIDE_MODE_REQUIRED: {
    code: "RIDE_MODE_REQUIRED",
    message: { en: "Ride mode is required", ar: "وضع الرحلة مطلوب" },
    status: 400,
  },

  STATUS_BOOLEAN: {
    code: "STATUS_BOOLEAN",
    message: {
      en: "Status must be a boolean",
      ar: "يجب أن تكون الحالة منطقية (true/false)",
    },
    status: 400,
  },

  RIDE_DETAIL_NOT_FOUND: {
    code: "RIDE_DETAIL_NOT_FOUND",
    message: {
      en: "Ride detail not found",
      ar: "لم يتم العثور على تفاصيل الرحلة",
    },
    status: 200,
  },

  RIDE_ID_REQUIRED: {
    code: "RIDE_ID_REQUIRED",
    message: { en: "Ride ID is required", ar: "معرّف الرحلة مطلوب" },
    status: 400,
  },
  INVALID_TYPE: {
    code: "INVALID_TYPE",
    message: {
      en: "Invalid type. Allowed types are daily, weekly, monthly",
      ar: "نوع غير صالح. الأنواع المسموح بها هي يومي، أسبوعي، شهري",
    },
    status: 400,
  },
  INVALID_SCHEDULE_TIME: {
    code: "INVALID_SCHEDULE_TIME",
    message: {
      en: "You cannot schedule a ride in the past.",
      ar: "لا يمكنك جدولة رحلة في الماضي.",
    },
    status: 400,
  },
  DRIVER_PLAN_NOT_FOUND: {
    code: "DRIVER_PLAN_NOT_FOUND",
    message: {
      en: "Driver plan not found",
      ar: "لم يتم العثور على خطة السائق",
    },
    status: 200,
  },

  DRIVER_PLAN_ALREADY_EXISTS: {
    code: "DRIVER_PLAN_ALREADY_EXISTS",
    message: {
      en: "Driver plan already exists",
      ar: "خطة السائق موجودة بالفعل",
    },
    status: 400,
  },

  DRIVER_PLAN_DELETE_FAILED: {
    code: "DRIVER_PLAN_DELETE_FAILED",
    message: {
      en: "Failed to delete driver plan",
      ar: "فشل في حذف خطة السائق",
    },
    status: 500,
  },

  DRIVER_PLAN_UPDATE_FAILED: {
    code: "DRIVER_PLAN_UPDATE_FAILED",
    message: {
      en: "Failed to update driver plan",
      ar: "فشل في تحديث خطة السائق",
    },
    status: 500,
  },
  NO_ACTIVE_PLAN: {
    code: "NO_ACTIVE_PLAN",
    message: {
      en: "No active driver plan found",
      ar: "لم يتم العثور على خطة سائق نشطة",
    },
    status: 200,
  },

  DRIVER_PLAN_ALREADY_EXISTS: {
    code: "DRIVER_PLAN_ALREADY_EXISTS",
    message: {
      en: "Driver plan already exists",
      ar: "خطة السائق موجودة بالفعل",
    },
    status: 400,
  },

  RIDES_EXCEEDED: {
    code: "RIDES_EXCEEDED",
    message: {
      en: "No rides remaining in the current plan",
      ar: "لا توجد رحلات متبقية في الخطة الحالية",
    },
    status: 400,
  },
  DRIVER_PAYMENTS_NOT_FOUND: {
    code: "DRIVER_PAYMENTS_NOT_FOUND",
    message: {
      en: "No driver payments found",
      ar: "لم يتم العثور على مدفوعات السائق",
    },
    status: 200,
  },
  DRIVER_PLAN_ALREADY_EXISTS: {
    code: "DRIVER_PLAN_ALREADY_EXISTS",
    message: {
      en: "Driver plan with this code already exists",
      ar: "خطة السائق موجودة بالفعل بهذا الرمز",
    },
    status: 400,
  },

  DRIVER_PLAN_NOT_FOUND: {
    code: "DRIVER_PLAN_NOT_FOUND",
    message: { en: "Driver plan not found", ar: "خطة السائق غير موجودة" },
    status: 200,
  },

  DRIVER_PLAN_PURCHASES_NOT_FOUND: {
    code: "DRIVER_PLAN_PURCHASES_NOT_FOUND",
    message: {
      en: "No driver plan purchases found",
      ar: "لم يتم العثور على أي خطط للسائق",
    },
    status: 200,
  },

  DRIVER_PAYMENTS_NOT_FOUND: {
    code: "DRIVER_PAYMENTS_NOT_FOUND",
    message: {
      en: "No driver payments found",
      ar: "لم يتم العثور على أي مدفوعات للسائق",
    },
    status: 200,
  },

  NO_ACTIVE_PLAN: {
    code: "NO_ACTIVE_PLAN",
    message: {
      en: "No active driver plan found",
      ar: "لم يتم العثور على خطة سائق نشطة",
    },
    status: 200,
  },

  DRIVER_PLAN_NOT_AVAILABLE: {
    code: "DRIVER_PLAN_NOT_AVAILABLE",
    message: { en: "Plan not available", ar: "الخطة غير متاحة" },
    status: 200,
  },

  INSUFFICIENT_WALLET_BALANCE: {
    code: "INSUFFICIENT_WALLET_BALANCE",
    message: { en: "Insufficient wallet balance", ar: "رصيد المحفظة غير كافٍ" },
    status: 400,
  },

  INTERNAL_SERVER_ERROR: {
    code: "INTERNAL_SERVER_ERROR",
    message: { en: "Something went wrong", ar: "حدث خطأ ما" },
    status: 500,
  },
  INSUFFICIENT_PLAN_RIDES: {
    code: "INSUFFICIENT_PLAN_RIDES",
    message: {
      en: "No rides remaining in your active plan",
      ar: "لا توجد رحلات متبقية في خطتك النشطة",
    },
    status: 400,
  },

  TOPUP_PLAN_NOT_FOUND: {
    code: "TOPUP_PLAN_NOT_FOUND",
    message: {
      en: "Top-up plan not found.",
      ar: "لم يتم العثور على خطة التعبئة.",
    },
    status: 200,
  },

  TOPUP_PLAN_ALREADY_EXISTS: {
    code: "TOPUP_PLAN_ALREADY_EXISTS",
    message: {
      en: "Top-up plan with this name already exists.",
      ar: "خطة التعبئة بهذا الاسم موجودة بالفعل.",
    },
    status: 400,
  },
  // PLAN_WITHOUT_SUBSCRIPTION_NOT_ALLOWED: {
  //   code: "PLAN_WITHOUT_SUBSCRIPTION_NOT_ALLOWED",
  //   message: {
  //     en: "You must have an active subscription to purchase a top-up.",
  //     ar: "يجب أن يكون لديك اشتراك نشط لشراء خطة تعبئة."
  //   },
  //   status: 400
  // },
  // SUBSCRIPTION_PLAN_NOT_FOUND: {
  //   code: "SUBSCRIPTION_PLAN_NOT_FOUND",
  //   message: {
  //     en: "Subscription plan not found.",
  //     ar: "لم يتم العثور على خطة الاشتراك."
  //   },
  //   status: 200
  // },

  // SUBSCRIPTION_PLAN_NOT_FOUND: {
  //   code: "SUBSCRIPTION_PLAN_NOT_FOUND",
  //   message: {
  //     en: "Subscription plan not found.",
  //     ar: "لم يتم العثور على خطة الاشتراك."
  //   },
  //   status: 200
  // },
  // SUBSCRIPTION_PLAN_ALREADY_EXISTS: {
  //   code: "SUBSCRIPTION_PLAN_ALREADY_EXISTS",
  //   message: {
  //     en: "Subscription plan with this name already exists.",
  //     ar: "خطة الاشتراك بهذا الاسم موجودة بالفعل."
  //   },
  //   status: 400
  // },
  // ACTIVE_SUBSCRIPTION_EXISTS: {
  //   code: "ACTIVE_SUBSCRIPTION_EXISTS",
  //   message: {
  //     en: "You already have an active subscription.",
  //     ar: "لديك اشتراك نشط بالفعل."
  //   },
  //   status: 400
  // },

  TOPUP_PLAN_NOT_FOUND: {
    code: "TOPUP_PLAN_NOT_FOUND",
    message: {
      en: "Top-up plan not found.",
      ar: "لم يتم العثور على خطة التعبئة.",
    },
    status: 200,
  },

  ACTIVE_TOPUP_EXISTS: {
    code: "ACTIVE_TOPUP_EXISTS",
    message: {
      en: "You already have an active top-up plan.",
      ar: "لديك خطة تعبئة نشطة بالفعل.",
    },
    status: 400,
  },
  PLAN_WITHOUT_SUBSCRIPTION_NOT_ALLOWED: {
    code: "PLAN_WITHOUT_SUBSCRIPTION_NOT_ALLOWED",
    message: {
      en: "You must have an active activation fee to purchase a top-up.",
      ar: "يجب أن يكون لديك رسوم تفعيل نشطة لشراء خطة تعبئة.",
    },
    status: 400,
  },

  SUBSCRIPTION_PLAN_NOT_FOUND: {
    code: "SUBSCRIPTION_PLAN_NOT_FOUND",
    message: {
      en: "Activation fee plan not found.",
      ar: "لم يتم العثور على خطة رسوم التفعيل.",
    },
    status: 404,
  },

  SUBSCRIPTION_PLAN_ALREADY_EXISTS: {
    code: "SUBSCRIPTION_PLAN_ALREADY_EXISTS",
    message: {
      en: "An activation fee plan with this name already exists.",
      ar: "خطة رسوم التفعيل بهذا الاسم موجودة بالفعل.",
    },
    status: 400,
  },

  ACTIVE_SUBSCRIPTION_EXISTS: {
    code: "ACTIVE_SUBSCRIPTION_EXISTS",
    message: {
      en: "You already have an active activation fee.",
      ar: "لديك رسوم تفعيل نشطة بالفعل.",
    },
    status: 400,
  },
  SUBSCRIPTION_PLAN_IN_USE_DELETION_NOT_ALLOWED: {
    code: "SUBSCRIPTION_PLAN_IN_USE_DELETION_NOT_ALLOWED",
    message: {
      en: "This subscription plan is currently in use and cannot be deleted.",
      ar: "خطة الاشتراك هذه قيد الاستخدام حالياً ولا يمكن حذفها.",
    },
    status: 400,
  },
  TOPUP_PLAN_IN_USE: {
    code: "TOPUP_PLAN_IN_USE",
    message: {
      en: "This top-up plan is currently in use and cannot be deleted.",
      ar: "خطة التعبئة هذه قيد الاستخدام حالياً ولا يمكن حذفها.",
    },
    status: 400,
  },
  // GENERIC
  SERVER_ERROR: {
    code: "SERVER_ERROR",
    message: {
      en: "Internal server error.",
      ar: "خطأ في الخادم الداخلي",
    },
    status: 500,
  },

  NOT_FOUND: {
    code: "NOT_FOUND",
    message: {
      en: "Requested data not found.",
      ar: "البيانات المطلوبة غير موجودة",
    },
    status: 404,
  },

  // COLORS
  COLOR_ALREADY_EXISTS: {
    code: "COLOR_ALREADY_EXISTS",
    message: {
      en: "Color with the same name already exists.",
      ar: "اللون بهذا الاسم موجود بالفعل",
    },
    status: 400,
  },

  // MODELS
  MODEL_ALREADY_EXISTS: {
    code: "MODEL_ALREADY_EXISTS",
    message: {
      en: "Vehicle model with the same name already exists.",
      ar: "طراز المركبة بهذا الاسم موجود بالفعل",
    },
    status: 400,
  },
  ZONE_NOT_FOUND: {
    code: "ZONE_NOT_FOUND",
    message: {
      en: "Zone not found.",
      ar: "المنطقة غير موجودة",
    },
    status: 404,
  },

  INVALID_PAYLOAD: {
    code: "INVALID_PAYLOAD",
    message: {
      en: "Invalid request payload.",
      ar: "حمولة الطلب غير صالحة",
    },
    status: 400,
  },
  BRAND_IN_USE: {
    code: "BRAND_IN_USE",
    message: {
      en: "Brand cannot be deleted because it has associated models.",
      ar: "لا يمكن حذف العلامة التجارية لأنها مرتبطة بنماذج.",
    },
    status: 400,
  },
  MODEL_IN_USE: {
    code: "MODEL_IN_USE",
    message: {
      en: "Model cannot be deleted because it is used by one or more vehicles.",
      ar: "لا يمكن حذف الطراز لأنه مستخدم بواسطة مركبة واحدة أو أكثر.",
    },
    status: 400,
  },
  COLOR_IN_USE: {
    code: "COLOR_IN_USE",
    message: {
      en: "Color cannot be deleted because it is used by one or more vehicles.",
      ar: "لا يمكن حذف اللون لأنه مستخدم بواسطة مركبة واحدة أو أكثر.",
    },
    status: 400,
  },
  INVALID_LICENSE_PLATE: {
    code: "INVALID_LICENSE_PLATE",
    message: {
      en: "Invalid Saudi license plate",
      ar: "لوحة المركبة غير صالحة",
    },
    status: 400,
  },
  WASL_REGISTRATION_FAILED: {
    code: "WASL_REGISTRATION_FAILED",
    message: {
      en: "WASL registration failed",
      ar: "فشل تسجيل المركبة في نظام وصل",
    },
    status: 400,
  },
  ACTIVE_RIDE_EXISTS: {
    code: "ACTIVE_RIDE_EXISTS",
    message: {
      en: "Account cannot be deleted while an active ride exists.",
      ar: "لا يمكن حذف الحساب أثناء وجود رحلة نشطة.",
    },
    status: 409,
  },
  DRIVER_ACCOUNT_INCOMPLETE: {
    code: "DRIVER_ACCOUNT_INCOMPLETE",
    message: {
      en: "Driver account setup is incomplete. Vehicle, documents, and bank details must be uploaded before deletion.",
      ar: "إعداد حساب السائق غير مكتمل. يجب رفع المركبة والمستندات وتفاصيل البنك قبل الحذف.",
    },
    status: 400,
  },
  DRIVER_SESSION_EXISTS: {
    code: "DRIVER_SESSION_EXISTS",
    message: {
      en: "Driver session exists. Account cannot be deleted.",
      ar: "توجد جلسة سائق نشطة ولا يمكن حذف الحساب.",
    },
    status: 409,
  },

  CARD_TRANSECTION_EXIST: {
    code: "CARD_DUBLICATE_TRANSECTION",
    message: {
      en: "Card details already exist for this transaction",
      ar: "بيانات البطاقة موجودة بالفعل لهذه المعاملة",
    },
    status: 401,
  },

  CARD_ALREADY_EXIST: {
    code: "CARD_DUBLICATE",
    message: {
      en: "This card is already saved for this user",
      ar: "هذه البطاقة محفوظة بالفعل لهذا المستخدم",
    },
    status: 401,
  },

  VEHICLE_PLATE_NUMBER_DUPLICATE: {
    code: "DUPLICATE_PLATENUMBER",
    message: {
      en: "Vehicle plate number is already registered by another driver",
      ar: "رقم لوحة المركبة مسجل بالفعل من قبل سائق آخر",
    },
    status: 400,
  },
  EMAIL_NOT_VERIFIED: {
    code: "EMAIL_NOT_VERIFIED",
    message: {
      en: "Email not verified",
      ar: "البريد الإلكتروني غير محقق",
    },
    status: 401,
  },
  NOT_VERFIED: {
    code: "NOT_VERFIED",
    message: {
      en: "Restaurant is not approved yet.",
      ar: "المطعم لم يتم الموافقة عليه بعد.",
    },
    status: 403,
  },
  RESTURAND_NOT_FOUND: {
    code: "RESTURAND_NOT_FOUND",
    message: {
      en: "Restaurant not found.",
      ar: "المطعم غير موجود.",
    },
    status: 404,
  },
  RESTURAND_ALREADY_EXIST: {
    code: "RESTURAND_ALREADY_EXIST",
    message: {
      en: "Restaurant already exists.",
      ar: "المطعم موجود بالفعل.",
    },
    status: 400,
  },
  RESTAURANT_NOT_FOUND: {
    code: "RESTAURANT_NOT_FOUND",
    message: {
      en: "Restaurant not found.",
      ar: "المطعم غير موجود.",
    },
    status: 404,
  },
  RESTAURANT_CATEGORY_ALREADY_EXISTS: {
    code: "RESTAURANT_CATEGORY_ALREADY_EXISTS",
    message: {
      en: "Restaurant category already exists.",
      ar: "فئة المطعم موجودة بالفعل.",
    },
    status: 400,
  },
  RESATURANT_CATEGORY_NOT_FOUND: {
    code: "RESATURANT_CATEGORY_NOT_FOUND",
    message: {
      en: "Restaurant category not found.",
      ar: "فئة المطعم غير موجودة.",
    },
    status: 404,
  },
  RESTAURANT_MENU_NOT_FOUND: {
    code: "RESTAURANT_MENU_NOT_FOUND",
    message: {
      en: "Menu item not found.",
      ar: "عنصر القائمة غير موجود.",
    },
    status: 404,
  },
  COUPON_LIMIT_REACHED: {
    code: "COUPON_LIMIT_REACHED",
    message: {
      en: "Coupon usage limit reached.",
      ar: "تم الوصول إلى الحد الأقصى لاستخدام القسيمة.",
    },
    status: 400,
  },

  COUPON_INVALID: {
    code: "COUPON_INVALID",
    message: {
      en: "Invalid or expired coupon.",
      ar: "قسيمة غير صالحة أو منتهية الصلاحية.",
    },
    status: 400,
  },
  RESTAURANT_NOT_AVAILABLE: {
    code: "RESTAURANT_NOT_AVAILABLE",
    message: {
      en: "Restaurant is currently not available.",
      ar: "المطعم غير متاح في الوقت الحالي.",
    },
    status: 400,
  },
  RESTURANT_CATEGORY_IN_USE: {
    code: "RESTURANT_CATEGORY_IN_USE",
    message: {
      en: "Category cannot be deleted because it is in use.",
      ar: "لا يمكن حذف الفئة لأنها قيد الاستخدام.",
    },
    status: 400,
  },
  EMPTY_CART: {
    code: "EMPTY_CART",
    message: {
      en: "Your cart is empty.",
      ar: "سلة التسوق الخاصة بك فارغة.",
    },
    status: 400,
  },

    PRIMARY_ADDRESS_DELETE_ERROR: {
    code: "PRIMARY_ADDRESS_DELETE_NOT_ALLOWED",
    message: {
      en: "You cannot delete your primary address. Please set another address as primary first..",
      ar: "ا يمكنك حذف العنوان الأساسي. يرجى تعيين عنوان آخر كعنوان أساسي أولاً.",
    },
    status: 400,
  },

  ORDER_ID_REQUIRED: {
  code: "ORDER_ID_REQUIRED",
  message: {
    en: "Order ID is required.",
    ar: "معرف الطلب مطلوب.",
  },
  status: 400,
},

ORDER_NOT_FOUND: {
  code: "ORDER_NOT_FOUND",
  message: {
    en: "Order not found.",
    ar: "لم يتم العثور على الطلب.",
  },
  status: 404,
},

ORDER_ALREADY_PAID: {
  code: "ORDER_ALREADY_PAID",
  message: {
    en: "Order has already been paid.",
    ar: "تم دفع الطلب بالفعل.",
  },
  status: 400,
},

INVALID_ORDER_STATUS: {
  code: "INVALID_ORDER_STATUS",
  message: {
    en: "Order is not in a payable state.",
    ar: "الطلب ليس في حالة تسمح بالدفع.",
  },
  status: 400,
},

ORDER_PAYMENT_NOT_FOUND: {
  code: "ORDER_PAYMENT_NOT_FOUND",
  message: {
    en: "Order payment record not found.",
    ar: "لم يتم العثور على سجل دفع الطلب.",
  },
  status: 404,
},

ORDER_PAYMENT_FAILED: {
  code: "ORDER_PAYMENT_FAILED",
  message: {
    en: "Order payment failed.",
    ar: "فشل دفع الطلب.",
  },
  status: 500,
},

RESTAURANT_WALLET_NOT_FOUND: {
  code: "RESTAURANT_WALLET_NOT_FOUND",
  message: {
    en: "Restaurant wallet not found.",
    ar: "لم يتم العثور على محفظة المطعم.",
  },
  status: 404,
},

RESTAURANT_ID_NOT_FOUND: {
  code: "RESTAURANT_ID_NOT_FOUND",
  message: {
    en: "Restaurant information is missing for this order.",
    ar: "بيانات المطعم مفقودة لهذا الطلب.",
  },
  status: 400,
},

EMPTY_ORDER: {
  code: "EMPTY_ORDER",
  message: {
    en: "Order contains no items.",
    ar: "الطلب لا يحتوي على أي عناصر.",
  },
  status: 400,
},

CARD_PAYMENT_NOT_IMPLEMENTED: {
  code: "CARD_PAYMENT_NOT_IMPLEMENTED",
  message: {
    en: "Card payment integration is not available yet.",
    ar: "تكامل الدفع بالبطاقة غير متاح حالياً.",
  },
  status: 501,
},

PAYMENT_ALREADY_INITIATED: {
  code: "PAYMENT_ALREADY_INITIATED",
  message: {
    en: "Payment has already been initiated for this order.",
    ar: "تم بدء عملية الدفع لهذا الطلب بالفعل.",
  },
  status: 409,
},

ORDER_OWNERSHIP_INVALID: {
  code: "ORDER_OWNERSHIP_INVALID",
  message: {
    en: "You are not authorized to pay for this order.",
    ar: "غير مصرح لك بدفع هذا الطلب.",
  },
  status: 403,
},
};


