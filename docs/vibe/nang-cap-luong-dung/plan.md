# Kế hoạch: Nâng cấp luồng dùng

- Trạng thái: Hoàn thành, đã gộp vào `main` (26/12/2026, anh Đức duyệt lên web); chưa thử iPhone thật
- Brief: ./brief.md
- Dự án: LINDY OS (`kupbyn-cyber/lindy`)
- Nhánh git: vibe/nang-cap-luong-dung
- Lệnh kiểm tra: build `bun run build` · lint `bun run lint && bun run typecheck` · test `bunx vitest run` (PostgreSQL chạy sẵn, `.env` đã có)
- Hiện trạng trước khi làm: build pass · lint pass · typecheck pass · test 1 lỗi sẵn (`tests/integration/backup.test.ts`: bản sao lưu gồm bảng `print_stations` có cột `token_hash`; phụ thuộc thứ tự chạy; ngoài phạm vi, không sửa)

## Cách làm tổng thể
Phần lớn là sắp lại giao diện trên API sẵn có. Server chỉ thêm hai thứ chỉ đọc: danh sách món hay dùng 30 ngày và số đếm theo trạng thái ở danh sách đơn. Không có migration, không đổi quyền, không đổi cách tính tiền. Ngày âm tính bằng hàm thuần trong `src/lib/lunar.ts`. Chốt quỹ ẩn bằng một công tắc trong `src/lib/features.ts`, API và dữ liệu giữ nguyên để bật lại được.

## Quyết định kỹ thuật
- Món làm thêm **không thêm bảng, không migration**: nếu danh mục có nhóm tên "Làm thêm" thì các nút lấy đúng từ nhóm đó (Linh thêm, sửa, đặt khoảng giá ở Thêm → Danh mục dịch vụ, có lịch sử giá, báo cáo sạch, không bị gắn nhãn nhập tay). Chưa có nhóm đó thì dùng danh sách tên mặc định trong code: tên nào khớp món đang có trong danh mục (Đá → Đá các loại, Sticker, Charm, Phá móng → Phá móng cũ, Vẽ → Vẽ cơ bản; so không dấu, không phân biệt hoa thường) thì món đơn vị khác `lần` chọn Từng ngón, Từng cái, Từng hình thì tạo dòng `service` đúng món, giữ khoảng giá; chọn Cả bộ, hoặc món không có trong danh mục, lưu thành dòng "Khác" (`type: 'custom'`) với tên thống nhất. (giả định)
- Món hay dùng: đếm **số dòng** dịch vụ, combo trong đơn 30 ngày gần nhất mà người xem đọc được theo quyền hiện có (thợ: đơn của mình, K09). Luôn giữ chỗ cho ít nhất 2 combo (theo món hay dùng trước, thiếu thì theo danh mục, combo 139k và 99k đều có mặt khi chưa có số liệu). Chưa đủ 8 thì bù combo rồi dịch vụ theo thứ tự danh mục. Bỏ hàng bán và nhóm "Làm thêm". (giả định)
- Món giá khoảng hoặc tính theo đơn vị khác `lần`: chạm là mở bảng chọn số lượng, giá, không tự thêm 1 đơn vị giá thấp nhất. Món giá cố định theo `lần` và combo: chạm là thêm ngay.
- Chỉ đơn **Đang làm** có bố cục mới (giữ luật S52: đơn đã Làm xong một chạm là đổi tiền nên vẫn dùng bảng chọn). (theo code hiện tại)
- Chặn rời màn khi chưa lưu bằng `useBlocker` của TanStack Router. (giả định)
- Bỏ chọn sẵn cách thu chỉ áp cho **thu tiền của đơn**; cọc lịch và hoàn tiền giữ như cũ. (giả định)

## Danh sách gói
| # | Gói | Phụ thuộc | Dừng hỏi anh |
|---|-----|-----------|--------------|
| 1 | Server: món hay dùng, số đếm đơn theo trạng thái | — | Không |
| 2a | Lên đơn 1A: Hay dùng, thứ tự màn, tổng tiền trên nút | 1 | Không |
| 2b | Đầu màn đơn một dòng, thợ mặc định | 2a | Không |
| 3 | Món làm thêm chọn bằng nút chạm | 2a | Không |
| 4 | Rời màn khi chưa lưu thì hỏi lại; bỏ nút Không lưu | 2b | Không |
| 5 | Thu tiền buộc chọn cách thu; ẩn Chốt quỹ | — | Không |
| 6 | Ngày âm; lịch Tuần thành danh sách theo ngày | — | Không |
| 7 | Tổng quan của chủ; nhắc Ra ca | 5 | Không |
| 8 | Danh sách đơn: nút lọc có số đếm; lỗi nhỏ đợt 4/12; cột 640px | 1 | Không |
| 9 | Tài liệu, quyết định S67–S74, kiểm tra cuối | 1–8 | Không |

## Chi tiết gói

### ☑ Gói 1 — Server: món hay dùng, số đếm đơn theo trạng thái
- Mục tiêu: hai nguồn dữ liệu chỉ đọc cho gói 2 và 8.
- File: tạo `src/routes/api/catalog/popular.ts`, `tests/acceptance/nang-cap-luong.test.ts` · sửa `src/server/orders/service.ts`, `src/lib/orders.ts` (và `src/routeTree.gen.ts` do Vite sinh)
- Các bước:
  1. `popularItems(auth, branchId?)` trong `src/server/orders/service.ts`: cần `order.create_draft`; đếm dòng `order_items` loại `service`, `combo` (đúng `rev = content_rev`) của đơn không huỷ, `service_date` trong 30 ngày đến hôm nay, cùng cơ sở; bỏ món ngừng bán, đã xoá, hàng bán. Trả `{ items: { key: 's:<id>' | 'c:<id>', lines }[] }`, tối đa 20, nhiều trước.
  2. Route `GET /api/catalog/popular` theo mẫu `src/routes/api/catalog/index.ts` (đường dẫn tĩnh ưu tiên hơn `$kind`).
  3. `listOrders` thêm trường `counts: { all, in_progress, awaiting_confirmation, confirmed, unpaid, cancelled }`: `in_progress` và `awaiting_confirmation` đếm mọi ngày (đúng P41 như khi bấm lọc), còn lại đếm trong khoảng ngày đang xem; `unpaid` cùng điều kiện với bộ lọc `unpaid`. Đếm theo RLS, không tính từ khoá tìm.
  4. `src/lib/orders.ts`: thêm `counts` vào `OrderList`, hook `usePopular()` (`queryKey: ['catalog', 'popular']`, `staleTime` 10 phút).
- Xong khi:
  - build + lint pass
  - Test: thợ chỉ được đếm trên đơn mình đọc được; món ngừng bán, hàng bán không có trong kết quả; đơn huỷ không tính; `counts` khớp số dòng khi gọi `listOrders` với từng `filter`. Chỉ tính khi truyền `withCounts` (route của màn danh sách); công cụ MCP `lindy_list_orders` không đổi.
- Dừng hỏi anh: Không

### ☑ Gói 2a — Lên đơn 1A: Hay dùng, thứ tự màn, tổng tiền trên nút
- Mục tiêu: từ đơn trống, thêm combo bán chạy bằng một chạm, luôn thấy tổng tiền.
- File: tạo `src/lib/extras.ts` (hằng `EXTRA_CATEGORY`, `isExtraCategory` so không dấu, bỏ hoa thường, khoảng trắng; `amountSteps`), `src/lib/popular.ts`, `tests/unit/popular.test.ts`, `src/components/don-hang/QuickPick.tsx`, `src/components/don-hang/PriceSheet.tsx` · sửa `src/components/don-hang/OrderEditor.tsx`, `src/components/don-hang/pickers.tsx`, `src/styles/components.css`
- Các bước:
  1. `src/lib/popular.ts`: hàm thuần `pickPopular(entries, popularKeys, n = 8)`: lấy theo thứ tự hay dùng, giữ chỗ ít nhất 2 combo, thiếu thì bù combo rồi dịch vụ, bỏ nhóm "Làm thêm", hàng bán.
  2. `QuickPick.tsx`: lưới 2 cột ô chạm (tên, giá, dấu tích khi đã chọn), `aria-pressed`, cao ≥ 60px, dùng token sẵn có. Tắt khi chưa có danh sách thợ. Giữ khung chờ tới khi hook hay dùng xong hoặc lỗi rồi mới hiện, để ô không đổi chỗ dưới ngón tay; thứ tự không đổi trong lúc màn đang mở.
  3. Món giá cố định theo `lần`, combo: gọi `toggleEntry` có sẵn (giữ luật dòng đã sửa thì bỏ bằng X). Món giá khoảng hoặc đơn vị khác `lần`: mở `PriceSheet` (số lượng nếu có đơn vị, mức giá trong khoảng luôn gồm giá thấp nhất và cao nhất, Số khác), bấm Thêm mới tạo dòng. Danh sách "Tất cả dịch vụ" dùng cùng cách.
     - Hàng bán (`isRetail`, Kìm): bảng chỉ có số lượng, `unitPrice` là `null`, không gán thợ (S64). Mọi dòng thêm từ bảng đi qua `staffFor`.
     - Món đã có đúng một dòng: chạm lại mở bảng với số lượng, giá đang có, nút "Cập nhật" và "Bỏ món", không thêm dòng thứ hai. Muốn thêm dòng nữa thì dùng nút + ở "Tất cả dịch vụ". Có từ hai dòng: báo sửa ở "Trong đơn".
  4. Thứ tự màn với đơn Đang làm: khối khách, ngày (chưa đổi ở gói này) → Hay dùng → ô tìm và "Tất cả dịch vụ" (đóng sẵn; gõ tìm thì hiện kết quả ngay) → Phụ thu, Khác → "Trong đơn" (các `LineCard`) → Giảm giá → Tổng. Vì dòng đơn nằm dưới danh sách chọn nên bỏ phần bù cuộn (`anchorTop`, `holdPicker`, `useLayoutEffect`). Đơn khác trạng thái giữ thứ tự cũ.
  5. Thanh nút: dòng tóm tắt "N món: tên × số lượng đơn vị, tên…" chạm vào thì cuộn tới "Trong đơn"; nút chính "Làm xong · <tổng>". Đơn chưa có món: "Làm xong" tắt như cũ. Có món mà còn lỗi hoặc thiếu (`errors`, `doneProblems`) thì dòng tóm tắt ghi lỗi đầu tiên để biết vì sao nút tắt. Khai báo `--lo-actionbar-h` lớn hơn khi có dòng tóm tắt.
- Xong khi:
  - build + lint pass, `tests/unit/popular.test.ts` pass (có ca: 8 món hay dùng toàn dịch vụ lẻ vẫn còn 2 combo; chưa có số liệu vẫn có combo 139k)
  - Chạy thật bằng Playwright khổ 390×844, tài khoản thợ: đơn trống, không cuộn, chạm "Combo móng thật 139k" → nút hiện "Làm xong · 139.000đ"; bấm Làm xong thì mở hộp Ghi tiền thu như cũ. Chạm "Mắt mèo" → bảng số ngón, giá; thêm 10 ngón → tóm tắt ghi "Mắt mèo × 10 ngón"; chạm lại → Bỏ món thì hết dòng. Thêm Kìm × 2 rồi Lưu được.
- Dừng hỏi anh: Không

### ☑ Gói 2b — Đầu màn đơn một dòng, thợ mặc định
- Mục tiêu: khách, ngày, thợ gọn một dòng mà hoa hồng không vào nhầm người.
- File: tạo `src/lib/line-staff.ts`, `tests/unit/line-staff.test.ts` · sửa `src/components/don-hang/OrderEditor.tsx`
- Các bước:
  1. Khối đầu màn thành một thẻ một dòng "Khách · Ngày · Thợ" với nút Đổi mở khối sửa ngay bên dưới (chọn khách, ngày, thợ). Khách, ngày giữ nguyên luật cũ (`keepTotal`, `canPickAnyDate`).
  2. Thợ mặc định: state chỉ lưu lựa chọn tay (`null` là theo người đang lên đơn), tính lại mỗi lần vẽ vì danh sách thợ về sau. Đổi thợ mặc định **chỉ áp cho món thêm sau**; món đã có không đổi. Khi có dòng mang thợ khác thì hiện nút "Áp <tên> cho N món đã chọn", bấm mới đổi các dòng một thợ, chưa chia tiền.
  3. Lưu thợ mặc định lúc thêm theo `key` của dòng để `pristine()` so đúng: chạm lại ô món để bỏ vẫn được sau khi đã đổi thợ mặc định. Dòng nạp từ server (mở lại đơn) không có bản ghi theo `key` thì so với người đang lên đơn như cũ.
  4. Người có `order.confirm` hoặc lịch nhiều khách (`!compactStaff`): hàng chọn thợ **luôn hiện**, không nằm sau nút Đổi. Dòng tóm tắt của thanh nút không đổi.
- Xong khi:
  - build + lint pass, `tests/unit/line-staff.test.ts` pass
  - Chạy thật tài khoản Nhung: thợ A + món 1, thợ B + món 2, lưu, đọc API thấy món 1 của A, món 2 của B; chạm lại ô món 1 vẫn bỏ được.
- Dừng hỏi anh: Không

### ☑ Gói 3 — Món làm thêm chọn bằng nút chạm
- Mục tiêu: thêm Đá, Sticker, Nhũ… không phải gõ chữ.
- File: tạo `tests/unit/extras.test.ts` · sửa `src/lib/extras.ts`, `src/components/don-hang/PriceSheet.tsx`, `src/components/don-hang/QuickPick.tsx`, `src/components/don-hang/OrderEditor.tsx`
- Các bước:
  1. `src/lib/extras.ts`: danh sách tên mặc định (Đá, Sao, Sticker, Nhũ, Fen nhũ, Úp, Phá móng, Chấm bi, Vẽ, Charm, Xà cừ) kèm tên món danh mục tương ứng nếu có; `extraItems(catalog)` trả món của nhóm "Làm thêm" còn bán, không có thì trả danh sách mặc định đã khớp danh mục; `amountSteps(min, max)` trả các mức nằm trong khoảng, luôn gồm giá thấp nhất và cao nhất; không có khoảng thì 10, 20, 30, 40, 50, 70, 100 nghìn; mức theo ngón 5, 10, 15, 20, 30 nghìn.
  2. Hàng nút "Làm thêm" dưới Hay dùng, cuối hàng là "Khác…" mở `ExtraLineSheet` loại `custom` có sẵn. Nút "Phụ thu" giữ nguyên cho đơn Đang làm.
  3. `PriceSheet` nhận thêm món làm thêm, có chọn Cả bộ / Từng <đơn vị> (ngón, cái, hình; số lượng × giá mỗi đơn vị). Kết quả: khớp món danh mục đơn vị khác `lần` và chọn Từng <đơn vị> → dòng `service` có số lượng; món nhóm "Làm thêm" đơn vị `lần` → dòng `service` với tổng tiền ghi vào `unitPrice`, tổng thấp hơn giá thấp nhất thì báo và không cho thêm; món danh mục đơn vị `lần` khớp tên (Phá móng cũ) → dòng `service`; còn lại → dòng `custom` đúng tên, tổng tiền.
  4. Nút món đã có trong đơn hiện trạng thái đã chọn kèm số dòng; chạm tiếp là mở bảng để thêm dòng nữa. Bỏ dòng bằng X ở "Trong đơn".
  5. Đơn không ở trạng thái Đang làm: giữ nút Phụ thu, Khác như cũ.
- Xong khi:
  - build + lint pass, `tests/unit/extras.test.ts` pass (có ca khoảng 4.000–8.000đ, giá cố định, Charm × 3 cái ra dòng `service`)
  - Chạy thật: chạm Đá → 30k → Thêm: có dòng "Đá" 30.000đ, tổng cộng đúng, không gõ phím; lưu lại đọc từ API thấy `type: 'custom'`, tên "Đá". Sticker từng ngón 5 ngón → dòng `service` Sticker số lượng 5. Tạo dịch vụ nhóm "Làm thêm" ở danh mục thì nút lấy từ danh mục và mức tiền nằm trong khoảng giá.
- Dừng hỏi anh: Không

### ☑ Gói 4 — Rời màn khi chưa lưu thì hỏi lại; bỏ nút Không lưu
- Mục tiêu: chạm nhầm không mất món đã chọn, vẫn vào được chỗ huỷ đơn.
- File: tạo `src/lib/order-draft.ts`, `tests/unit/order-draft.test.ts` · sửa `src/components/don-hang/OrderEditor.tsx`, `src/routes/_app/don-hang/$id.tsx`
- Các bước:
  1. `isDirty`: so `payload(draft)` với bản lúc mở (hoặc bản vừa lưu, hoặc bản vừa bấm "Tải bản mới" khi xung đột); lý do sửa đơn đã gõ cũng tính là có thay đổi; chuyển `payload` và so sánh sang `src/lib/order-draft.ts` thành hàm thuần.
  2. Bỏ nút "Không lưu" khỏi thanh nút. Cuối trang thêm nút chữ nhỏ: đơn Đang làm "Xem đơn, huỷ đơn"; đơn đã Làm xong "Bỏ sửa". Cả hai gọi `props.onCancel` (vào `OrderView`, nơi có Huỷ đơn), có thay đổi thì hỏi lại trước.
  3. `useBlocker` chặn chuyển màn (menu dưới, nút quay lại, vuốt quay lại) khi `isDirty` và không đang lưu; hộp `ConfirmDialog` "Bỏ thay đổi chưa lưu?" nút đỏ "Bỏ, không lưu", X là ở lại. `enableBeforeUnload` chỉ khi `isDirty`. Lưu thành công, Làm xong, tạo đơn mới không bị chặn.
- Xong khi:
  - build + lint pass, test đơn vị pass
  - Chạy thật: chọn một món rồi bấm tab Lịch → hộp hỏi; X → còn nguyên món; Bỏ → sang Lịch. Chưa đổi gì thì sang thẳng. Làm xong không hiện hộp. Từ đơn Đang làm vẫn tới được nút Huỷ đơn.
- Dừng hỏi anh: Không

### ☑ Gói 5 — Thu tiền buộc chọn cách thu; ẩn Chốt quỹ
- Mục tiêu: tiền mặt không bị ghi nhầm thành chuyển khoản; không còn lối vào Chốt quỹ.
- File: tạo `src/components/tien/TipsCard.tsx` · sửa `src/routes/_app/them/chot-ngay.tsx`, `src/lib/features.ts`, `src/components/ui/index.tsx` (`ConfirmDialog` thêm `confirmDisabled`), `src/components/don-hang/OrderView.tsx`, `src/routes/_app/them/index.tsx`, `src/routes/_app/them/so-tien.tsx`, `src/routes/_app/them/bao-cao.tsx`, `src/routes/_app/them/can-xem-lai.tsx`, `src/routes/_app/index.tsx`
- Các bước:
  1. `OrderView`: `method` cho phép `null`; ba chỗ đang `setMethod('transfer')` (mở hộp thu, sau Xác nhận bill, sau Làm xong) đổi thành `null`; hoàn tiền giữ mặc định tiền mặt. Hộp thu: chưa chọn thì hiện "Khách trả bằng gì?" và nút Lưu tắt; chọn Chuyển khoản mới hiện QR. `run('payment')` cũng từ chối khi `method` null.
  2. Thẻ trả tip cũ (`TipsCard` trong `chot-ngay.tsx`) tách ra `src/components/tien/TipsCard.tsx`, dùng thêm ở Sổ tiền (tự ẩn khi hết tip); việc "Tip giữ hộ chưa trả thợ" trong Cần xử lý dẫn sang Sổ tiền. Nhờ vậy ẩn Chốt quỹ không mất chỗ trả tip.
  3. `CASH_CLOSE_ENABLED: boolean = false` trong `features.ts`. Dùng để ẩn: mục Chốt quỹ ở Thêm, nút Chốt quỹ ở Sổ tiền, thẻ Chốt quỹ ở Báo cáo ngày (giữ phần tip nếu còn tip), link ở Cần xem lại, các ô tiền quỹ ở Tổng quan (cả ô "Chưa mở sổ" lẫn ô số dư từng tài khoản) và khung chờ của chúng, dòng "Chưa chốt quỹ", việc "Chưa chốt quỹ" trong Cần xử lý ở Tổng quan. **Giữ** mục Sổ tiền (nơi nhập tài khoản để hiện QR). Màn `/them/chot-ngay`, API, quyền giữ nguyên.
- Xong khi:
  - build + lint pass; `grep -rn "chot-ngay" src/routes src/components` chỉ còn file màn đó và các chỗ nằm sau công tắc
  - Chạy thật: Làm xong → hộp thu mở, nút Lưu tắt; chạm Tiền mặt → lưu được, đơn ghi "Tiền mặt"; chạm Chuyển khoản → hiện QR (khi có tài khoản).
- Dừng hỏi anh: Không

### ☑ Gói 6 — Ngày âm; lịch Tuần thành danh sách theo ngày
- Mục tiêu: nhìn thanh ngày biết ngày âm; đọc được tên khách cả tuần.
- File: tạo `src/lib/lunar.ts`, `tests/unit/lunar.test.ts` · sửa `src/components/lich/views.tsx` (`DateStrip`, thay `WeekGrid` bằng `WeekList`), `src/components/lich/DayHeader.tsx`, `src/routes/_app/lich/index.tsx`
- Các bước:
  1. `src/lib/lunar.ts`: chuyển dương sang âm theo thuật toán thiên văn (điểm sóc, trung khí) múi giờ +7, trả `{ day, month, leap, year }`; hàm nhãn ngắn (`17`, mùng 1 là `1/12`), nhãn dài (`Mùng 1 tháng Chạp`, `Rằm tháng 11`, `17/11 âm`), `isLunarSpecial` (mùng 1, rằm). Có nhớ kết quả.
  2. `DateStrip`: thêm dòng ngày âm cỡ caption dưới ngày dương; mùng 1, rằm chữ đỏ đậm (ô đang chọn: chữ đậm theo `on-accent` để đủ tương phản); thêm ngày âm vào nhãn đọc màn hình. Không đổi gì khác ở màn Ngày.
  3. `DayHeader`: dòng ngày thêm nhãn dài ngày âm.
  4. `WeekList`: mỗi ngày một khối; tiêu đề "Thứ sáu 25/12 · 17/11 âm" và số lịch, bấm vào mở màn Ngày; dòng gồm giờ, vạch màu trạng thái (dùng `calTone`, `needsDepositBar`), tên (kèm số khách), dịch vụ, nhãn trạng thái cọc hoặc yêu cầu huỷ nếu có. Tối đa 5 dòng rồi nút "Xem cả N lịch". Khi lọc Tất cả và đang xem tuần này: ngày đã qua thu còn dòng tiêu đề, chạm số lịch là mở tại chỗ; hôm nay lấy 5 lịch từ lịch chưa kết thúc. Lọc khác (Yêu cầu huỷ, Đã huỷ, Không đến) hoặc tuần khác: không thu, không bỏ dòng nào ngoài luật 5 lịch. Ngày trống ghi "Không có lịch". Giữ vuốt ngang đổi tuần, nút Trước, Sau, bộ lọc.
- Xong khi:
  - build + lint pass; `tests/unit/lunar.test.ts`: Tết 17/02/2026, 06/02/2027, 26/01/2028, 13/02/2029, 02/02/2030; 08/01/2027 là mùng 1 tháng Chạp; 25/12/2026 là 17/11; năm nhuận 2025 (tháng 6 nhuận) đúng; chạy với `TZ=UTC`
  - Chạy thật khổ 390: 7 ngày ở thanh ngày không tràn; lịch Tuần đọc đủ tên khách.
- Dừng hỏi anh: Không

### ☑ Gói 7 — Tổng quan của chủ; nhắc Ra ca
- Mục tiêu: Linh, Nhung mở app thấy doanh thu rồi việc cần làm; mọi người được nhắc Ra ca cuối ngày.
- File: sửa `src/routes/_app/index.tsx`, `src/components/cong/AttendanceCard.tsx`, `src/components/lich/TodaySummary.tsx`, `src/components/lich/AttentionPanel.tsx`
- Các bước:
  1. Người có `revenue.read_branch`, đang xem Toàn quán: thứ tự Doanh thu hôm nay (giữ Số khách, Đã thu, Còn nợ theo S14; doanh thu tháng thành dòng phụ trong cùng thẻ) → Cần xử lý → Chấm công → Sắp tới → biểu đồ → phần còn lại như cũ. Giữ ô chuyển Toàn quán · Cá nhân và cách tải trước số tiền của S66. Xem Cá nhân và tài khoản thợ: giữ bố cục cũ.
  2. Cần xử lý cho người xem toàn quán: mở sẵn, mỗi việc một dòng có link; việc của lịch gộp mỗi loại một dòng, chạm là mở danh sách từng lịch ngay tại chỗ như đang có; quá 4 dòng thì "Xem thêm N việc". Tách phần dựng nhóm của `AttentionPanel` thành hàm dùng chung, chế độ `compact` ở Lịch Ngày giữ nguyên. Phần này tải sau (S66) nên có khung chờ giữ chỗ; không có việc thì ghi "Không có việc cần xử lý." để các thẻ dưới không nhảy. Thợ giữ thẻ thu gọn như cũ.
  3. `TodaySummary` thêm chế độ `next`: tối đa 3 lịch hôm nay chưa kết thúc, chưa xong; hết thì "Hôm nay không còn lịch.".
  4. `AttendanceCard` thêm trạng thái muộn: đã vào ca, chưa ra ca, còn ≤ 30 phút đến giờ đóng cửa hoặc đã qua (theo `useBookingSettings().closeTime`, giờ Việt Nam, cập nhật mỗi phút) → thẻ nền cảnh báo "<giờ> rồi, bạn chưa ra ca", nút Ra ca là nút chính, thẻ đưa lên đầu trang cho mọi vai trò. Vẫn hỏi lại khi Ra ca (S48).
- Xong khi:
  - build + lint pass
  - Chạy thật với giờ giả 20:45: thợ đã vào ca thấy nhắc trên cùng; đã ra ca hoặc chưa vào ca thì không. Linh thấy Cần xử lý trong màn hình đầu (390×844). Đầu màn Lịch Ngày không đổi.
- Dừng hỏi anh: Không

### ☑ Gói 8 — Danh sách đơn, lỗi nhỏ đợt 4/12, cột 640px
- Mục tiêu: lọc đơn một chạm; dọn lỗi nhỏ.
- File: sửa `src/routes/_app/don-hang/index.tsx`, `src/components/cong/AttendanceCard.tsx`, `src/components/lich/TodaySummary.tsx`, `src/routes/_app/them/nhap-du-lieu-cu.tsx`, `src/routes/_app/lich/$id.tsx`, `src/styles/components.css`
- Các bước:
  1. Thay `<select>` trạng thái bằng hàng `.lo-toggle` cuộn ngang: Tất cả luôn hiện; các trạng thái khác chỉ hiện khi có đơn hoặc đang được chọn; kèm số từ `counts`. Đang tìm thì ẩn số.
  2. Link "Chấm công", "Mở lịch →" thêm `lo-tap-text` (vùng bấm 44px).
  3. Nhập dữ liệu cũ: ẩn ô file gốc (vẫn vào được bằng bàn phím, trình đọc), nút phụ "Chọn file CSV" và tên file; chọn lại cùng file vẫn đọc lại.
  4. Chi tiết lịch: khoảng giờ không ngắt dòng.
  5. Từ 768px: nội dung, thanh trên, thanh dưới, thanh nút, bảng trượt, hộp thoại, thông báo theo một cột 640px canh giữa. Dưới 768px không đổi. In báo cáo không đổi.
- Xong khi:
  - build + lint pass
  - Chạy thật: số trên nút bằng số dòng sau khi bấm; 1440px nội dung rộng 640px; 390px không đổi.
- Dừng hỏi anh: Không

### ☑ Gói 9 — Tài liệu và kiểm tra cuối
- Mục tiêu: ghi quyết định, kiểm toàn bộ.
- File: sửa `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`, `design/design-system/README.md`, `CLAUDE.md`, `docs/CHAY_LOCAL.md`, `docs/vibe/nang-cap-luong-dung/*`
- Các bước:
  1. S67 Hay dùng và đầu màn đơn (thay phần thứ tự của S52), S68 Làm thêm, S69 hỏi lại khi rời màn, S70 buộc chọn cách thu (thay S29), S71 ẩn Chốt quỹ, S72 ngày âm và lịch Tuần, S73 Tổng quan của chủ (thay một phần S14) và nhắc Ra ca, S74 nút lọc đơn, cột 640px.
  2. Ghi câu hỏi mở: khoảng giá món làm thêm; có gộp lịch Tuần với Danh sách không.
  3. Ghi vào `docs/OPEN_QUESTIONS.md`: danh sách thử trên iPhone thật (vuốt quay lại khi chưa lưu, thanh nút hai dòng, QR, bàn phím), cách và ngày đo lại ba số sau 2 tuần. S68 ghi rõ: dòng chọn bằng nút mà lưu dạng nhập tay vẫn bị đếm là gõ tay và gắn cờ, cho tới khi Linh lập nhóm "Làm thêm"; muốn chọn Cả bộ mà không bị gắn cờ thì món trong nhóm phải đặt "Tính theo" là `lần`.
  4. Chạy lint, typecheck, toàn bộ test, build, `bun scripts/scan-bundle.ts`; chụp và quét tràn ngang, chữ bị cắt ở 360, 390, 1440px, sáng và tối, 4 vai trên các màn đã sửa.
- Xong khi:
  - build + lint pass; test không thêm lỗi mới so với hiện trạng
- Dừng hỏi anh: Không (không push, không triển khai)

## Đối chiếu brief
| Mục trong brief | Gói |
|-----------------|-----|
| Lên đơn 1A, tổng tiền trên nút, đầu màn một dòng | 1, 2a, 2b |
| Bỏ Không lưu, hỏi lại khi thoát | 4 |
| Món làm thêm | 3 |
| Lịch âm, lịch Tuần mẫu A | 6 |
| Tổng quan của chủ, của thợ | 7 |
| Thu tiền buộc chọn, ẩn Chốt quỹ | 5 |
| Danh sách đơn, lỗi nhỏ 4/12 | 1, 8 |
| Giữ nguyên Lịch Ngày, tab Danh sách, bộ màu | 6 (không đụng `DayTimeline`, `GroupedList`) |
| Ghi quyết định thay S14, S29, S52 | 9 |
| Tiêu chí: một chạm thêm combo, Đá không gõ, chưa chọn cách thu không lưu, QR còn hiện | 2a, 3, 5 |
| Tiêu chí: thử iPhone thật, so lại số sau 2 tuần | 9 ghi thành việc còn lại, chưa làm được trong đợt này |

## Rủi ro
- Dòng đơn chuyển xuống dưới danh sách chọn: Linh, Nhung lên đơn hộ có thể không thấy thợ → hàng chọn thợ luôn hiện với hai người này.
- Bỏ "Không lưu" làm mất đường tới Huỷ đơn của đơn Đang làm → gói 4 thêm lối "Xem đơn, huỷ đơn".
- `useBlocker` chặn nhầm khi lưu xong chuyển màn → chỉ chặn khi còn khác bản đã lưu, thử cả ba đường.
- `counts` thêm một câu truy vấn mỗi lần tải danh sách đơn → một câu gộp, dùng luật đọc đã tăng tốc ở S66.
- Bản này triển khai cùng migration 0038 (S66) nếu app thật chưa chạy S66 → nhắc sao lưu DB trước.

## Giả định
- Nhắc Ra ca từ 30 phút trước giờ đóng cửa, chỉ trong app, không gửi thông báo đẩy.
- Mức tiền gợi ý là số tròn phổ biến, không phải giá quán quy định; luôn có Số khác.
- Ẩn hết số dư quỹ ở Tổng quan (không chỉ nút Chốt quỹ); số dư vẫn xem ở Sổ tiền.
- Khi Linh tạo nhóm "Làm thêm", danh sách mặc định biến mất hoàn toàn để đúng bộ món quán muốn.

## Phản biện
Vòng 1 (26/12/2026): 14 lỗi, 1 nghiêm trọng. Đã kiểm với code, nhận cả 14 và sửa kế hoạch; 3 lỗi đụng phạm vi (món làm thêm, lịch Tuần, số Đã thu) lấy phương án gần cái đang có nhất. Vòng 2 (26/12/2026): 6 lỗi, không có lỗi nghiêm trọng, nhận cả 6 và sửa kế hoạch; phần `withCounts` của gói 1 đã sửa lại trong code. Chi tiết: ./review.md

## Nhật ký triển khai
- 26/12 00:26 · ☑ Gói 1
- 26/12 00:27 · ☑ Gói 5 · chạy thật cùng gói 2a
- 26/12 00:29 · ☑ Gói 6
- 26/12 00:34 · ☑ Gói 2a · chạy thật luôn hộp thu của gói 5: đạt
- 26/12 00:36 · ☑ Gói 2b · nút Áp thợ đặt ở Trong đơn để ô món không bị đẩy
- 26/12 00:37 · ☑ Gói 3 · bảng chọn đặt ở ExtraSheet.tsx, dùng lại ô mức tiền của PriceSheet
- 26/12 00:39 · ☑ Gói 4 · thêm: món đã có ở Làm thêm không lặp lại ở Hay dùng
- 26/12 00:42 · ☑ Gói 7 · Khách sắp tới bỏ khách đang làm (đã có đơn)
- 26/12 00:44 · ☑ Gói 8
- 26/12 00:55 · ☑ Gói 9 · 557/557 test, 280 lượt màn không tràn
- 26/12 00:55 · Hoàn thành · 10 gói · lint, typecheck, build, 557 test đạt
