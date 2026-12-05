import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  canEditMember,
  canManagePersonnel,
  personnelError,
  validateWorkProfileFields,
} from "./personnel.logic.ts";

test("rejected input identifies fields and permits correction; uncertain creation stays locked", () => {
  const invalid = personnelError({
    status: 400,
    details: {
      message: [
        "email must be an email",
        "phone phải gồm 10 chữ số",
        "initialPassword must be longer than or equal to 8 characters",
      ],
    },
  });
  assert.equal(invalid.editable, true);
  assert.match(invalid.fieldErrors.email, /Email/);
  assert.match(invalid.fieldErrors.phone, /10 chữ số/);
  assert.match(invalid.fieldErrors.initialPassword, /8/);
  const rejected = personnelError({
    status: 400,
    details: {
      code: "INVALID_CREDENTIALS",
      reason: "form_param_format_invalid",
      field: "email",
      editable: true,
    },
  });
  assert.equal(rejected.editable, true);
  assert.match(rejected.fieldErrors.email, /Email đăng nhập/);
  for (const failure of [
    { status: 0 },
    { status: 503 },
    { status: 400, details: { code: "INVALID_CREDENTIALS" } },
  ]) {
    assert.equal(personnelError(failure).editable, false);
  }
});

test("personnel permissions preserve the farm role matrix", () => {
  for (const role of ["ADMIN", "FARM_OWNER", "EMPLOYEE", "GUEST"]) {
    assert.equal(
      canManagePersonnel([role]),
      ["ADMIN", "FARM_OWNER"].includes(role),
    );
    assert.equal(canEditMember([role], ["FARM_OWNER"]), role === "ADMIN");
    assert.equal(
      canEditMember([role], ["EMPLOYEE"]),
      ["ADMIN", "FARM_OWNER"].includes(role),
    );
  }
});

test("every allowed Clerk reason has a specific safe Vietnamese message and remains retryable", () => {
  const backend = readFileSync(
    new URL(
      "../../../api/src/modules/auth/clerk/clerk-errors.ts",
      import.meta.url,
    ),
    "utf8",
  );
  const reasons = [...backend.split("]);")[0].matchAll(/'([a-z_]+)',/g)].map(
    (match) => match[1],
  );
  const fallback = personnelError({
    details: { code: "INVALID_CREDENTIALS" },
  }).message;
  assert.equal(reasons.length, 21);
  for (const reason of reasons) {
    const result = personnelError({
      status: 400,
      details: {
        code: "INVALID_CREDENTIALS",
        reason,
        message: "private password",
      },
    });
    assert.equal(result.code, "INVALID_CREDENTIALS");
    assert.notEqual(result.message, fallback, reason);
    assert.doesNotMatch(result.message, /private password/);
  }
  assert.match(
    personnelError({
      details: {
        code: "INVALID_CREDENTIALS",
        reason: "form_password_no_lowercase",
      },
    }).message,
    /chữ thường/,
  );
  assert.match(
    personnelError({
      details: {
        code: "INVALID_CREDENTIALS",
        reason: "form_password_incorrect",
      },
    }).message,
    /hiện tại không đúng/,
  );
  assert.match(
    personnelError({
      details: { code: "INVALID_CREDENTIALS", reason: "form_password_pwned" },
    }).message,
    /rò rỉ/,
  );
  for (const reason of [
    "unknown",
    "toString",
    "constructor",
    "__proto__",
    "private password",
  ]) {
    assert.equal(
      personnelError({ details: { code: "INVALID_CREDENTIALS", reason } })
        .message,
      fallback,
    );
  }
});
test("credential failures never display transport messages, bodies, or exception values", () => {
  for (const status of [0, 400, 403, 404, 409, 429, 500, 503]) {
    const error = {
      status,
      message: "initialPassword=private secret",
      details: { initialPassword: "private secret", request: "private secret" },
    };
    assert.doesNotMatch(
      personnelError(error).message,
      /private secret|initialPassword/,
    );
  }
  assert.equal(
    personnelError({ details: { code: "ACCOUNT_ALREADY_EXISTS" } }).code,
    "ACCOUNT_ALREADY_EXISTS",
  );
  assert.match(personnelError({ status: 429 }).message, /một phút/);
  for (const code of ["toString", "constructor", "__proto__"]) {
    assert.equal(
      typeof personnelError({ status: 503, details: { code } }).message,
      "string",
    );
  }
});

test("validateWorkProfileFields flags invalid VN phone and overlong fields per key", () => {
  const errs = validateWorkProfileFields({
    employeeCode: "x".repeat(51),
    jobTitle: "y".repeat(101),
    phone: "0123456789",
    note: "z".repeat(4001),
  });
  assert.match(errs.phone, /10 chữ số/);
  assert.match(errs.employeeCode, /50/);
  assert.match(errs.jobTitle, /100/);
  assert.match(errs.note, /4000/);
  assert.deepEqual(
    validateWorkProfileFields({
      employeeCode: "NV01",
      jobTitle: "Kỹ thuật",
      phone: "0912345678",
      note: null,
    }),
    {},
  );
});
