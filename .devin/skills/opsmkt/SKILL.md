---
name: opsmkt
description: Hướng dẫn phát triển và kiểm thử cho OPSMKT (FE Vite/React + BE Express TS + Supabase + extention Chrome MV3 tái sử dụng). Dùng khi code, review, kiểm thử hoặc lập task trong repo này.
---

# Quy tắc làm việc cho OPSMKT

## 1. Đọc trước khi làm

- `AGENTS.md` (root) — cấu trúc, port, quy tắc chung.
- `BE/AGENTS.md` — luồng module BE, bảo mật, hàng đợi.
- `tasks/TASK-*.md` liên quan đến tác vụ hiện tại.

## 2. Port dự án (khác PeuinProduct — không đổi ngược)

- BE `127.0.0.1:4001`, FE `http://localhost:5273`, Supabase local `54321+`.
- Extension suy ra env dev từ origin localhost → `http://127.0.0.1:4001`
  (`extention/core/security.js`). Manifest MV3 đã allowlist `4001`/`5273`.

## 3. FE (`FE/app`)

- React 19 + Vite 6 + React Router 7 + TypeScript. **Không cài Tailwind** —
  CSS tokens thuần trong `src/styles/tokens.css` (tomato `#ff4a1f`/`#c6361b`,
  Apple neutral `#f5f5f7`, Be Vietnam Pro).
- `main.is-mono` chuyển trang con sang trắng-đen; trang chủ giữ màu brand.
- `features/<feature>/{components,hooks,services}` gom theo nghiệp vụ;
  `components/` chỉ UI dùng chung; `services/` gọi `VITE_API_URL`.
- Kiểm tra: `npm run typecheck`, `npm run build` trong `FE/app`.

## 4. BE (`BE/`)

- Express 5 + Zod + `tsx`. Module: route → controller → service → repository →
  Supabase. Validate env ở `src/config/env.ts` khi khởi động.
- Job nền qua `pgmq`; không `setInterval`, không fire-and-forget.
- Storage driver `supabase` (mặc định) cần `SUPABASE_URL` + service-role ở server.
- Kiểm tra: `npm run typecheck`, `npm test` trong `BE/`.

## 5. extention/

- Chrome MV3 JS thuần tái sử dụng nguyên trạng. Không sửa/import file trùng
  `* 2.js`… `* 6.js`. Thêm quyền/origin trong `manifest.json` chỉ khi chức năng
  yêu cầu. Kiểm tra bằng load unpacked + luồng pair thật khi phần đó bị động.

## 6. Supbase/ + mcp/

- Migration SQL trong `Supbase/supabase/migrations/`, seed `seed.sql`;
  chạy CLI từ `Supbase/`. RLS bắt buộc cho dữ liệu client được phép truy cập.
- `mcp/` chỉ triển khai khi task cần; gọi BE, không sao chép nghiệp vụ.
