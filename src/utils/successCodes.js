export default {
  OTP_SENT: {
    code: "OTP_SENT",
    message: { en: "OTP sent successfully", ar: "تم إرسال رمز التحقق بنجاح" },
    status: 200,
  },
  OTP_RESENT: {
    code: "OTP_RESENT",
    message: {
      en: "OTP resent successfully",
      ar: "تمت إعادة إرسال رمز التحقق بنجاح",
    },
    status: 200,
  },
  OTP_VERIFIED: {
    code: "OTP_VERIFIED",
    message: {
      en: "OTP verified successfully",
      ar: "تم التحقق من رمز التحقق بنجاح",
    },
    status: 200,
  },
  LOGIN_SUCCESS: {
    code: "LOGIN_SUCCESS",
    message: { en: "Login successful", ar: "تم تسجيل الدخول بنجاح" },
    status: 200,
  },
  PASSWORD_CHANGED: {
    code: "PASSWORD_CHANGED",
    message: {
      en: "Password changed successfully",
      ar: "تم تغيير كلمة المرور بنجاح",
    },
    status: 200,
  },
  USER_LOGGED_OUT: {
    code: "USER_LOGGED_OUT",
    message: { en: "Logged out successfully", ar: "تم تسجيل الخروج بنجاح" },
    status: 200,
  },
  USER_BLOCKED: {
    code: "USER_BLOCKED",
    message: { en: "User blocked successfully", ar: "تم حظر المستخدم بنجاح" },
    status: 200,
  },
  USER_UNBLOCKED: {
    code: "USER_UNBLOCKED",
    message: {
      en: "User unblocked successfully",
      ar: "تم إلغاء حظر المستخدم بنجاح",
    },
    status: 200,
  },

  USER_UNSUSPENDED: {
    code: "USER_UNSUSPENDED",
    message: {
      en: "User unsuspended successfully",
      ar: "تم رفع تعليق المستخدم بنجاح",
    },
    status: 200,
  },
  USER_SUSPENDED: {
    code: "USER_SUSPENDED",
    message: {
      en: "User suspended successfully",
      ar: "تم تعليق المستخدم بنجاح",
    },
    status: 200,
  },
  USER_CREATED: {
    code: "USER_CREATED",
    message: { en: "User created successfully", ar: "تم إنشاء المستخدم بنجاح" },
    status: 201,
  },
  USER_FETCHED: {
    code: "USER_FETCHED",
    message: { en: "User fetched successfully", ar: "تم جلب المستخدم بنجاح" },
    status: 200,
  },
  USER_UPDATED: {
    code: "USER_UPDATED",
    message: { en: "User updated successfully", ar: "تم تحديث المستخدم بنجاح" },
    status: 200,
  },
  USER_DELETED: {
    code: "USER_DELETED",
    message: { en: "User deleted successfully", ar: "تم حذف المستخدم بنجاح" },
    status: 200,
  },
  USER_PROFILE_FETCHED: {
    code: "USER_PROFILE_FETCHED",
    message: {
      en: "User profile fetched successfully",
      ar: "تم جلب الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_UPDATED: {
    code: "USER_PROFILE_UPDATED",
    message: {
      en: "User profile updated successfully",
      ar: "تم تحديث الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_DELETED: {
    code: "USER_PROFILE_DELETED",
    message: {
      en: "User profile deleted successfully",
      ar: "تم حذف الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_PIC_UPDATED: {
    code: "USER_PROFILE_PIC_UPDATED",
    message: {
      en: "User profile picture updated successfully",
      ar: "تم تحديث صورة الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_PIC_DELETED: {
    code: "USER_PROFILE_PIC_DELETED",
    message: {
      en: "User profile picture deleted successfully",
      ar: "تم حذف صورة الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_PIC_FETCHED: {
    code: "USER_PROFILE_PIC_FETCHED",
    message: {
      en: "User profile picture fetched successfully",
      ar: "تم جلب صورة الملف الشخصي للمستخدم بنجاح",
    },
    status: 200,
  },
  USER_PROFILE_PIC_NOT_FOUND: {
    code: "USER_PROFILE_PIC_NOT_FOUND",
    message: {
      en: "User profile picture not found",
      ar: "لم يتم العثور على صورة الملف الشخصي للمستخدم",
    },
    status: 404,
  },
  ROLE_CREATED: {
    code: "ROLE_CREATED",
    message: { en: "Role created successfully", ar: "تم إنشاء الدور بنجاح" },
    status: 201,
  },
  ROLES_FETCHED: {
    code: "ROLES_FETCHED",
    message: {
      en: "Roles retrieved successfully",
      ar: "تم استرجاع الأدوار بنجاح",
    },
    status: 200,
  },
  ROLE_FETCHED: {
    code: "ROLE_FETCHED",
    message: {
      en: "Role details retrieved successfully",
      ar: "تم استرجاع تفاصيل الدور بنجاح",
    },
    status: 200,
  },
  ROLE_UPDATED: {
    code: "ROLE_UPDATED",
    message: { en: "Role updated successfully", ar: "تم تحديث الدور بنجاح" },
    status: 200,
  },
  ROLE_DELETED: {
    code: "ROLE_DELETED",
    message: { en: "Role deleted successfully", ar: "تم حذف الدور بنجاح" },
    status: 200,
  },
  ROLES_PERMISSIONS_FETCHED: {
    code: "ROLES_PERMISSIONS_FETCHED",
    message: {
      en: "Roles and Permissions retrieved successfully",
      ar: "تم استرجاع الأدوار والأذونات بنجاح",
    },
    status: 200,
  },
  PERMISSION_CREATED: {
    code: "PERMISSION_CREATED",
    message: {
      en: "Permission created successfully",
      ar: "تم إنشاء الإذن بنجاح",
    },
    status: 201,
  },
  PERMISSION_UPDATED: {
    code: "PERMISSION_UPDATED",
    message: {
      en: "Permission updated successfully",
      ar: "تم تحديث الإذن بنجاح",
    },
    status: 200,
  },
  PERMISSION_FETCHED: {
    code: "PERMISSION_FETCHED",
    message: {
      en: "Permission retrieved successfully",
      ar: "تم استرجاع الإذن بنجاح",
    },
    status: 200,
  },
  PERMISSIONS_FETCHED: {
    code: "PERMISSIONS_FETCHED",
    message: {
      en: "Permissions retrieved successfully",
      ar: "تم استرجاع الأذونات بنجاح",
    },
    status: 200,
  },
  PERMISSION_DELETED: {
    code: "PERMISSION_DELETED",
    message: {
      en: "Permission deleted successfully",
      ar: "تم حذف الإذن بنجاح",
    },
    status: 200,
  },
  PERMISSION_ASSIGNED: {
    code: "PERMISSION_ASSIGNED",
    message: {
      en: "Permission assigned to role successfully",
      ar: "تم تعيين الإذن للدور بنجاح",
    },
    status: 200,
  },
  PERMISSION_REMOVED: {
    code: "PERMISSION_REMOVED",
    message: {
      en: "Permission removed from role successfully",
      ar: "تمت إزالة الإذن من الدور بنجاح",
    },
    status: 200,
  },
  TICKET_CREATED: {
    code: "TICKET_CREATED",
    message: {
      en: "Ticket created successfully",
      ar: "تم إنشاء التذكرة بنجاح",
    },
    status: 201,
  },
  TICKET_FETCHED: {
    code: "TICKET_FETCHED",
    message: { en: "Ticket fetched successfully", ar: "تم جلب التذكرة بنجاح" },
    status: 200,
  },
  TICKET_ACCEPTED: {
    code: "TICKET_ACCEPTED",
    message: {
      en: "Ticket accepted successfully",
      ar: "تم قبول التذكرة بنجاح",
    },
    status: 200,
  },
  TICKET_CLOSED: {
    code: "TICKET_CLOSED",
    message: { en: "Ticket closed successfully", ar: "تم إغلاق التذكرة بنجاح" },
    status: 200,
  },
  MESSAGES_FETCHED: {
    code: "MESSAGES_FETCHED",
    message: {
      en: "Messages fetched successfully",
      ar: "تم جلب الرسائل بنجاح",
    },
    status: 200,
  },
  ATTACHMENT_ADDED: {
    code: "ATTACHMENT_ADDED",
    message: {
      en: "Attachment added successfully",
      ar: "تمت إضافة المرفق بنجاح",
    },
    status: 200,
  },
  ADDRESS_CREATED: {
    code: "ADDRESS_CREATED",
    message: {
      en: "Address successfully created",
      ar: "تم إنشاء العنوان بنجاح",
    },
    status: 201,
  },
  ADDRESSES_FETCHED: {
    code: "ADDRESSES_FETCHED",
    message: {
      en: "Addresses retrieved successfully",
      ar: "تم استرجاع العناوين بنجاح",
    },
    status: 200,
  },
  ADDRESS_UPDATED: {
    code: "ADDRESS_UPDATED",
    message: {
      en: "Address updated successfully",
      ar: "تم تحديث العنوان بنجاح",
    },
    status: 200,
  },
  ADDRESS_DELETED: {
    code: "ADDRESS_DELETED",
    message: { en: "Address deleted successfully", ar: "تم حذف العنوان بنجاح" },
    status: 200,
  },
  BANK_ACCOUNT_CREATED: {
    code: "BANK_ACCOUNT_CREATED",
    message: {
      en: "Bank account created successfully",
      ar: "تم إنشاء الحساب البنكي بنجاح",
    },
    status: 201,
  },
  BANK_ACCOUNTS_FETCHED: {
    code: "BANK_ACCOUNTS_FETCHED",
    message: {
      en: "Bank accounts fetched successfully",
      ar: "تم جلب الحسابات البنكية بنجاح",
    },
    status: 200,
  },
  BANK_ACCOUNT_FETCHED: {
    code: "BANK_ACCOUNT_FETCHED",
    message: {
      en: "Bank account fetched successfully",
      ar: "تم جلب الحساب البنكي بنجاح",
    },
    status: 200,
  },
  BANK_ACCOUNT_UPDATED: {
    code: "BANK_ACCOUNT_UPDATED",
    message: {
      en: "Bank account updated successfully",
      ar: "تم تحديث الحساب البنكي بنجاح",
    },
    status: 200,
  },
  BANK_ACCOUNT_DELETED: {
    code: "BANK_ACCOUNT_DELETED",
    message: {
      en: "Bank account deleted successfully",
      ar: "تم حذف الحساب البنكي بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPE_CREATED: {
    code: "VEHICLE_TYPE_CREATED",
    message: {
      en: "Vehicle type created successfully",
      ar: "تم إنشاء نوع المركبة بنجاح",
    },
    status: 201,
  },
  VEHICLE_TYPE_UPDATED: {
    code: "VEHICLE_TYPE_UPDATED",
    message: {
      en: "Vehicle type updated successfully",
      ar: "تم تحديث نوع المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPE_DELETED: {
    code: "VEHICLE_TYPE_DELETED",
    message: {
      en: "Vehicle type deleted successfully",
      ar: "تم حذف نوع المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPE_ENABLED: {
    code: "VEHICLE_TYPE_ENABLED",
    message: {
      en: "Vehicle type enabled successfully",
      ar: "تم تفعيل نوع المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPE_DISABLED: {
    code: "VEHICLE_TYPE_DISABLED",
    message: {
      en: "Vehicle type disabled successfully",
      ar: "تم تعطيل نوع المركبة بنجاح",
    },
    status: 200,
  },

  VEHICLE_PRICING_CREATED: {
    code: "VEHICLE_PRICING_CREATED",
    message: {
      en: "Vehicle pricing created successfully",
      ar: "تم إنشاء تسعير المركبة بنجاح",
    },
    status: 201,
  },
  VEHICLE_PRICING_UPDATED: {
    code: "VEHICLE_PRICING_UPDATED",
    message: {
      en: "Vehicle pricing updated successfully",
      ar: "تم تحديث تسعير المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_PRICING_DELETED: {
    code: "VEHICLE_PRICING_DELETED",
    message: {
      en: "Vehicle pricing deleted successfully",
      ar: "تم حذف تسعير المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_CREATED: {
    code: "VEHICLE_CREATED",
    message: {
      en: "Vehicle successfully created",
      ar: "تم إنشاء المركبة بنجاح",
    },
    status: 201,
  },
  VEHICLE_LIST_FETCHED: {
    code: "VEHICLE_LIST_FETCHED",
    message: {
      en: "Vehicles retrieved successfully",
      ar: "تم استرجاع المركبات بنجاح",
    },
    status: 200,
  },
  VEHICLE_NOT_FOUND: {
    code: "VEHICLE_NOT_FOUND",
    message: {
      en: "Vehicle not found",
      ar: "لم يتم العثور على المركبة",
    },
    status: 200,
  },
  VEHICLE_FETCHED: {
    code: "VEHICLE_FETCHED",
    message: {
      en: "Vehicle details fetched successfully",
      ar: "تم جلب تفاصيل المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_UPDATED: {
    code: "VEHICLE_UPDATED",
    message: {
      en: "Vehicle updated successfully",
      ar: "تم تحديث المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_DELETED: {
    code: "VEHICLE_DELETED",
    message: { en: "Vehicle deleted successfully", ar: "تم حذف المركبة بنجاح" },
    status: 200,
  },
  VEHICLE_APPROVED: {
    code: "VEHICLE_APPROVED",
    message: {
      en: "Vehicle approved successfully",
      ar: "تمت الموافقة على المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_REJECTED: {
    code: "VEHICLE_REJECTED",
    message: {
      en: "Vehicle rejected successfully",
      ar: "تم رفض المركبة بنجاح",
    },
    status: 200,
  },
  DOCUMENT_CREATED: {
    code: "DOCUMENT_CREATED",
    message: {
      en: "Document created successfully",
      ar: "تم إنشاء المستند بنجاح",
    },
    status: 201,
  },
  DOCUMENTS_CREATED: {
    code: "DOCUMENTS_CREATED",
    message: {
      en: "Documents created successfully",
      ar: "تم إنشاء المستندات بنجاح",
    },
    status: 201,
  },
  DOCUMENT_UPDATED: {
    code: "DOCUMENT_UPDATED",
    message: {
      en: "Document updated successfully",
      ar: "تم تحديث المستند بنجاح",
    },
    status: 200,
  },
  DOCUMENT_STATUS_UPDATED: {
    code: "DOCUMENT_STATUS_UPDATED",
    message: { en: "Document status updated", ar: "تم تحديث حالة المستند" },
    status: 200,
  },
  DOCUMENT_DELETED: {
    code: "DOCUMENT_DELETED",
    message: {
      en: "Document deleted successfully",
      ar: "تم حذف المستند بنجاح",
    },
    status: 200,
  },
  DOCUMENTS_FETCHED: {
    code: "DOCUMENTS_FETCHED",
    message: {
      en: "Documents fetched successfully",
      ar: "تم جلب المستندات بنجاح",
    },
    status: 200,
  },
  DOCUMENT_APPROVED: {
    code: "DOCUMENT_APPROVED",
    message: {
      en: "Document has been approved",
      ar: "تمت الموافقة على المستند",
    },
    status: 200,
  },
  DOCUMENT_REJECTED: {
    code: "DOCUMENT_REJECTED",
    message: { en: "Document has been rejected", ar: "تم رفض المستند" },
    status: 200,
  },
  VEHICLE_STATUS_UPDATED: {
    code: "VEHICLE_STATUS_UPDATED",
    message: {
      en: "Vehicle status updated successfully",
      ar: "تم تحديث حالة المركبة بنجاح",
    },
    status: 200,
  },
  COUPON_CREATED: {
    code: "COUPON_CREATED",
    message: {
      en: "Coupon created successfully",
      ar: "تم إنشاء القسيمة بنجاح",
    },
    status: 201,
  },
  COUPON_FETCHED: {
    code: "COUPON_FETCHED",
    message: { en: "Coupon fetched successfully", ar: "تم جلب القسيمة بنجاح" },
    status: 200,
  },
  COUPONS_FETCHED: {
    code: "COUPONS_FETCHED",
    message: { en: "Coupons fetched successfully", ar: "تم جلب القسائم بنجاح" },
    status: 200,
  },
  COUPON_ENABLED: {
    code: "COUPON_ENABLED",
    message: {
      en: "Coupon enabled successfully",
      ar: "تم تفعيل القسيمة بنجاح",
    },
    status: 200,
  },
  COUPON_DISABLED: {
    code: "COUPON_DISABLED",
    message: {
      en: "Coupon disabled successfully",
      ar: "تم تعطيل القسيمة بنجاح",
    },
    status: 200,
  },
  COUPON_APPLIED: {
    code: "COUPON_APPLIED",
    message: {
      en: "Coupon applied successfully",
      ar: "تم تطبيق القسيمة بنجاح",
    },
    status: 200,
  },
  COUPON_REMOVED: {
    code: "COUPON_REMOVED",
    message: {
      en: "Coupon removed successfully",
      ar: "تمت إزالة القسيمة بنجاح",
    },
    status: 200,
  },
  REDEMPTIONS_FETCHED: {
    code: "REDEMPTIONS_FETCHED",
    message: {
      en: "Coupon redemptions fetched successfully",
      ar: "تم جلب عمليات استرداد القسائم بنجاح",
    },
    status: 200,
  },
  WALLET_FETCHED: {
    code: "WALLET_FETCHED",
    message: {
      en: "Wallet balance retrieved successfully",
      ar: "تم جلب رصيد المحفظة بنجاح",
    },
    status: 200,
  },
  WITHDRAWAL_REQUESTED: {
    code: "WITHDRAWAL_REQUESTED",
    message: { en: "Withdrawal request submitted", ar: "تم إرسال طلب السحب" },
    status: 201,
  },
  WITHDRAWAL_APPROVED: {
    code: "WITHDRAWAL_APPROVED",
    message: {
      en: "Withdrawal approved successfully",
      ar: "تمت الموافقة على السحب بنجاح",
    },
    status: 200,
  },
  WITHDRAWAL_REJECTED: {
    code: "WITHDRAWAL_REJECTED",
    message: { en: "Withdrawal request rejected", ar: "تم رفض طلب السحب" },
    status: 200,
  },
  WITHDRAWALS_FETCHED: {
    code: "WITHDRAWALS_FETCHED",
    message: {
      en: "All withdrawals retrieved successfully",
      ar: "تم استرجاع جميع عمليات السحب بنجاح",
    },
    status: 200,
  },
  TRANSACTIONS_FETCHED: {
    code: "TRANSACTIONS_FETCHED",
    message: {
      en: "Transactions retrieved successfully",
      ar: "تم جلب المعاملات بنجاح",
    },
    status: 200,
  },
  RIDE_REQUESTED: {
    code: "RIDE_REQUESTED",
    message: {
      en: "Ride has been requested successfully.",
      ar: "تم طلب الرحلة بنجاح",
    },
    status: 200,
  },
  RIDE_ACCEPTED: {
    code: "RIDE_ACCEPTED",
    message: { en: "Ride accepted successfully.", ar: "تم قبول الرحلة بنجاح" },
    status: 200,
  },
  RIDE_STARTED: {
    code: "RIDE_STARTED",
    message: { en: "Ride started successfully.", ar: "تم بدء الرحلة بنجاح" },
    status: 200,
  },
  RIDE_COMPLETED: {
    code: "RIDE_COMPLETED",
    message: {
      en: "Ride completed successfully.",
      ar: "تم إكمال الرحلة بنجاح",
    },
    status: 200,
  },
  RIDE_CANCELLED: {
    code: "RIDE_CANCELLED",
    message: {
      en: "Ride cancelled successfully.",
      ar: "تم إلغاء الرحلة بنجاح",
    },
    status: 200,
  },
  RIDE_FETCHED: {
    code: "RIDE_FETCHED",
    message: { en: "Ride fetched successfully.", ar: "تم جلب الرحلة بنجاح" },
    status: 200,
  },
  ALL_RIDES_FETCHED: {
    code: "ALL_RIDES_FETCHED",
    message: {
      en: "All rides fetched successfully.",
      ar: "تم جلب جميع الرحلات بنجاح",
    },
    status: 200,
  },
  UPCOMING_RIDES_FETCHED: {
    code: "UPCOMING_RIDES_FETCHED",
    message: {
      en: "Upcoming rides fetched successfully.",
      ar: "تم جلب الرحلات القادمة بنجاح",
    },
    status: 200,
  },
  PAST_RIDES_FETCHED: {
    code: "PAST_RIDES_FETCHED",
    message: {
      en: "Past rides fetched successfully.",
      ar: "تم جلب الرحلات السابقة بنجاح",
    },
    status: 200,
  },
  RIDE_STATUS_UPDATED: {
    code: "RIDE_STATUS_UPDATED",
    message: {
      en: "Ride status updated successfully.",
      ar: "تم تحديث حالة الرحلة بنجاح",
    },
    status: 200,
  },
  RIDE_LOCATION_UPDATED: {
    code: "RIDE_LOCATION_UPDATED",
    message: {
      en: "Ride location updated successfully.",
      ar: "تم تحديث موقع الرحلة بنجاح",
    },
    status: 200,
  },
  RIDE_REVIEW_SUBMITTED: {
    code: "RIDE_REVIEW_SUBMITTED",
    message: {
      en: "Ride review submitted successfully.",
      ar: "تم إرسال مراجعة الرحلة بنجاح",
    },
    status: 200,
  },

  FARE_ESTIMATED: {
    code: "FARE_ESTIMATED",
    message: {
      en: "Fare estimated successfully.",
      ar: "تم تقدير الأجرة بنجاح.",
    },
    status: 200,
  },

  PAYMENT_SUCCESSFUL: {
    code: "PAYMENT_SUCCESSFUL",
    message: { en: "Payment successful.", ar: "تم الدفع بنجاح." },
    status: 200,
  },

  DRIVER_ASSIGNED: {
    code: "DRIVER_ASSIGNED",
    message: {
      en: "Driver assigned successfully.",
      ar: "تم تعيين السائق بنجاح.",
    },
    status: 200,
  },

  RIDE_UPDATED: {
    code: "RIDE_UPDATED",
    message: {
      en: "Ride details updated successfully.",
      ar: "تم تحديث تفاصيل الرحلة بنجاح.",
    },
    status: 200,
  },

  RIDE_DELETED: {
    code: "RIDE_DELETED",
    message: { en: "Ride deleted successfully.", ar: "تم حذف الرحلة بنجاح." },
    status: 200,
  },

  RIDE_RESCHEDULED: {
    code: "RIDE_RESCHEDULED",
    message: {
      en: "Ride rescheduled successfully.",
      ar: "تمت إعادة جدولة الرحلة بنجاح.",
    },
    status: 200,
  },

  RIDE_EARNINGS_FETCHED: {
    code: "RIDE_EARNINGS_FETCHED",
    message: {
      en: "Ride earnings fetched successfully.",
      ar: "تم جلب أرباح الرحلة بنجاح.",
    },
    status: 200,
  },

  RIDE_PAYMENT_FETCHED: {
    code: "RIDE_PAYMENT_FETCHED",
    message: {
      en: "Ride payment details fetched successfully.",
      ar: "تم جلب تفاصيل دفع الرحلة بنجاح.",
    },
    status: 200,
  },

  VEHICLE_CATEGORY_CREATED: {
    code: "VEHICLE_CATEGORY_CREATED",
    message: {
      en: "Vehicle category created successfully.",
      ar: "تم إنشاء فئة المركبة بنجاح",
    },
    status: 200,
  },

  VEHICLE_CATEGORY_ENABLED: {
    code: "VEHICLE_CATEGORY_ENABLED",
    message: {
      en: "Vehicle category enabled successfully.",
      ar: "تم تفعيل فئة المركبة بنجاح",
    },
    status: 200,
  },
  NOTIFICATION_DELETED: {
    code: "NOTIFICATION_DELETED",
    message: {
      en: "Notification deleted successfully.",
      ar: "تم حذف الإشعار بنجاح",
    },
    status: 200,
  },
  VEHICLE_CATEGORY_DISABLED: {
    code: "VEHICLE_CATEGORY_DISABLED",
    message: {
      en: "Vehicle category disabled successfully.",
      ar: "تم تعطيل فئة المركبة بنجاح",
    },
    status: 200,
  },
  VEHICLE_CATEGORY_FETCHED: {
    code: "VEHICLE_CATEGORY_FETCHED",
    message: {
      en: "Vehicle category fetched successfully.",
      ar: "تم جلب فئة المركبة بنجاح",
    },
    status: 200,
  },

  RIDE_CREATED: {
    code: "RIDE_CREATED",
    message: { en: "Ride created successfully.", ar: "تم إنشاء الرحلة بنجاح." },
    status: 201,
  },
  RIDE_REQUESTED: {
    code: "RIDE_REQUESTED",
    message: { en: "Ride requested successfully.", ar: "تم طلب الرحلة بنجاح." },
    status: 201,
  },
  RIDE_STATUS_UPDATED: {
    code: "RIDE_STATUS_UPDATED",
    message: {
      en: "Ride status updated successfully.",
      ar: "تم تحديث حالة الرحلة بنجاح.",
    },
    status: 200,
  },
  RIDE_ENDED: {
    code: "RIDE_ENDED",
    message: { en: "Ride ended successfully.", ar: "انتهت الرحلة بنجاح." },
    status: 200,
  },
  RIDE_CANCELED: {
    code: "RIDE_CANCELED",
    message: {
      en: "Ride canceled successfully.",
      ar: "تم إلغاء الرحلة بنجاح.",
    },
    status: 200,
  },
  PASSENGER_ADDED: {
    code: "PASSENGER_ADDED",
    message: {
      en: "Passenger added successfully.",
      ar: "تمت إضافة الراكب بنجاح.",
    },
    status: 201,
  },
  DATA_FETCHED: {
    code: "DATA_FETCHED",
    message: { en: "Data fetched successfully.", ar: "تم جلب البيانات بنجاح." },
    status: 200,
  },
  COMMISSION_FETCH_SUCCESS: {
    code: "COMMISSION_FETCH_SUCCESS",
    message: {
      en: "Commission data fetched successfully.",
      ar: "تم جلب بيانات العمولة بنجاح.",
    },
    status: 201,
  },
  COMMISSION_UPDATED: {
    code: "COMMISSION_UPDATED",
    message: {
      en: "Commission data updated successfully.",
      ar: "تم تحديث بيانات العمولة بنجاح.",
    },
    status: 201,
  },
  EMAIL_SENT: {
    code: "EMAIL_SENT",
    message: {
      en: "Email sent successfully.",
      ar: "تم إرسال البريد الإلكتروني بنجاح.",
    },
    status: 201,
  },
  NOTIFICATIONS_SENT: {
    code: "NOTIFICATIONS_SENT",
    message: {
      en: "Notification sent successfully.",
      ar: "تم إرسال الإشعار بنجاح.",
    },
    status: 201,
  },
  NOTIFICATIONS_EMAIL_FETCH_SUCCESS: {
    code: "NOTIFICATIONS_EMAIL_FETCH_SUCCESS",
    message: {
      en: "Email and notifications fetched successfully.",
      ar: "تم جلب البريد الإلكتروني والإشعارات بنجاح.",
    },
    status: 201,
  },
  COUNT_FETCH_SUCCESS: {
    code: "COUNT_FETCH_SUCCESS",
    message: {
      en: "Count of all dashboard cards fetched successfully.",
      ar: "تم جلب عدد جميع بطاقات لوحة التحكم بنجاح.",
    },
    status: 201,
  },
  MESSAGE_SENT: {
    code: "MESSAGE_SENT",
    message: {
      en: "Message sent successfully.",
      ar: "تم إرسال الرسالة بنجاح.",
    },
    status: 201,
  },
  PAGE_CREATED: {
    code: "PAGE_CREATED",
    message: { en: "Page created successfully.", ar: "تم إنشاء الصفحة بنجاح." },
    status: 201,
  },
  PAGE_UPDATED: {
    code: "PAGE_UPDATED",
    message: { en: "Page updated successfully.", ar: "تم تحديث الصفحة بنجاح." },
    status: 200,
  },
  PAGE_DELETED: {
    code: "PAGE_DELETED",
    message: { en: "Page deleted successfully.", ar: "تم حذف الصفحة بنجاح." },
    status: 200,
  },
  PAGES_FETCHED: {
    code: "PAGES_FETCHED",
    message: { en: "Pages fetched successfully.", ar: "تم جلب الصفحات بنجاح." },
    status: 200,
  },
  PAGE_SLUG_ALREADY_EXIST: {
    code: "PAGE_SLUG_ALREADY_EXIST",
    message: {
      en: "Page slug already exists.",
      ar: "الرابط الثابت للصفحة موجود بالفعل.",
    },
    status: 200,
  },
  FCM_TOKEN_UPDATED: {
    code: "FCM_TOKEN_UPDATED",
    message: {
      en: "FCM token updated successfully.",
      ar: "تم تحديث رمز FCM بنجاح.",
    },
    status: 200,
  },
  BRAND_FETCHED: {
    code: "BRAND_FETCHED",
    message: {
      en: "Brand fetched successfully.",
      ar: "تم جلب العلامة التجارية بنجاح.",
    },
    status: 200,
  },
  BRAND_CREATED: {
    code: "BRAND_CREATED",
    message: {
      en: "Brand created successfully.",
      ar: "تم إنشاء العلامة التجارية بنجاح.",
    },
    status: 201,
  },
  BRAND_UPDATED: {
    code: "BRAND_UPDATED",
    message: {
      en: "Brand updated successfully.",
      ar: "تم تحديث العلامة التجارية بنجاح.",
    },
    status: 200,
  },
  BRAND_DELETED: {
    code: "BRAND_DELETED",
    message: {
      en: "Brand deleted successfully.",
      ar: "تم حذف العلامة التجارية بنجاح.",
    },
    status: 200,
  },
  ROUTE_FETCHED: {
    code: "ROUTE_FETCHED",
    message: {
      en: "Route polyline fetched successfully.",
      ar: "تم جلب مسار الطريق بنجاح.",
    },
    status: 200,
  },
  TRANSLATION_SUCCESS: {
    code: "TRANSLATION_SUCCESS",
    message: {
      en: "Translation success",
      ar: "تمت الترجمة بنجاح",
    },
    status: 200,
  },
  NOTIFICATION_READ_SUCCESS: {
    code: "NOTIFICATION_READ_SUCCESS",
    message: {
      en: "Notification read successfully",
      ar: "تمت قراءة الإشعار بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPE_DELETED: {
    code: "VEHICLE_TYPE_DELETED",
    message: {
      en: "Vehicle type has been successfully deleted.",
      ar: "تم حذف نوع المركبة بنجاح.",
    },
    status: 200,
  },
  RIDE_SUMMARY_FETCHED: {
    code: "RIDE_SUMMARY_FETCHED",
    message: {
      en: "Ride summary fetched successfully",
      ar: "تم جلب ملخص الرحلة بنجاح",
    },
    status: 200,
  },
  DRIVER_ACCEPTING_RIDES: {
    code: "DRIVER_ACCEPTING_RIDES",
    message: {
      en: "Driver is now accepting rides",
      ar: "السائق يقبل الرحلات الآن",
    },
    status: 200,
  },

  DRIVER_STOP_ACCEPTING_RIDES: {
    code: "DRIVER_STOP_ACCEPTING_RIDES",
    message: {
      en: "Driver is now stop accepting rides",
      ar: "السائق توقف عن قبول الرحلات الآن",
    },
    status: 200,
  },
  APP_LANGUAGE_UPDATED: {
    code: "APP_LANGUAGE_UPDATED",
    message: { en: "App language updated", ar: "تم تحديث لغة التطبيق" },
    status: 200,
  },
  NOTIFICATIONS_FETCHED: {
    code: "NOTIFICATIONS_FETCHED",
    message: {
      en: "Notifications fetched successfully",
      ar: "تم جلب الإشعارات بنجاح",
    },
    status: 200,
  },
  DASHBOARD_COUNTS_FETCHED: {
    code: "DASHBOARD_COUNTS_FETCHED",
    message: {
      en: "Dashboard counts fetched successfully",
      ar: "تم جلب بيانات لوحة التحكم بنجاح",
    },
    status: 200,
  },
  DRIVER_STARTED_ACCEPTING_RIDES: {
    code: "DRIVER_STARTED_ACCEPTING_RIDES",
    message: {
      en: "Driver is now accepting rides",
      ar: "السائق يقبل الآن الرحلات",
    },
    status: 200,
  },

  DRIVER_STOPPED_ACCEPTING_RIDES: {
    code: "DRIVER_STOPPED_ACCEPTING_RIDES",
    message: {
      en: "Driver has stopped accepting rides",
      ar: "توقف السائق عن قبول الرحلات",
    },
    status: 200,
  },
  RATING_DONE: {
    code: "RATING_DONE",
    message: {
      en: "Rating submitted successfully",
      ar: "تم إرسال التقييم بنجاح",
    },
    status: 200,
  },

  DRIVER_SESSION_FETCHED: {
    code: "DRIVER_SESSION_FETCHED",
    message: {
      en: "Driver session fetched successfully",
      ar: "تم جلب جلسة السائق بنجاح",
    },
    status: 200,
  },
  PAYMENT_METHOD_CHANGED: {
    code: "PAYMENT_METHOD_CHANGED",
    message: {
      en: "Payment method changed successfully",
      ar: "تم تغيير طريقة الدفع بنجاح",
    },
    status: 200,
  },

  MESSAGE_SENT: {
    code: "MESSAGE_SENT",
    message: { en: "Message sent successfully", ar: "تم إرسال الرسالة بنجاح" },
    status: 200,
  },

  RIDES_EXPIRED: {
    code: "RIDES_EXPIRED",
    message: {
      en: "Rides expired successfully",
      ar: "انتهت صلاحية الرحلات بنجاح",
    },
    status: 200,
  },
  RIDE_FARE_PAID: {
    code: "RIDE_FARE_PAID",
    message: {
      en: "Ride fare paid successfully",
      ar: "تم دفع أجرة الرحلة بنجاح",
    },
    status: 200,
  },
  LIVE_TRACKING: {
    code: "LIVE_TRACKING",
    message: {
      en: "Live tracking fetched successfully",
      ar: "تم جلب التتبع المباشر بنجاح",
    },
    status: 200,
  },
  DRIVER_PLAN_CREATED: {
    code: "DRIVER_PLAN_CREATED",
    message: {
      en: "Driver plan created successfully",
      ar: "تم إنشاء خطة السائق بنجاح",
    },
    status: 201,
  },

  DRIVER_PLAN_FETCHED: {
    code: "DRIVER_PLAN_FETCHED",
    message: {
      en: "Driver plan(s) fetched successfully",
      ar: "تم جلب خطة/خطط السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_UPDATED: {
    code: "DRIVER_PLAN_UPDATED",
    message: {
      en: "Driver plan updated successfully",
      ar: "تم تحديث خطة السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_DELETED: {
    code: "DRIVER_PLAN_DELETED",
    message: {
      en: "Driver plan deleted successfully",
      ar: "تم حذف خطة السائق بنجاح",
    },
    status: 200,
  },
  DRIVER_ACTIVE_PLAN_FETCHED: {
    code: "DRIVER_ACTIVE_PLAN_FETCHED",
    message: {
      en: "Active driver plan fetched successfully",
      ar: "تم جلب خطة السائق النشطة بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_HISTORY_FETCHED: {
    code: "DRIVER_PLAN_HISTORY_FETCHED",
    message: {
      en: "Driver plan purchase history fetched successfully",
      ar: "تم جلب سجل شراء خطط السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_USAGE_UPDATED: {
    code: "DRIVER_PLAN_USAGE_UPDATED",
    message: {
      en: "Driver plan usage updated successfully",
      ar: "تم تحديث استخدام خطة السائق بنجاح",
    },
    status: 200,
  },
  DRIVER_PAYMENTS_FETCHED: {
    code: "DRIVER_PAYMENTS_FETCHED",
    message: {
      en: "Driver payments fetched successfully",
      ar: "تم جلب مدفوعات السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_FETCHED: {
    code: "DRIVER_PLAN_FETCHED",
    message: {
      en: "Driver plan(s) fetched successfully",
      ar: "تم جلب خطة السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_UPDATED: {
    code: "DRIVER_PLAN_UPDATED",
    message: {
      en: "Driver plan updated successfully",
      ar: "تم تحديث خطة السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_DELETED: {
    code: "DRIVER_PLAN_DELETED",
    message: {
      en: "Driver plan deleted successfully",
      ar: "تم حذف خطة السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_PURCHASED: {
    code: "DRIVER_PLAN_PURCHASED",
    message: {
      en: "Driver plan purchased successfully",
      ar: "تم شراء خطة السائق بنجاح",
    },
    status: 201,
  },

  DRIVER_ACTIVE_PLAN_FETCHED: {
    code: "DRIVER_ACTIVE_PLAN_FETCHED",
    message: {
      en: "Active driver plan fetched successfully",
      ar: "تم جلب خطة السائق النشطة بنجاح",
    },
    status: 200,
  },

  DRIVER_PLAN_PURCHASES_FETCHED: {
    code: "DRIVER_PLAN_PURCHASES_FETCHED",
    message: {
      en: "Driver plan purchases fetched successfully",
      ar: "تم جلب خطط السائق بنجاح",
    },
    status: 200,
  },

  DRIVER_PAYMENTS_FETCHED: {
    code: "DRIVER_PAYMENTS_FETCHED",
    message: {
      en: "Driver payments fetched successfully",
      ar: "تم جلب مدفوعات السائق بنجاح",
    },
    status: 200,
  },
  APP_LANGUAGE_UPDATED: {
    code: "APP_LANGUAGE_UPDATED",
    message: { en: "App language updated", ar: "تم تحديث لغة التطبيق" },
    status: 200,
  },
  NOTIFICATIONS_FETCHED: {
    code: "NOTIFICATIONS_FETCHED",
    message: {
      en: "Notifications fetched successfully",
      ar: "تم جلب الإشعارات بنجاح",
    },
    status: 200,
  },
  DASHBOARD_COUNTS_FETCHED: {
    code: "DASHBOARD_COUNTS_FETCHED",
    message: {
      en: "Dashboard counts fetched successfully",
      ar: "تم جلب بيانات لوحة التحكم بنجاح",
    },
    status: 200,
  },

  RIDE_MANUAL_ESTIMATE: {
    code: "MANUAL_RIDE_ESTIMATE",
    message: {
      en: "Manual ride estimate fetched successfully",
      ar: "تم جلب تقدير الرحلة اليدوي بنجاح",
    },
    status: 200,
  },
  //   SUBSCRIPTION_PLAN_CREATED: {
  //     code: "SUBSCRIPTION_PLAN_CREATED",
  //     message: {
  //       en: "Subscription plan created successfully.",
  //       ar: "تم إنشاء خطة الاشتراك بنجاح."
  //     },
  //     status: 201
  //   },

  //   SUBSCRIPTION_PLAN_UPDATED: {
  //     code: "SUBSCRIPTION_PLAN_UPDATED",
  //     message: {
  //       en: "Subscription plan updated successfully.",
  //       ar: "تم تحديث خطة الاشتراك بنجاح."
  //     },
  //     status: 200
  //   },

  //   SUBSCRIPTION_PLAN_DELETED: {
  //     code: "SUBSCRIPTION_PLAN_DELETED",
  //     message: {
  //       en: "Subscription plan deleted successfully.",
  //       ar: "تم حذف خطة الاشتراك بنجاح."
  //     },
  //     status: 200
  //   },

  //   SUBSCRIPTION_PLAN_FETCHED: {
  //     code: "SUBSCRIPTION_PLAN_FETCHED",
  //     message: {
  //       en: "Subscription plan fetched successfully.",
  //       ar: "تم جلب خطة الاشتراك بنجاح."
  //     },
  //     status: 200
  //   },

  //   SUBSCRIPTION_PLANS_FETCHED: {
  //     code: "SUBSCRIPTION_PLANS_FETCHED",
  //     message: {
  //       en: "Subscription plans fetched successfully.",
  //       ar: "تم جلب خطط الاشتراك بنجاح."
  //     },
  //     status: 200
  //   },

  //   SUBSCRIPTION_PURCHASES_FETCHED: {
  //     code: "SUBSCRIPTION_PURCHASES_FETCHED",
  //     message: {
  //       en: "Subscription purchases fetched successfully.",
  //       ar: "تم جلب عمليات شراء الاشتراك بنجاح."
  //     },
  //     status: 200
  //   },

  //   SUBSCRIPTION_NOT_ACTIVE: {
  //   code: "SUBSCRIPTION_NOT_ACTIVE",
  //   message: {
  //     en: "Subscription is not active.",
  //     ar: "الاشتراك غير نشط."
  //   },
  //   status: 400
  // },

  TOPUP_PLAN_CREATED: {
    code: "TOPUP_PLAN_CREATED",
    message: {
      en: "Top-up plan created successfully.",
      ar: "تم إنشاء خطة التعبئة بنجاح.",
    },
    status: 201,
  },

  TOPUP_PLAN_UPDATED: {
    code: "TOPUP_PLAN_UPDATED",
    message: {
      en: "Top-up plan updated successfully.",
      ar: "تم تحديث خطة التعبئة بنجاح.",
    },
    status: 200,
  },

  TOPUP_PLAN_DELETED: {
    code: "TOPUP_PLAN_DELETED",
    message: {
      en: "Top-up plan deleted successfully.",
      ar: "تم حذف خطة التعبئة بنجاح.",
    },
    status: 200,
  },

  TOPUP_PLAN_FETCHED: {
    code: "TOPUP_PLAN_FETCHED",
    message: {
      en: "Top-up plan fetched successfully.",
      ar: "تم جلب خطة التعبئة بنجاح.",
    },
    status: 200,
  },
  PLAN_PURCHASED: {
    code: "PLAN_PURCHASED",
    message: {
      en: "Plan purchased successfully.",
      ar: "تم شراء الخطة بنجاح.",
    },
    status: 200,
  },
  USER_LAST_PLAN_FETCHED: {
    code: "USER_LAST_PLAN_FETCHED",
    message: {
      en: "Last subscription and top-up fetched successfully.",
      ar: "تم جلب آخر اشتراك وأحدث خطة تعبئة بنجاح.",
    },
    status: 200,
  },

  TOPUP_PURCHASES_FETCHED: {
    code: "TOPUP_PURCHASES_FETCHED",
    message: {
      en: "Top-up purchases fetched successfully.",
      ar: "تم جلب عمليات شراء التعبئة بنجاح.",
    },
    status: 200,
  },
  DAILY_PURCHASES_ANALYTICS_FETCHED: {
    code: "DAILY_PURCHASES_ANALYTICS_FETCHED",
    message: {
      en: "Daily purchases analytics fetched successfully.",
      ar: "تم جلب تحليلات عمليات الشراء اليومية بنجاح.",
    },
    status: 200,
  },
  KPI_SUMMARY_FETCHED: {
    code: "KPI_SUMMARY_FETCHED",
    message: {
      en: "Activation fee and top-up KPI summary fetched successfully.",
      ar: "تم جلب ملخص مؤشرات الاشتراك والتعبئة بنجاح.",
    },
    status: 200,
  },

  ALL_REVIEWS_FETCHED: {
    code: "ALL_REVIEWS_FETCHED",
    message: {
      en: "All reviews fetched successfully.",
      ar: "تم جلب جميع المراجعات بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_PLAN_CREATED: {
    code: "SUBSCRIPTION_PLAN_CREATED",
    message: {
      en: "Activation fee plan created successfully.",
      ar: "تم إنشاء خطة رسوم التفعيل بنجاح.",
    },
    status: 201,
  },

  SUBSCRIPTION_PLAN_UPDATED: {
    code: "SUBSCRIPTION_PLAN_UPDATED",
    message: {
      en: "Activation fee plan updated successfully.",
      ar: "تم تحديث خطة رسوم التفعيل بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_PLAN_DELETED: {
    code: "SUBSCRIPTION_PLAN_DELETED",
    message: {
      en: "Activation fee plan deleted successfully.",
      ar: "تم حذف خطة رسوم التفعيل بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_PLAN_FETCHED: {
    code: "SUBSCRIPTION_PLAN_FETCHED",
    message: {
      en: "Activation fee plan fetched successfully.",
      ar: "تم جلب خطة رسوم التفعيل بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_PLANS_FETCHED: {
    code: "SUBSCRIPTION_PLANS_FETCHED",
    message: {
      en: "Activation fee plans fetched successfully.",
      ar: "تم جلب خطط رسوم التفعيل بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_PURCHASES_FETCHED: {
    code: "SUBSCRIPTION_PURCHASES_FETCHED",
    message: {
      en: "Activation fee purchases fetched successfully.",
      ar: "تم جلب عمليات شراء رسوم التفعيل بنجاح.",
    },
    status: 200,
  },

  SUBSCRIPTION_NOT_ACTIVE: {
    code: "SUBSCRIPTION_NOT_ACTIVE",
    message: {
      en: "Activation fee is not active.",
      ar: "رسوم التفعيل غير نشطة.",
    },
    status: 400,
  },
  // ==================== COLORS ====================
  COLOR_CREATED: {
    code: "COLOR_CREATED",
    message: {
      en: "Color created successfully.",
      ar: "تم إنشاء اللون بنجاح",
    },
    status: 201,
  },

  COLOR_UPDATED: {
    code: "COLOR_UPDATED",
    message: {
      en: "Color updated successfully.",
      ar: "تم تعديل اللون بنجاح",
    },
    status: 200,
  },

  COLOR_DELETED: {
    code: "COLOR_DELETED",
    message: {
      en: "Color deleted successfully.",
      ar: "تم حذف اللون بنجاح",
    },
    status: 200,
  },

  // ==================== MODELS ====================
  MODEL_CREATED: {
    code: "MODEL_CREATED",
    message: {
      en: "Vehicle model created successfully.",
      ar: "تم إنشاء طراز المركبة بنجاح",
    },
    status: 201,
  },

  MODEL_UPDATED: {
    code: "MODEL_UPDATED",
    message: {
      en: "Vehicle model updated successfully.",
      ar: "تم تعديل طراز المركبة بنجاح",
    },
    status: 200,
  },

  MODEL_DELETED: {
    code: "MODEL_DELETED",
    message: {
      en: "Vehicle model deleted successfully.",
      ar: "تم حذف طراز المركبة بنجاح",
    },
    status: 200,
  },

  DATA_FETCHED: {
    code: "DATA_FETCHED",
    message: {
      en: "Data fetched successfully.",
      ar: "تم جلب البيانات بنجاح",
    },
    status: 200,
  },
  ZONE_CREATED: {
    code: "ZONE_CREATED",
    message: {
      en: "Zone created successfully.",
      ar: "تم إنشاء المنطقة بنجاح",
    },
    status: 201,
  },

  ZONE_LIST_FETCHED: {
    code: "ZONE_LIST_FETCHED",
    message: {
      en: "Zones fetched successfully.",
      ar: "تم جلب المناطق بنجاح",
    },
    status: 200,
  },

  ZONE_FETCHED: {
    code: "ZONE_FETCHED",
    message: {
      en: "Zone fetched successfully.",
      ar: "تم جلب المنطقة بنجاح",
    },
    status: 200,
  },

  ZONE_UPDATED: {
    code: "ZONE_UPDATED",
    message: {
      en: "Zone updated successfully.",
      ar: "تم تحديث المنطقة بنجاح",
    },
    status: 200,
  },

  ZONE_DELETED: {
    code: "ZONE_DELETED",
    message: {
      en: "Zone deleted successfully.",
      ar: "تم حذف المنطقة بنجاح",
    },
    status: 200,
  },

  WASL_SUBMISSION_IN_PROGRESS: {
    code: "WASL_SUBMISSION_IN_PROGRESS",
    message: {
      en: "WASL verification is in progress.",
      ar: "جاري التحقق من البيانات في نظام وصل",
    },
    status: 200,
  },

  CARD_CREATE: {
    code: "CARD_SAVED",
    message: { en: "Card created successfully", ar: "تم إنشاء البطاقة بنجاح" },
    status: 201,
  },

  CARD_DATA_FETCHED: {
    code: "CARD_DATA_FETCHED",
    message: {
      en: "Card list fetched successfully",
      ar: "تم جلب قائمة البطاقات بنجاح",
    },
    status: 200,
  },

  CARD_DELETED: {
    code: "CARD_DELETED",
    message: {
      en: "Card deleted successfully",
      ar: "تم حذف بيانات البطاقة بنجاح",
    },
    status: 200,
  },

  GIFT_CARD: {
    code: "GIFT_CARD",
    message: {
      en: "Gift rides sent successfully",
      ar: "تم إرسال الرحلات المجانية بنجاح",
    },
    status: 201,
  },

  ORDERS_LIST_FETCHED: {
    code: "ORDERS_LIST_FETCHED",
    message: {
      en: "Orders fetched successfully.",
      ar: "تم جلب الطلبات بنجاح",
    },
    status: 200,
  },

  MENU_CATEGORY_LIST_FETCHED: {
    code: "MENU_CATEGORY_LIST_FETCHED",
    message: {
      en: "Menu fetched successfully.",
      ar: "تم جلب القائمة بنجاح",
    },
    status: 200,
  },

  RESTAURANT_CATEGORY_CREATED: {
    code: "RESTAURANT_CATEGORY_CREATED",
    message: {
      en: "Category created successfully.",
      ar: "تم إنشاء الفئة بنجاح",
    },
    status: 201,
  },

  RESTAURANT_CATEGORY_ALREADY_EXISTS: {
    code: "RESTAURANT_CATEGORY_ALREADY_EXISTS",
    message: {
      en: "Category already exist.",
      ar: "الفئة موجودة بالفعل",
    },
    status: 201,
  },

  RESTAURANT_MENU_CREATED: {
    code: "RESTAURANT_MENU_CREATED",
    message: {
      en: "Item has been added to menu.",
      ar: "تم إضافة العنصر إلى القائمة",
    },
    status: 201,
  },

  RESTAURANT_ADDED: {
    code: "RESTAURANT_ADDED",
    message: {
      en: "Resturant details added successfully.",
      ar: "تم إضافة تفاصيل المطعم بنجاح",
    },
    status: 201,
  },

  DASHBOARD_STATS_FETCHED: {
    code: "DASHBOARD_STATS_FETCHED",
    message: {
      en: "Dashboard fetched successfully.",
      ar: "تم جلب لوحة التحكم بنجاح",
    },
    status: 200,
  },

  RESTAURANT_UPDATED: {
    code: "RESTAURANT_UPDATED",
    message: {
      en: "Resturant details updated successfully.",
      ar: "تم تحديث بيانات المطعم بنجاح",
    },
    status: 201,
  },

  VEHICLE_CATEGORY_UPDATED: {
    code: "VEHICLE_CATEGORY_UPDATED",
    message: {
      en: "Vehicle category updated successfully.",
      ar: "تم تحديث فئة المركبة بنجاح",
    },
    status: 200,
  },

  RESTAURAN_CATEGORY_UPDATED: {
    code: "RESTAURAN_CATEGORY_UPDATED",
    message: {
      en: "Category updated successfully.",
      ar: "تم تحديث الفئة بنجاح",
    },
    status: 200,
  },
  VEHICLE_CATEGORY_DELETED: {
    code: "VEHICLE_CATEGORY_DELETED",
    message: {
      en: "Vehicle category deleted successfully.",
      ar: "تم حذف فئة المركبة بنجاح",
    },
    status: 200,
  },

  RESTAURANT_CATEGORY_DELETED: {
    code: "RESTAURANT_CATEGORY_DELETED",
    message: {
      en: "Category deleted successfully.",
      ar: "تم حذف الفئة بنجاح",
    },
    status: 200,
  },
  RESTAURANT_DELETED: {
    code: "RESTAURANT_DELETED",
    message: {
      en: "Restaurant deleted successfully.",
      ar: "تم حذف المطعم بنجاح",
    },
    status: 200,
  },

  VEHICLE_CATEGORY_LIST: {
    code: "VEHICLE_CATEGORY_LIST",
    message: {
      en: "Vehicle category list fetched successfully.",
      ar: "تم جلب قائمة فئات المركبات بنجاح",
    },
    status: 200,
  },
  VEHICLE_TYPES_FETCHED: {
    code: "VEHICLE_TYPES_FETCHED",
    message: {
      en: "Vehicle types fetched successfully.",
      ar: "تم جلب أنواع المركبات بنجاح",
    },
    status: 200,
  },
  RIDE_CREATED: {
    code: "RIDE_CREATED",
    message: { en: "Ride created successfully.", ar: "تم إنشاء الرحلة بنجاح." },
    status: 201,
  },
  RIDE_REQUESTED: {
    code: "RIDE_REQUESTED",
    message: { en: "Ride requested successfully.", ar: "تم طلب الرحلة بنجاح." },
    status: 201,
  },

  RIDE_ARRIVING: {
    code: "RIDE_ARRIVING",
    message: {
      en: "Driver is arriving at the pickup point.",
      ar: "السائق في طريقه إلى نقطة الالتقاء.",
    },
    status: 200,
  },

  ATTRIBUTES_FETCHED: {
    code: "ATTRIBUTES_FETCHED",
    message: {
      en: "Attributes fetched successfully.",
      ar: "تم جلب لوحة التحكم بنجاح",
    },
    status: 200,
  },
};
