# TASK — Nạp bài đăng giả lập (3 chiến dịch × 4 kênh) lên Supabase qua MCP

## Mục tiêu
Ghi 3 chiến dịch và 12 bài đăng có link vào Supabase để giao diện project
hiện chỉ số theo kênh. SQL đã soạn sẵn, idempotent (chạy lại không nhân đôi):
`supabase/seed/demo_campaign_posts.sql`.

| Chiến dịch | Facebook | TikTok | YouTube | Zalo |
|---|---|---|---|---|
| Cảnh quan xanh | CP101 | CP102 | CP103 | CP104 |
| Tiện ích cộng đồng | CP201 | CP202 | CP203 | CP204 |
| Trải nghiệm cuối tuần | CP301 | CP302 | CP303 | CP304 |

Link dạng `https://example.invalid/company/CPxxx`. Mỗi bài: status `published`,
`metrics = {exposure:1, reach:1, engagement:1, replies:1, approval:"APPROVED"}`.

## ⚠️ Kiểm tra trước — project Supabase đích
- FE (`FE/app/.env`) và Supabase CLI (`supabase/.temp/project-ref`) dùng project
  **`uxdcubibxtmafdohqorn`** — nơi có bảng `projects/campaigns/posts` và project ALPHA/BETA.
- `.mcp.json` lại trỏ Supabase MCP vào **`pilojwhppygkeerhfelp`** (project khác).
- Phải chạy trên **`uxdcubibxtmafdohqorn`**. Nếu MCP không trỏ tới project đó thì
  dừng và hỏi người dùng, không chạy trên project khác.

## Các bước (Supabase MCP)
1. `list_tables` (schema `public`) trên `uxdcubibxtmafdohqorn`: xác nhận có
   `projects`, `campaigns`, `posts`.
2. `execute_sql`: `select code, name from public.projects order by code;`
   → xác nhận với người dùng project đích (mặc định **ALPHA**). Nếu khác ALPHA,
   sửa mã trong CTE `target` của file SQL trước khi chạy.
3. `execute_sql` với toàn bộ nội dung `supabase/seed/demo_campaign_posts.sql`.
4. Kiểm tra (mong đợi 3 dòng, mỗi dòng `posts = 4`, đủ Facebook/TikTok/YouTube/Zalo):
   ```sql
   select c.title, count(p.*) posts, string_agg(p.platform, ', ' order by p.platform) platforms
   from public.campaigns c join public.posts p on p.campaign_id = c.id
   join public.projects pr on pr.id = c.project_id
   where pr.code = 'ALPHA' and p.url like 'https://example.invalid/company/CP%'
   group by c.title order by c.title;
   ```

## Không làm
- Không đổi schema, không tạo migration, không sửa RLS.
- Không xoá hay sửa dữ liệu ALPHA/BETA đang có.
- Không dùng `apply_migration` cho dữ liệu này (đây là seed, không phải schema).

## Báo lại
Project đã ghi vào, số chiến dịch tạo mới hay đã có sẵn, kết quả câu kiểm tra ở bước 4.
