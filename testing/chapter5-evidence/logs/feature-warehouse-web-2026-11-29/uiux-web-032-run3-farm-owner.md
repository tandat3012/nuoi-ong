# Run FW-WEB-20261129-03 — UIUX-WEB-032, FARM_OWNER

- **Thời điểm:** 2026-11-29 14:26–14:27 (+07:00).
- **Branch / HEAD:** `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty; current local UI/API source has uncommitted changes).
- **Web:** `http://localhost:3000`, Codex in-app browser.
- **API QA / DB QA:** API `http://127.0.0.1:5051/api/v1`; DB `nuoi_ong_qa_mobile`. A PostgreSQL transaction with `BEGIN READ ONLY` was used for the readback and ended with `ROLLBACK`; no write statements were run.
- **Role:** FARM_OWNER, FARM-DEMO.
- **Fixture:** Existing synthetic COD order `DH000001`, UUID `b9900f89-b1dc-4479-9743-77dfbe8aa262`; linked issue `PX-2026-000001`, UUID `be545aa2-e6aa-4c51-a13e-c689a468767b`.
- **Pre-state:** Order CONFIRMED / unpaid; linked stock issue CONFIRMED; table showed quantity count `1` and stock amount `0,1` without unit text.

## Expected

- Farm owner can take the confirmed order for delivery.
- Delivery completion updates order and COD payment state consistently.
- The store records COD handover from the shipper; history remains visible after reload.
- Order quantity is clearly distinguishable from inventory quantity and uses the inventory unit.

## Actual

1. Clicked **Nhận giao**, confirmed the dialog. Order changed to **Đang giao**; UI assigned Nguyễn Quốc Duy as shipper and recorded the action at 14:26:16.
2. Clicked **Đã giao xong**, confirmed the dialog (“COD sẽ được ghi nhận đã thu tiền”). Order changed to **Hoàn tất / Đã thanh toán** at 14:27:01.
3. Clicked **Đã nhận tiền COD**, confirmed 55.000₫ received from the shipper. UI showed **Cửa hàng đã nhận tiền COD** at 14:27:13 and added the history row **Nhận tiền COD**.
4. Reloaded the page. Order remained **Hoàn tất / Đã thanh toán**; shipper and all three history events remained visible.
5. The updated order table rendered **Lượng đặt (quy đổi) = 0,1** and **Lượng kho cần xuất = 0,1**. Unit symbol/name did not appear after reload, although variant text says **Theo kg**. API QA response did not expose the newly added unit metadata in the rendered page during this run; whether the API process had reloaded the current source was not confirmed.
6. Read-only DB result: order `COMPLETED` / `PAID`, `paid_at` set, `cod_remitted_at` set; linked issue `PX-2026-000001` is `CONFIRMED`. `store_order_items.quantity = 1` (one selected sales variant), `stock_quantity = 0.100`, unit `kg` / `Kilôgam`; summed linked `stock_issue_items.quantity = 0.100`. This confirms the order and issue agree at 0.100 kg; the apparent “1 kg” came from displaying the variant count without its converted amount/unit.

## Result

- **Status:** FAIL (Web workflow and DB values agree; visible unit label is missing).
- **Expected vs actual:** Workflow status/history behavior passed in the UI and DB. Display distinguishes the conversion amount from the count of selected variants, but the UI still omits `kg` beside `0,1` after reload.
- **Financial side effect:** This was a synthetic QA COD status flow only; no funds were transferred and no external payment provider was used.
- **Evidence:** Real accessibility state and screenshot were observed in the browser; DB read-only result was captured in this run record. No PNG or raw API payload was saved into the repository.
- **Data changes:** Existing synthetic QA order was advanced via the supported UI workflow. No production/local-primary DB was used; no direct SQL writes.
