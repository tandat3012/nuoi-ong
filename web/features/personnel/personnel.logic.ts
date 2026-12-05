export function canManagePersonnel(roles: readonly string[]) {
  return roles.some((role) => role === "ADMIN" || role === "FARM_OWNER");
}

export function canEditMember(
  actorRoles: readonly string[],
  targetRoles: readonly string[],
) {
  return (
    canManagePersonnel(actorRoles) &&
    (actorRoles.includes("ADMIN") ||
      !targetRoles.some((role) => role === "ADMIN" || role === "FARM_OWNER"))
  );
}

const credentialMessages: Record<string, string> = {
  form_password_length_too_short:
    "Mật khẩu quá ngắn so với chính sách tài khoản. Hãy dùng mật khẩu dài hơn.",
  form_password_length_too_long:
    "Mật khẩu quá dài. Hãy dùng mật khẩu ngắn hơn.",
  form_password_size_in_bytes_exceeded:
    "Mật khẩu vượt giới hạn dung lượng ký tự. Hãy rút ngắn, nhất là khi dùng ký tự Unicode hoặc emoji.",
  form_password_no_lowercase: "Mật khẩu cần có ít nhất một chữ thường (a–z).",
  form_password_no_uppercase: "Mật khẩu cần có ít nhất một chữ hoa (A–Z).",
  form_password_no_number: "Mật khẩu cần có ít nhất một chữ số (0–9).",
  form_password_no_special_char:
    "Mật khẩu cần có ít nhất một ký tự đặc biệt được chấp nhận, ví dụ ! hoặc @.",
  form_password_not_strong_enough:
    "Mật khẩu chưa đủ mạnh. Hãy dùng mật khẩu dài hơn và tránh các chuỗi dễ đoán.",
  form_password_pwned:
    "Mật khẩu này đã xuất hiện trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác.",
  form_password_compromised:
    "Mật khẩu này có nguy cơ bị lộ. Hãy chọn mật khẩu khác.",
  form_password_matches_identifier:
    "Mật khẩu không được trùng với email, số điện thoại hoặc tên đăng nhập.",
  form_password_incorrect: "Mật khẩu hiện tại không đúng. Vui lòng nhập lại.",
  form_password_or_identifier_incorrect:
    "Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.",
  form_password_validation_failed:
    "Không xác minh được mật khẩu. Vui lòng kiểm tra lại mật khẩu đã nhập.",
  form_new_password_matches_current:
    "Mật khẩu mới phải khác mật khẩu hiện tại.",
  form_param_format_invalid:
    "Thông tin tài khoản sai định dạng. Kiểm tra email và các trường đã nhập.",
  form_param_value_invalid:
    "Có thông tin tài khoản không hợp lệ. Kiểm tra email và các trường đã nhập.",
  form_param_nil:
    "Thiếu thông tin tài khoản bắt buộc. Vui lòng điền đủ các trường.",
  form_email_address_blocked:
    "Email này bị chặn bởi chính sách đăng ký. Hãy dùng email khác hoặc liên hệ quản trị viên.",
  form_identifier_not_found:
    "Không tìm thấy tài khoản với thông tin đăng nhập này.",
  not_allowed_access:
    "Email hoặc tên miền này không được phép đăng ký. Vui lòng liên hệ quản trị viên.",
};

const fieldMessages: Record<string, string> = {
  email: "Email đăng nhập phải đúng định dạng và không quá 255 ký tự.",
  fullName: "Họ và tên không được để trống và không quá 255 ký tự.",
  initialPassword: "Mật khẩu ban đầu phải có từ 8 đến 1024 ký tự.",
  currentPassword: "Vui lòng nhập mật khẩu hiện tại (tối đa 1024 ký tự).",
  newPassword: "Mật khẩu mới phải có từ 8 đến 1024 ký tự.",
  phone: "Điện thoại phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.",
  employeeCode: "Mã nhân viên không được dài quá 50 ký tự.",
  jobTitle: "Chức danh công việc không được dài quá 100 ký tự.",
  note: "Ghi chú không được dài quá 4000 ký tự.",
  roleCodes:
    "Quyền trong trại: chọn từ 1 đến 3 quyền hợp lệ, không trùng nhau.",
  warehouseIds: "Nơi làm việc: chọn tối đa 100 kho hợp lệ, không trùng nhau.",
};

export const VN_PHONE_REGEX = /^0[35789][0-9]{8}$/;

export function validateWorkProfileFields(profile: {
  employeeCode: string | null;
  jobTitle: string | null;
  phone: string | null;
  note: string | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const phone = profile.phone?.trim() ?? "";
  if (phone && !VN_PHONE_REGEX.test(phone)) {
    errors.phone = fieldMessages.phone;
  }
  if ((profile.employeeCode?.trim().length ?? 0) > 50) {
    errors.employeeCode = fieldMessages.employeeCode;
  }
  if ((profile.jobTitle?.trim().length ?? 0) > 100) {
    errors.jobTitle = fieldMessages.jobTitle;
  }
  if ((profile.note?.trim().length ?? 0) > 4000) {
    errors.note = fieldMessages.note;
  }
  return errors;
}

export function personnelError(error: unknown): {
  code: string | undefined;
  message: string;
  editable: boolean;
  fieldErrors: Record<string, string>;
} {
  const failure = error as {
    status?: number;
    details?: {
      code?: string;
      reason?: string;
      field?: string;
      editable?: boolean;
      message?: unknown;
    };
  } | null;
  const code = failure?.details?.code;
  const reason = failure?.details?.reason;
  const editable = failure?.details?.editable === true;
  const fieldErrors: Record<string, string> = {};
  if (failure?.status === 400 && Array.isArray(failure.details?.message)) {
    for (const message of failure.details.message) {
      const field = typeof message === "string" ? message.split(" ")[0] : "";
      if (Object.hasOwn(fieldMessages, field))
        fieldErrors[field] = fieldMessages[field];
    }
    if (Object.keys(fieldErrors).length) {
      return {
        code,
        message: Object.values(fieldErrors).join(" "),
        editable: true,
        fieldErrors,
      };
    }
  }
  if (
    code === "INVALID_CREDENTIALS" &&
    reason &&
    Object.hasOwn(credentialMessages, reason)
  ) {
    const field =
      failure?.details?.field ??
      (reason.startsWith("form_password_") ||
      reason === "form_new_password_matches_current"
        ? "initialPassword"
        : [
              "form_email_address_blocked",
              "form_identifier_not_found",
              "not_allowed_access",
            ].includes(reason)
          ? "email"
          : undefined);
    const message =
      field &&
      Object.hasOwn(fieldMessages, field) &&
      !reason.startsWith("form_password_") &&
      !reason.startsWith("form_new_password_")
        ? `${field === "email" ? "Email đăng nhập" : field === "fullName" ? "Họ và tên" : "Mật khẩu"}: ${credentialMessages[reason]}`
        : credentialMessages[reason];
    if (field && Object.hasOwn(fieldMessages, field))
      fieldErrors[field] = message;
    return { code, message, editable, fieldErrors };
  }
  const messages: Record<string, string> = {
    ACCOUNT_ALREADY_EXISTS:
      "Email đã có tài khoản. Hãy xác nhận thêm tài khoản có sẵn, không tạo lại mật khẩu.",
    MEMBER_ALREADY_EXISTS: "Người này đã là thành viên của trại.",
    MEMBER_INACTIVE:
      "Thành viên đã ngừng hoạt động. Hãy tìm và kích hoạt lại hồ sơ cũ.",
    ACCOUNT_NOT_FOUND: "Không tìm thấy tài khoản với email chính xác này.",
    ACCOUNT_INACTIVE:
      "Tài khoản đã bị khóa. Chủ trại không thể mở khóa tài khoản dùng chung.",
    LAST_FARM_OWNER: "Trại phải còn ít nhất một chủ trại đang hoạt động.",
    EMPLOYEE_CODE_EXISTS: "Mã nhân viên đã tồn tại trong trại.",
    PERSONNEL_CONFLICT:
      "Mã nhân viên hoặc tư cách thành viên đã tồn tại. Hãy tải lại hồ sơ.",
    INVALID_CREDENTIALS:
      "Dịch vụ tài khoản từ chối dữ liệu nhưng chưa chỉ rõ trường bị sai. Vui lòng kiểm tra lại thông tin tài khoản.",
    PASSWORD_UNCHANGED: "Hãy chọn mật khẩu mới khác mật khẩu hiện tại.",
    INVALID_WORKPLACE: "Chỉ chọn kho đang hoạt động trong trại này.",
    REQUEST_ID_CONFLICT:
      "Yêu cầu này có nội dung khác lần gửi trước. Liên hệ quản trị viên với mã yêu cầu.",
    IDENTITY_CONFLICT:
      "Cần quản trị viên kiểm tra tài khoản với mã yêu cầu này.",
    PASSWORD_CHANGE_REQUIRED:
      "Bạn cần đổi mật khẩu ban đầu trước khi tiếp tục.",
    ACCOUNT_PROVISION_RETRY:
      "Tài khoản chưa sẵn sàng đăng nhập. Dùng cùng mã yêu cầu để thử lại.",
    IDENTITY_UNAVAILABLE:
      "Dịch vụ tài khoản đang không khả dụng. Vui lòng chờ rồi thử lại.",
    PERSONNEL_FORBIDDEN: "Bạn không có quyền quản lý nhân sự tại trại này.",
    TARGET_ROLE_PROTECTED:
      "Bạn không được thay đổi hồ sơ hoặc quyền của chủ trại/quản trị viên này.",
    SELF_CHANGE_FORBIDDEN:
      "Bạn không được tự thay đổi quyền hoặc trạng thái của chính mình.",
    ROLE_NOT_ASSIGNABLE:
      "Bạn không được cấp quyền đã chọn. Hãy chọn quyền trong phạm vi được phép.",
    MEMBER_NOT_FOUND: "Không tìm thấy nhân sự trong trại đang chọn.",
    ACCOUNT_CONFLICT:
      "Thông tin tài khoản và hồ sơ nhân sự không khớp. Liên hệ quản trị viên để kiểm tra.",
    STATUS_UNCHANGED: "Nhân sự đã ở trạng thái này. Không cần cập nhật lại.",
  };
  const codeFields: Record<string, string> = {
    ACCOUNT_ALREADY_EXISTS: "email",
    ACCOUNT_NOT_FOUND: "email",
    EMPLOYEE_CODE_EXISTS: "employeeCode",
    INVALID_WORKPLACE: "warehouseIds",
    ROLE_NOT_ASSIGNABLE: "roleCodes",
  };
  if (code && Object.hasOwn(codeFields, code))
    fieldErrors[codeFields[code]] = messages[code];
  // Never render transport messages/objects: they can contain credential request data.
  return {
    code,
    editable,
    fieldErrors,
    message:
      code && typeof messages[code] === "string"
        ? messages[code]
        : failure?.status === 0
          ? "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại cùng yêu cầu."
          : failure?.status === 401
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
            : failure?.status === 429
              ? "Quá nhiều lần thử. Vui lòng chờ một phút."
              : failure?.status === 403
                ? "Bạn không còn đủ quyền. Hãy tải lại thông tin trại."
                : failure?.status === 404
                  ? "Không tìm thấy hồ sơ trong trại đang chọn."
                  : failure?.status === 400
                    ? "Kiểm tra các trường nhập và quyền, kho được chọn."
                    : "Chưa xác nhận được kết quả. Vui lòng thử lại hoặc tải lại thông tin.",
  };
}
