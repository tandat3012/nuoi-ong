import assert from "node:assert/strict";
import { test } from "node:test";
import { validationErrorMessage } from "./validation-error.ts";

test("validation errors identify fields and rules without echoing values", () => {
  assert.match(
    validationErrorMessage({
      status: 400,
      message: "A damaged return needs a note",
    }),
    /ghi chú tình trạng hỏng/,
  );
  assert.match(
    validationErrorMessage({
      status: 400,
      message: "Category does not exist or is inactive",
    }),
    /Danh mục/,
  );
  const result = validationErrorMessage({
    status: 400,
    details: {
      message: [
        "email must be an email",
        "name must be shorter than or equal to 100 characters",
        "items.0.quantity must be a positive number",
        "password private-secret",
        "constructor must be a string",
      ],
    },
  });
  assert.match(result, /Email: phải đúng định dạng email/);
  assert.match(result, /Tên: tối đa 100 ký tự/);
  assert.match(result, /Số lượng/);
  assert.doesNotMatch(result, /private-secret|constructor/);
  assert.equal(
    validationErrorMessage({ status: 500, message: "email must be an email" }),
    null,
  );
  assert.equal(
    validationErrorMessage("Unknown server exception private-secret"),
    null,
  );
});
