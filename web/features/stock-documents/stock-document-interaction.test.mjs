import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import ts from "typescript";
import * as rules from "./stock-document.logic.ts";
import * as linesRules from "./stock-document-lines.logic.ts";
import * as inventoryRules from "../inventory/inventory.logic.ts";
import * as receiveRules from "../transfers/transfer-receive.logic.ts";
import * as validationRules from "../../shared/api/validation-error.ts";

// Run the real event handlers with delayed requests, without a browser or another test dependency.
function fixture(kind, roles = ["ADMIN"], headerPatch = {}) {
  let active;
  const lock = rules.createStockDocumentLock(() => {});
  const calls = [];
  const routes = [];
  const searchParams = new URLSearchParams();
  let readError = null;
  let complete, fail;
  const pending = new Promise((resolve, reject) => { complete = resolve; fail = reject; });
  const request = async (path, options) => {
    // Panel reloads are GETs; only mutations are counted.
    if (!options?.method && readError) throw readError;
    if (!options?.method) return { data: { count: header, transfer: header, items: [line] } };
    calls.push({ path, options });
    await pending;
    return { data: {} };
  };
  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }
  const react = {
    startTransition(fn) { fn(); },
    useState(initial) {
      const owner = active, index = owner.index++;
      if (!(index in owner.state)) owner.state[index] = typeof initial === "function" ? initial() : initial;
      return [owner.state[index], (value) => {
        owner.state[index] = typeof value === "function" ? value(owner.state[index]) : value;
      }];
    },
    useMemo(factory) {
      return factory();
    },
    useRef(initial) {
      const index = active.refIndex++;
      return active.refs[index] ??= { current: initial };
    },
    useEffect(effect, deps) {
      active.effects.push({ effect, deps });
      if (deps.length === 1 && deps[0] === lock && !active.cleanup)
        active.cleanup = effect();
    },
  };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  function load(path, extra = "") {
    const source = readFileSync(new URL(path, import.meta.url), "utf8") + extra;
    const { outputText } = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    } });
    const loaded = { exports: {} };
    const require = (name) => {
      if (name === "react") return react;
      if (name === "next/navigation") return {
        useRouter: () => ({ push: (href) => routes.push(href) }),
        useSearchParams: () => searchParams,
      };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name.endsWith("stock-document-lines.logic")) return linesRules;
      if (name.endsWith("stock-document.logic")) return rules;
      if (name.endsWith("transfer-receive.logic")) return receiveRules;
      if (name === "@/shared/api/validation-error") return validationRules;
      if (name === "@/features/stock-documents") return {
        ...rules, useStockDocumentLock: () => lock,
        // The selected document lives in the URL; a state slot stands in for it here.
        useStockDocumentQuery: () => react.useState(null),
        StockDocumentLines: "StockDocumentLines", StockDocumentReview: "StockDocumentReview",
      };
      if (name.includes("features/auth")) return {
        useAuthenticatedRequest: () => request,
        useAuthContext: () => ({ selectedFarmId: "farm" }),
        useFarmMembership: () => ({ membership: { roles, memberId: "creator" } }),
      };
      if (name === "@/shared/api/client") return { ApiError };
      // The user always accepts the in-page confirmation dialog.
      if (name.endsWith("confirm-dialog")) return { useConfirm: () => [async () => true, null] };
      if (name === "@/features/inventory") return {
        ...inventoryRules, WarehouseLotSelect: "WarehouseLotSelect",
      };
      return new Proxy({}, { get: (_, key) => key });
    };
    new Function("require", "module", "exports", "window", outputText)(
      require, loaded, loaded.exports, { confirm: () => true },
    );
    return loaded.exports;
  }
  function render(component, props, state = []) {
    const owner = { state, refs: [], effects: [], index: 0, refIndex: 0 };
    return {
      state,
      props,
      tree() { active = owner; owner.index = 0; owner.refIndex = 0; owner.effects = []; return component(props); },
      /** Runs the effect that depends on `value`, as React would after it changes. */
      async run(value) {
        this.tree();
        owner.effects.find(({ deps }) => deps.includes(value)).effect();
        await setImmediate();
      },
      unmount() { owner.cleanup?.(); },
    };
  }
  const counts = kind === "counts";
  const name = counts ? "FarmCountDetailScreen" : "FarmTransfersScreen";
  const Screen = load(`../${kind}/components/${counts ? "count-detail-screen" : "transfers-screen"}.tsx`, `\nexport { ${name} };`)[name];
  const line = {
    id: "line", itemId: "item", itemCode: "A", itemName: "Material", trackingMode: "QUANTITY",
    lotId: null, quantity: "1", actualQuantity: "1", systemQuantity: "10", difference: "-9", note: null,
  };
  const header = {
    id: "doc", countCode: "COUNT", transferCode: "TRANSFER", status: "DRAFT",
    createdByMemberId: "creator", warehouseId: "warehouse", note: null, ...headerPatch,
  };
  // State slots mirror each screen; counts now use their own detail route.
  const props = { farmId: "farm", id: "doc", viewer: { roles, memberId: "creator" }, currentMemberName: "Creator" };
  const screen = render(Screen, props, counts
    ? [0, { key: "farm:doc:0", detail: { count: header, items: [line] }, catalog: [] }, null, false]
    : [[header], { sources: [], destinations: [] }, [], "ALL", 1, 0, 1, 1, "farm", false, false, null, null, "doc", { id: "doc", transfer: header }]);
  const initial = screen.tree();
  if (counts) screen.state[3] = true;
  const panel = render(load("./stock-document-lines.tsx").StockDocumentLines,
    nodes(screen.tree()).find((node) => node.type === "StockDocumentLines").props,
    [{ revision: 0, detail: { header, lines: [line] } }]);
  const review = render(load("./stock-document-review.tsx").StockDocumentReview, {
    kind: counts ? "stock-counts" : "stock-transfers", farmId: "farm", id: "doc", code: "DOC",
    canSubmit: true, canReject: false, lock,
    onChanged: panel.props.onChanged, onError: panel.props.onError,
  });
  return {
    lock, calls, complete, fail, ApiError, screen, initial, panel, review, routes, load, render, header,
    revision: () => screen.state[counts ? 0 : 5],
    actionError: () => screen.state[counts ? 2 : 12],
    isOpen: () => counts ? screen.state[3] : screen.state[13] === "doc",
    setReadError: (error) => { readError = error; },
  };
}

function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object") return [];
  return [node, ...nodes(node.props?.children)];
}
// Transfers are confirmed by the source as a dispatch.
const confirmLabel = (kind) => (kind === "transfers" ? "Xác nhận xuất" : "Xác nhận phiếu");
// Labels may sit in a <span> next to an icon, so compare the rendered text.
const text = (node) =>
  Array.isArray(node) ? node.map(text).join("") : typeof node === "string" ? node : text(node?.props?.children ?? "");
const button = (tree, label) => nodes(tree).find((node) => node.type === "Button" && text(node.props.children).trim() === label);

test("counts: list navigates to the detail route", () => {
  const f = fixture("counts");
  const List = f.load("../counts/components/counts-screen.tsx", "\nexport { FarmCountsScreen };").FarmCountsScreen;
  const list = f.render(List, {}, [[f.header], [], [], "ALL", 1, 0, 1, 1, "farm", false, false, null, null, null]);
  button(list.tree(), "Chi tiết").props.onClick();
  assert.deepEqual(f.routes, ["/counts/doc"]);
});

test("counts: detail shows document and count quantities", () => {
  const f = fixture("counts", ["ADMIN"], { countDate: "2026-11-30", note: "Đếm cuối tháng" });
  const view = text(f.panel.tree());
  for (const value of ["Kết quả kiểm kê", "Ngày kiểm kê", "30/11/2026", "Đếm cuối tháng", "Sổ sách", "Thực tế", "Chênh lệch", "10", "1", "-9"]) {
    assert.ok(view.includes(value), value);
  }
});

for (const kind of ["counts", "transfers"]) {
  test(`${kind}: editing and a slow save block confirm, cancel and submit, even through stale handlers`, async () => {
    const f = fixture(kind);
    const edit = button(f.panel.tree(), "Sửa nháp");
    edit.props.onClick();
    nodes(f.panel.tree()).find((node) => node.type === "Input").props.onChange({ target: { value: "8" } });
    await button(f.initial, confirmLabel(kind)).props.onClick();
    await setImmediate();
    button(f.initial, "Hủy phiếu").props.onClick();
    await button(f.review.tree(), "Gửi duyệt").props.onClick();
    assert.equal(f.calls.length, 0);
    if (kind === "transfers") assert.equal(button(f.screen.tree(), confirmLabel(kind)).props.disabled, true);
    button(f.panel.tree(), "Lưu thay đổi").props.onClick();
    await button(f.initial, confirmLabel(kind)).props.onClick();
    await setImmediate();
    await button(f.review.tree(), "Gửi duyệt").props.onClick();
    button(f.panel.tree(), "Bỏ sửa").props.onClick();
    button(f.panel.tree(), "Đóng").props.onClick();
    assert.equal(f.lock.locked, true);
    assert.equal(f.isOpen(), true);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].options.method, "PATCH");
    assert.equal(f.calls[0].options.data.items[0][kind === "counts" ? "actualQuantity" : "quantity"], "8");
    f.complete();
    await setImmediate();
    assert.equal(f.revision(), 1, "save triggers the existing reload");
    assert.equal(f.lock.locked, true, "the edit stays locked until the panel is refreshed");
    // The panel reloads in place (same key, new revision) rather than remounting.
    f.panel.props.revision = f.revision();
    await f.panel.run(f.panel.props.revision);
    assert.equal(f.panel.state[1], null, "the reload replaces the draft");
    assert.equal(f.lock.locked, false, "the reload ends the edit lock");
    assert.equal(button(f.panel.tree(), "Sửa nháp").props.disabled, false);
  });

  test(`${kind}: closing the panel while editing releases the lock`, () => {
    const f = fixture(kind);
    button(f.panel.tree(), "Sửa nháp").props.onClick();
    assert.equal(f.lock.locked, true);
    f.panel.unmount();
    assert.equal(f.lock.locked, false);
  });

  test(`${kind}: pending confirmation blocks editing and duplicate requests, then unlocks after failure`, async () => {
    const f = fixture(kind);
    const edit = button(f.panel.tree(), "Sửa nháp");
    await button(f.initial, confirmLabel(kind)).props.onClick();
    await setImmediate();
    edit.props.onClick();
    await button(f.initial, confirmLabel(kind)).props.onClick();
    await setImmediate();
    await button(f.review.tree(), "Gửi duyệt").props.onClick();
    assert.equal(f.calls.length, 1);
    assert.equal(f.panel.state[1], null);
    assert.equal(button(f.panel.tree(), "Sửa nháp").props.disabled, true);
    f.fail(new f.ApiError("Only active documents can be confirmed", 409));
    await setImmediate();
    assert.equal(f.lock.locked, false);
    // Both screens translate known conflicts instead of exposing raw server text.
    assert.match(
      f.actionError(),
      kind === "counts" ? /không còn chờ xác nhận/ : /Kho nguồn hoặc kho nhận không còn hoạt động/,
    );
    assert.equal(f.revision(), 1);
    edit.props.onClick();
    assert.equal(f.lock.locked, true);
    button(f.panel.tree(), "Bỏ sửa").props.onClick();
    assert.equal(f.lock.locked, false);
  });

  test(`${kind}: discarding edits blocks a stale save handler`, () => {
    const f = fixture(kind);
    button(f.panel.tree(), "Sửa nháp").props.onClick();
    const save = button(f.panel.tree(), "Lưu thay đổi");
    button(f.panel.tree(), "Bỏ sửa").props.onClick();
    save.props.onClick();
    assert.equal(f.calls.length, 0);
    assert.equal(f.lock.locked, false);
  });

  test(`${kind}: submitting blocks edits and releases the lock after auth, conflict and network errors`, async () => {
    for (const status of [401, 403, 409, null]) {
      const f = fixture(kind);
      button(f.review.tree(), "Gửi duyệt").props.onClick();
      // The confirmation dialog answers asynchronously; its modal covers the page meanwhile.
      await setImmediate();
      button(f.panel.tree(), "Sửa nháp").props.onClick();
      await button(f.initial, confirmLabel(kind)).props.onClick();
      await setImmediate();
      assert.equal(f.lock.locked, true);
      assert.equal(f.calls.length, 1);
      assert.match(f.calls[0].path, /\/submit$/);
      f.fail(status ? new f.ApiError("failed", status) : new Error("network"));
      await setImmediate();
      assert.equal(f.lock.locked, false);
      assert.ok(f.actionError());
      assert.equal(f.revision(), status === 401 || status === 403 ? 0 : 1);
    }
  });
}

for (const kind of ["counts", "transfers"]) {
  test(`${kind}: an owner can clear a requested code while editing the draft`, () => {
    const f = fixture(kind, ["FARM_OWNER"], { requestedCode: "DUP-1", requestedCodeReason: "Giấy" });
    button(f.panel.tree(), "Sửa nháp").props.onClick();
    const fields = nodes(f.panel.tree()).find((node) => node.type === "NumberingOptionsFields");
    assert.deepEqual(fields.props.value, { externalReference: "", requestedCode: "DUP-1", requestedCodeReason: "Giấy" });
    fields.props.onChange({ ...fields.props.value, requestedCode: "" });
    button(f.panel.tree(), "Lưu thay đổi").props.onClick();
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].options.data.requestedCode, null);
  });

  test(`${kind}: other approvers neither see nor send numbering options`, () => {
    const f = fixture(kind, ["ADMIN"], { requestedCode: "DUP-1", requestedCodeReason: "Giấy" });
    button(f.panel.tree(), "Sửa nháp").props.onClick();
    assert.equal(nodes(f.panel.tree()).some((node) => node.type === "NumberingOptionsFields"), false);
    button(f.panel.tree(), "Lưu thay đổi").props.onClick();
    assert.equal("requestedCode" in f.calls[0].options.data, false);
  });
}


test("transfers: refresh blocks edits and slow saves, including stale handlers", async () => {
  const f = fixture("transfers");
  const refresh = button(f.initial, "Làm mới");
  button(f.panel.tree(), "Sửa nháp").props.onClick();
  assert.equal(button(f.screen.tree(), "Làm mới").props.disabled, true);
  refresh.props.onClick();
  assert.equal(f.revision(), 0);
  assert.ok(f.panel.state[1]);
  button(f.panel.tree(), "Lưu thay đổi").props.onClick();
  assert.equal(f.calls.length, 1);
  refresh.props.onClick();
  assert.equal(f.revision(), 0);
  assert.equal(f.lock.locked, true);
  assert.equal(button(f.screen.tree(), "Làm mới").props.disabled, true);
  f.complete();
  await setImmediate();
  f.panel.props.revision = f.revision();
  await f.panel.run(f.panel.props.revision);
  assert.equal(button(f.screen.tree(), "Làm mới").props.disabled, false);
});

test("transfers: a successful retry clears the previous detail error", async () => {
  const f = fixture("transfers");
  f.setReadError(new f.ApiError("Temporary failure", 503));
  await f.screen.run("doc");
  assert.ok(text(f.screen.tree()).includes("Chưa xác nhận được kết quả"));
  assert.equal(text(f.screen.tree()).includes("Temporary failure"), false);
  f.setReadError(null);
  button(f.screen.tree(), "Thử lại").props.onClick();
  await f.screen.run("doc");
  assert.equal(text(f.screen.tree()).includes("Temporary failure"), false);
  assert.ok(text(f.screen.tree()).includes("Phiếu điều chuyển"));
});
