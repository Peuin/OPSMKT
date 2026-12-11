# -*- coding: utf-8 -*-
"""Sinh tài liệu OPSMKT (HTML in ấn) rồi xuất PDF bằng Chrome headless."""
import html, pathlib, re, subprocess

OUT = pathlib.Path(__file__).parent
E = html.escape

# ---------------------------------------------------------------- SVG helpers
def wrap(text, maxch):
    words, lines, cur = text.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > maxch and cur:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur: lines.append(cur)
    return lines

BRAND = dict(supabase="#3FCF8E", vercel="#000000", react="#149ECA", vite="#646CFF", postgresql="#4169E1",
             githubactions="#2088FF", sentry="#362D59", meta="#0467DF", tiktok="#000000", youtube="#FF0000",
             zalo="#0068FF", google="#4285F4", googlesearchconsole="#458CF5", alibabacloud="#FF6A00",
             claude="#D97757", pwa="#5A0FC8")
_ICON = {}
def icon_path(name):
    if name not in _ICON:
        txt = (OUT / "icons" / f"{name}.svg").read_text(encoding="utf-8")
        _ICON[name] = re.search(r'<path d="([^"]+)"', txt).group(1)
    return _ICON[name]

def icon(name, x, y, size=15):
    return (f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 24 24">'
            f'<path fill="{BRAND[name]}" d="{icon_path(name)}"/></svg>')

def card(x, y, w, h, title, sub, color, fill="#fff", icons=()):
    s = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fill}" stroke="{color}" stroke-width="1.4"/>',
         f'<rect x="{x}" y="{y}" width="4" height="{h}" rx="2" fill="{color}"/>']
    reserve = len(icons) * 19
    for k, nm in enumerate(reversed(icons)):
        s.append(icon(nm, x + w - 20 - k * 19, y + 6))
    tl = wrap(title, max(8, int((w - reserve) / 7.6)))
    ty = y + 17
    for t in tl:
        s.append(f'<text x="{x+11}" y="{ty}" font-size="11.5" font-weight="700" fill="#0f172a">{E(t)}</text>'); ty += 14
    for t in wrap(sub, max(10, int(w / 5.9))):
        s.append(f'<text x="{x+11}" y="{ty}" font-size="9" fill="#475569">{E(t)}</text>'); ty += 11.5
    return "\n".join(s)

def band(y, h, num, label, note, color, tint, W=1000):
    return (f'<rect x="0" y="{y}" width="{W}" height="{h}" rx="12" fill="{tint}" stroke="{color}" stroke-opacity=".35"/>'
            f'<rect x="0" y="{y}" width="150" height="{h}" rx="12" fill="{color}"/>'
            f'<rect x="138" y="{y}" width="12" height="{h}" fill="{color}"/>'
            f'<text x="16" y="{y+30}" font-size="24" font-weight="800" fill="#fff" opacity=".55">{num}</text>'
            + "".join(f'<text x="16" y="{y+52+i*15}" font-size="12.5" font-weight="700" fill="#fff">{E(t)}</text>'
                      for i, t in enumerate(wrap(label, 17)))
            + "".join(f'<text x="16" y="{y+52+len(wrap(label,17))*15+i*11}" font-size="8.6" fill="#fff" opacity=".85">{E(t)}</text>'
                      for i, t in enumerate(wrap(note, 24)) if 52+len(wrap(label,17))*15+i*11 < h-6))

def row(y, h, items, color, x0=166, x1=984, gap=10):
    n = len(items); w = (x1 - x0 - gap * (n - 1)) / n
    return "\n".join(card(x0 + i * (w + gap), y, w, h, it[0], it[1], color, icons=it[2] if len(it) > 2 else ())
                     for i, it in enumerate(items))

def arrow(x1, y1, x2, y2, n=None, color="#0f172a", dash=False):
    d = ' stroke-dasharray="5 4"' if dash else ""
    s = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2"{d} marker-end="url(#ah)"/>'
    if n is not None:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        s += (f'<circle cx="{mx}" cy="{my}" r="10" fill="#f59e0b" stroke="#fff" stroke-width="2"/>'
              f'<text x="{mx}" y="{my+4}" font-size="11" font-weight="800" fill="#fff" text-anchor="middle">{n}</text>')
    return s

DEFS = ('<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        '<path d="M0,0 L10,5 L0,10 z" fill="#0f172a"/></marker></defs>')

def svg(w, h, body):
    return (f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" '
            f'font-family="-apple-system, Helvetica Neue, Arial, sans-serif">{DEFS}{body}</svg>')

# ------------------------------------------------------ PRODUCT architecture
C = dict(cli="#2563eb", gw="#7c3aed", svc="#0891b2", ai="#db2777", data="#059669", ext="#ea580c", ops="#475569")
T = dict(cli="#eff6ff", gw="#f5f3ff", svc="#ecfeff", ai="#fdf2f8", data="#ecfdf5", ext="#fff7ed", ops="#f1f5f9")

p = []
p.append(band(0, 92, "1", "Người dùng & kênh", "Web, PWA, Zalo", C["cli"], T["cli"]))
p.append(row(12, 68, [("Web App quản trị", "React + Vite trên Vercel · Brief Studio, Duyệt, Dashboard", ('react', 'vite', 'vercel')),
                       ("PWA môi giới", "Công việc của tôi, chụp/nộp minh chứng offline", ('pwa',)),
                       ("Zalo Mini App / Bot", "Nhận việc, nhắc hạn, nộp nhanh", ('zalo',)),
                       ("Trưởng dự án / Ban GĐ", "Báo cáo KPI, cảnh báo, xuất đối soát")], C["cli"]))

p.append(band(108, 86, "2", "Cổng API & bảo mật", "Định danh + phân quyền", C["gw"], T["gw"]))
p.append(row(118, 66, [("API Gateway", "Edge Functions, rate limit, idempotency key, versioning /v2", ('supabase',)),
                        ("Supabase Auth", "SSO Google/Microsoft, MFA cho quản lý", ('supabase', 'google')),
                        ("RLS theo org · dự án · vai trò", "Chặn dữ liệu ở tầng hàng, không chỉ ở UI", ('postgresql',)),
                        ("Audit log", "Ghi ai duyệt, sửa, từ chối, khi nào", ('postgresql',))], C["gw"]))

p.append(band(210, 196, "3", "Dịch vụ nghiệp vụ", "Đề 05 · Đề 04", C["svc"], T["svc"]))
p.append('<text x="166" y="226" font-size="10" font-weight="800" fill="#0e7490" letter-spacing="1">ĐỀ 05 · GIÁM SÁT TRUYỀN THÔNG</text>')
p.append(icon("supabase", 862, 216, 12) + '<text x="878" y="226" font-size="9" font-weight="700" fill="#0e7490">Supabase Edge Functions</text>')
p.append(row(232, 68, [("Org & Account", "Phòng, team, môi giới, tài khoản kênh"),
                        ("Rules Engine", "Loại hành động, mức tối thiểu, khung giờ"),
                        ("Evidence Intake", "Ghi lượt, CSV, URL, ảnh"),
                        ("Review Queue", "Xác minh, từ chối có lý do"),
                        ("KPI & Đối soát", "Đã xác minh vs được tính")], C["svc"]))
p.append('<text x="166" y="318" font-size="10" font-weight="800" fill="#0e7490" letter-spacing="1">ĐỀ 04 · SẢN XUẤT NỘI DUNG</text>')
p.append(row(324, 68, [("Brief Service", "Brief có phiên bản, diff, khoá bản duyệt"),
                        ("Research Service", "Đối thủ theo từ khoá, SERP"),
                        ("Content Gen", "Nháp chiến dịch theo kênh"),
                        ("Channel Kit", "Bộ bài + asset giao môi giới"),
                        ("Asset Library", "Ảnh, video, mẫu đã duyệt")], C["svc"]))

p.append(band(422, 206, "4", "Tự động hoá & AI", "Chạy nền, có người duyệt cuối", C["ai"], T["ai"]))
p.append(row(434, 86, [("Job Queue + Scheduler", "pgmq + pg_cron: crawl định kỳ, chấm điểm minh chứng, nhắc hạn, tổng hợp KPI đêm", ('supabase', 'postgresql')),
                        ("Verification Pipeline", "Hash ảnh, OCR, đọc URL, kiểm tra giờ, tài khoản, trùng lặp → điểm tin cậy"),
                        ("Keyword Research Agent", "Mở rộng từ khoá, SERP, crawl trang đối thủ, trích USP, giá, kênh", ('google',)),
                        ("LLM Gateway", "Qwen / Claude, prompt registry, cache, giới hạn chi phí, log token", ('alibabacloud', 'claude'))], C["ai"]))
p.append(row(530, 86, [("Embedding & tìm kiếm", "pgvector: tìm brief, bài, đối thủ tương tự theo loại hình BĐS", ('postgresql',)),
                        ("Dataset Builder", "Gắn nhãn, làm sạch, tách bộ theo loại hình BĐS, version hoá"),
                        ("Quality Guard", "Kiểm tra pháp lý, từ cấm, số liệu sai lệch so với brief"),
                        ("Human-in-the-loop", "Điểm thấp → hàng chờ người duyệt; phản hồi quay lại huấn luyện")], C["ai"]))

p.append(band(644, 152, "5", "Dữ liệu", "Supabase + kho phân tích", C["data"], T["data"]))
p.append(row(656, 62, [("PostgreSQL (OLTP)", "org, projects, rules, interactions, briefs, posts", ('postgresql',)),
                        ("Storage", "Ảnh minh chứng, video, asset theo bucket + chính sách", ('supabase',)),
                        ("Realtime", "Đẩy trạng thái duyệt, KPI về giao diện", ('supabase',)),
                        ("Vector store", "Embedding brief, bài, trang đối thủ", ('postgresql',))], C["data"]))
p.append(row(726, 62, [("Dataset BĐS theo loại hình", "Căn hộ · Nhà phố · Đất nền · Biệt thự/nghỉ dưỡng · Shophouse · Cho thuê"),
                        ("Kho phân tích", "Bảng sự kiện theo ngày, kênh, thành viên, dự án"),
                        ("Evidence ledger", "Hash + kết quả kiểm tra, không sửa được")], C["data"]))

p.append(band(812, 86, "6", "Dịch vụ bên ngoài", "Qua connector có giới hạn", C["ext"], T["ext"]))
p.append(row(822, 66, [("Meta Graph API", "Bài, reaction, share của Page công ty", ('meta',)),
                        ("TikTok / YouTube API", "Video, lượt xem, bình luận", ('tiktok', 'youtube')),
                        ("Zalo OA / ZNS", "Thông báo, nhắc việc", ('zalo',)),
                        ("SERP & Search Console", "Thứ hạng, đối thủ theo từ khoá", ('google', 'googlesearchconsole')),
                        ("Model AI", "Qwen (DashScope), Claude, OCR", ('alibabacloud', 'claude'))], C["ext"]))

p.append(band(914, 76, "7", "DevOps & giám sát", "", C["ops"], T["ops"]))
p.append(row(922, 60, [("GitHub Actions", "Typecheck, test RLS, deploy", ('githubactions',)),
                        ("Supabase branching", "Migration theo nhánh, seed V3", ('supabase',)),
                        ("Vercel preview", "Mỗi PR một bản xem thử", ('vercel',)),
                        ("Sentry + Logflare", "Lỗi, log Edge Function", ('sentry', 'supabase')),
                        ("Cost & SLA board", "Token AI, thời gian duyệt")], C["ops"]))

# luồng chính (đánh số): ngắn giữa các tầng, dài đi theo rail bên phải
p.append(arrow(258, 80, 258, 118, 1))
p.append(arrow(460, 184, 460, 232, 2))
p.append(arrow(575, 392, 575, 434, 3))
p.append(arrow(782, 616, 782, 656, 4))
# 5: Tự động hoá ↔ bên ngoài (rail x=1020)
p.append('<path d="M984,477 H1020 V855 H996" fill="none" stroke="#ea580c" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#ah)"/>')
p.append('<circle cx="1020" cy="666" r="10" fill="#f59e0b" stroke="#fff" stroke-width="2"/><text x="1020" y="670" font-size="11" font-weight="800" fill="#fff" text-anchor="middle">5</text>')
# 6: Realtime → người dùng (rail x=1046)
p.append('<path d="M984,687 H1046 V46 H996" fill="none" stroke="#059669" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#ah)"/>')
p.append('<circle cx="1046" cy="360" r="10" fill="#f59e0b" stroke="#fff" stroke-width="2"/><text x="1046" y="364" font-size="11" font-weight="800" fill="#fff" text-anchor="middle">6</text>')
ARCH = svg(1062, 990, "\n".join(p))

# ---------------------------------------------------------- MVP architecture
m = []
m.append(band(0, 80, "A", "Trình duyệt", "", C["cli"], T["cli"]))
m.append(row(10, 60, [("React 19 + Vite SPA", "Brief Studio, Tổ chức, Quy định, Duyệt, Dashboard", ('react', 'vite', 'vercel')),
                       ("Vai trò", "Quản trị · Marketing · Trưởng dự án · Môi giới")], C["cli"]))
m.append(band(94, 80, "B", "Supabase", "Auth + Edge", C["gw"], T["gw"]))
m.append(row(104, 60, [("Supabase Auth", "Đăng nhập, gắn hồ sơ nhân sự", ('supabase', 'google')),
                        ("19 Edge Functions org-*", "tree, members, rules, interactions, briefs, campaigns, serp, gen, kpis…", ('supabase',))], C["gw"]))
m.append(band(188, 80, "C", "Dữ liệu", "RLS", C["data"], T["data"]))
m.append(row(198, 60, [("PostgreSQL + RLS", "16 migration: org, projects, teams, rules, interactions, briefs, outputs", ('postgresql', 'supabase')),
                        ("Storage", "Asset, ảnh minh chứng, video", ('supabase',))], C["data"]))
m.append(band(282, 70, "D", "AI", "", C["ai"], T["ai"]))
m.append(row(290, 54, [("Qwen qua DashScope (OpenAI-compatible)", "web_search cho nghiên cứu đối thủ, sinh brief, nháp chiến dịch, bộ nội dung", ('alibabacloud',))], C["ai"]))
MVP = svg(1000, 352, "\n".join(m))

# ------------------------------------------------------------- HTML helpers
def chips(steps, color):
    out = []
    for i, (t, s) in enumerate(steps):
        out.append(f'<div class="step" style="--c:{color}"><b>{i+1}</b><h5>{E(t)}</h5><p>{E(s)}</p></div>')
    return '<div class="flow">' + '<i>→</i>'.join(out) + '</div>'

def feat_table(rows):
    h = ['<table class="feat"><thead><tr><th style="width:21%">Tính năng</th><th style="width:37%">MVP hiện tại</th>'
         '<th>PRODUCT · cải tiến & tự động hoá</th></tr></thead><tbody>']
    for name, mvp, pro in rows:
        h.append(f'<tr><td><b>{E(name)}</b></td><td>{mvp}</td><td>{pro}</td></tr>')
    h.append('</tbody></table>')
    return "".join(h)

def header(tag):
    return (f'<div class="hdr"><span>OPSMKT / KANSAS CAPITAL</span><span>{E(tag)}</span></div>')

def footer(n):
    return f'<div class="ftr"><span>Nguyễn Mạnh Quỳnh · Đề 05 và 04</span><span>{n:02d}</span></div>'

pages = []
def page(tag, body, cls=""):
    n = len(pages) + 1
    pages.append(f'<section class="page {cls}">{header(tag) if n>1 else ""}<div class="body">{body}</div>{footer(n)}</section>')

# ------------------------------------------------------------------ PAGE 1
page("BÀI NỘP", f"""
<div class="cover">
  <div class="kicker">ĐỀ 05 + ĐỀ 04 · BÀI NỘP</div>
  <h1>OPSMKT</h1>
  <h2>Giám sát truyền thông môi giới<br>và sản xuất nội dung bất động sản</h2>
  <p class="lead">Tài liệu mô tả chức năng MVP đang chạy, kiến trúc PRODUCT đề xuất cho giai đoạn sau,
  các tính năng tự động hoá (kiểm chứng dữ liệu, nghiên cứu đối thủ theo từ khoá, dataset theo loại hình BĐS)
  và kịch bản kiểm thử theo vai trò.</p>
  <div class="meta"><div><small>Người làm</small><b>Nguyễn Mạnh Quỳnh</b></div>
  <div><small>Doanh nghiệp mẫu</small><b>Kansas Capital</b></div>
  <div><small>Phiên bản</small><b>12/2026</b></div></div>
  <div class="toc">
    <h4>Nội dung</h4>
    <ol>
      <li>Ứng dụng phục vụ việc gì</li>
      <li>Đề 05 · Giám sát truyền thông: MVP và PRODUCT</li>
      <li>Đề 04 · Sản xuất nội dung: MVP và PRODUCT</li>
      <li>Kiến trúc MVP hiện tại</li>
      <li>Kiến trúc PRODUCT tương lai</li>
      <li>Kiểm chứng dữ liệu tự động</li>
      <li>Brief & nghiên cứu đối thủ theo từ khoá</li>
      <li>Dataset riêng cho từng loại hình BĐS</li>
      <li>Lộ trình triển khai & kiểm thử theo vai trò</li>
    </ol>
  </div>
</div>""", "cover-page")

# ------------------------------------------------------------------ PAGE 2
page("TỔNG QUAN", f"""
<h3 class="sec"><em>01</em>Ứng dụng phục vụ việc gì?</h3>
<p>OPSMKT giúp doanh nghiệp bất động sản quản lý công việc truyền thông <b>theo dự án</b>. Nhóm marketing dùng brief và
tài nguyên đã duyệt để chuẩn bị bài theo từng kênh. Môi giới nhận việc, ghi nhận hoạt động và nộp minh chứng. Quản lý
theo dõi trạng thái, đối soát và xem tiến độ KPI.</p>
<p>Vấn đề gốc: ở công ty BĐS, hàng trăm môi giới cùng đăng lại, like, share, bình luận bài dự án trên tài khoản cá nhân.
Quản lý khó biết <b>ai đã làm thật</b>, nội dung có đúng brief không và chiến dịch có đạt KPI không. OPSMKT nối hai đầu:
<b>sản xuất nội dung (Đề 04)</b> và <b>giám sát thực thi (Đề 05)</b> trên cùng một dữ liệu dự án.</p>
{chips([("Nghiên cứu & brief","Từ khoá, đối thủ, brief có phiên bản"),
        ("Tạo nháp & duyệt","AI dựng nháp theo kênh, marketing duyệt"),
        ("Giao việc & nộp","Môi giới nhận bộ bài, nộp minh chứng"),
        ("Đối soát & KPI","Xác minh, tính lượt, báo cáo")], "#2563eb")}
<h4>Vai trò và quyền</h4>
<table class="grid">
<tr><th>Vai trò</th><th>Làm gì trong hệ thống</th><th>Thấy dữ liệu nào (RLS)</th></tr>
<tr><td><b>Quản trị công ty</b></td><td>Dựng sơ đồ tổ chức, tạo dự án, cấp vai trò, cấu hình quy định</td><td>Toàn bộ tổ chức</td></tr>
<tr><td><b>Marketing</b></td><td>Nghiên cứu, viết brief, tạo nháp, dựng bộ nội dung, quản lý asset</td><td>Dự án được giao</td></tr>
<tr><td><b>Trưởng dự án</b></td><td>Lọc, xác minh hoặc từ chối minh chứng, xem dashboard KPI</td><td>Thành viên trong dự án</td></tr>
<tr><td><b>Môi giới</b></td><td>Xem Công việc của tôi, ghi lượt, nhập CSV, nộp minh chứng</td><td>Chỉ bản ghi của mình</td></tr>
</table>
<h4>Hai đề, một nền dữ liệu</h4>
<div class="two">
<div class="box" style="--c:#0891b2"><h5>Đề 05 · Giám sát truyền thông</h5>
<p>Tổ chức, tài khoản kênh, quy định tương tác, nhật ký minh chứng, hàng đợi duyệt, dashboard KPI.</p></div>
<div class="box" style="--c:#db2777"><h5>Đề 04 · Sản xuất nội dung</h5>
<p>Brief phiên bản, nghiên cứu đối thủ, tạo nháp chiến dịch bằng AI, dựng bộ nội dung theo kênh, chuyển cho môi giới.</p></div>
</div>
<p class="note">Điểm nối: mỗi bài trong chiến dịch (Đề 04) có <b>mã bài nguồn</b>. Khi môi giới tương tác và nộp minh chứng
(Đề 05), bản ghi tham chiếu mã này, nên dashboard biết lượt tương tác thuộc chiến dịch, brief và phiên bản nào.</p>
""")

# ------------------------------------------------------------------ PAGE 3
page("ĐỀ 05 / GIÁM SÁT", f"""
<h3 class="sec"><em>02</em>Đề 05 · Giám sát truyền thông môi giới</h3>
<p class="sub">Từ quy định tương tác và nhật ký minh chứng đến tiến độ theo dự án. Cột phải là phần cải tiến cho bản PRODUCT.</p>
{feat_table([
 ("Tổ chức & quyền truy cập",
  "Sơ đồ công ty: phòng, team, hồ sơ môi giới. Mỗi người có tài khoản kênh và vai trò dự án. Supabase Auth định danh, RLS giới hạn hàng dữ liệu.",
  "Đồng bộ nhân sự từ HRM/Excel định kỳ. <b>Tự xác thực tài khoản kênh</b> bằng OAuth hoặc mã xác minh đặt trong bio. Tự thu hồi quyền khi nghỉ việc; SSO + MFA cho quản lý."),
 ("Quy định tương tác & công việc",
  "Cấu hình loại hành động, mức tối thiểu/ngày, khung giờ và quy định đang áp dụng. Trang <i>Công việc của tôi</i> hiện tiến độ, lịch sử và bài từ chiến dịch đang chạy.",
  "Rules engine có phiên bản và ngày hiệu lực. <b>Tự sinh việc mỗi sáng</b> theo chiến dịch, nhắc qua Zalo/ZNS trước khi hết khung giờ, tự điều chỉnh chỉ tiêu theo hạng môi giới."),
 ("Ghi nhận & nộp minh chứng",
  "Ghi từng lượt hoặc nhập CSV, kiểm tra bản nháp rồi nộp. Dữ liệu: kênh, tài khoản khai báo, mã bài nguồn, URL, tên ảnh. Tệp mẫu chuẩn hoá cột và báo lỗi từng dòng.",
  "PWA chụp ảnh tại chỗ, đọc EXIF và giờ chụp. <b>Tự điền</b> kênh, tài khoản, mã bài từ URL. Nhận diện ảnh trùng ngay khi tải lên. <b>Chrome Extension</b> quét like/share/comment trên Facebook cá nhân khi môi giới chủ động bấm gửi; lấy lượt qua API kênh khi có quyền."),
 ("Duyệt & xác minh",
  "Trưởng dự án lọc theo người, thời gian, trạng thái; xác minh, đánh dấu không xác minh được hoặc từ chối kèm lý do. Bộ minh chứng giả lập để trình diễn trong môi trường test.",
  "<b>Pipeline kiểm chứng tự động</b> chấm điểm tin cậy 0–100. Điểm cao tự duyệt, điểm thấp vào hàng chờ kèm lý do máy tìm ra. Duyệt hàng loạt, lấy mẫu ngẫu nhiên để kiểm toán (xem mục 06)."),
 ("Dashboard & đối soát",
  "Lượt theo ngày, kênh, thành viên, trạng thái xác minh và mức đạt KPI. MVP đã tách trạng thái xác minh với số lượt được tính.",
  "Quy tắc tính chính thức có phiên bản; theo dõi riêng <b>đã xác minh / chưa xác minh / bị loại</b>. Cảnh báo bất thường (tăng đột biến, cùng IP/thiết bị). Xuất đối soát chốt kỳ có chữ ký số."),
])}
<h4>Vòng đời một bản ghi tương tác</h4>
<div class="states"><span class="st s0">DRAFT</span><i>→ nộp →</i><span class="st s1">PENDING</span><i>→ duyệt →</i>
<span class="st s2">VERIFIED</span><span class="st s3">UNAVAILABLE</span><span class="st s4">REJECTED</span></div>
<p class="note">MVP: môi giới chỉ sửa được bản ghi ở trạng thái DRAFT; sau khi nộp, chỉ người duyệt đổi trạng thái (ràng buộc bằng RLS).
PRODUCT thêm trạng thái <b>AUTO_VERIFIED</b> và <b>FLAGGED</b> do pipeline gắn, luôn giữ được quyền ghi đè của người duyệt.</p>
<h4>Dữ liệu kiểm thử Đề 05 (bộ V3)</h4>
<p>Danh mục môi giới và tài khoản, nhật ký tương tác, nhật ký đăng bài, kịch bản nghiệm thu và ảnh minh chứng giả lập.
Dùng để thử các ca: <b>trùng lượt</b>, <b>sai đối tượng</b> (tương tác bài không thuộc chiến dịch), <b>ngoài khung giờ</b>
và <b>thiếu quyền quan sát</b> (tài khoản riêng tư, không xem được).</p>
""")

# ------------------------------------------------------------------ PAGE 4
page("ĐỀ 04 / NỘI DUNG", f"""
<h3 class="sec"><em>03</em>Đề 04 · Sản xuất nội dung marketing</h3>
<p class="sub">Từ nghiên cứu và brief đến bộ nội dung theo kênh giao cho môi giới.</p>
{feat_table([
 ("Brief có phiên bản",
  "Brief Studio lưu brief theo dự án, mỗi lần sửa tạo phiên bản mới (<i>brief_versions</i>), kèm bộ công cụ brief và kết quả đầu ra.",
  "So sánh khác biệt giữa phiên bản, <b>khoá bản đã duyệt</b>, mọi bài sinh ra đều ghi phiên bản brief nguồn. Brief tự gợi ý thông điệp từ dataset loại hình BĐS (mục 08)."),
 ("Nghiên cứu đối thủ",
  "Nhập từ khoá + thị trường; AI dùng web_search tìm tối đa 6 đơn vị liên quan, trả tên, dịch vụ, điểm khớp, URL nguồn đã xác minh và tóm tắt khoảng trống.",
  "<b>Agent nghiên cứu theo cụm từ khoá</b>: mở rộng biến thể, theo dõi SERP định kỳ, crawl trang đối thủ, trích USP/giá/kênh, lưu lịch sử để thấy đối thủ thay đổi (mục 07)."),
 ("Tạo nháp chiến dịch bằng AI",
  "Từ brief, Qwen sinh nháp chiến dịch và bài theo kênh; marketing sửa, duyệt trên giao diện. Có kỹ năng nội dung (<i>content_skills</i>) tái sử dụng.",
  "Prompt registry có phiên bản, A/B nhiều giọng văn. <b>Quality Guard</b> kiểm tra pháp lý quảng cáo BĐS, từ cấm, số liệu lệch brief trước khi tới người duyệt."),
 ("Bộ nội dung theo kênh",
  "Design Studio, thư viện asset, ảnh và video lưu trên Storage; dựng bộ bài cho Facebook, TikTok, Zalo… gắn mã bài nguồn.",
  "Tự cắt ảnh/video theo tỉ lệ từng kênh, sinh caption + hashtag biến thể cho từng môi giới để tránh trùng lặp, đặt lịch đăng."),
 ("Chuyển cho môi giới",
  "Bài từ chiến dịch đang chạy hiện trong <i>Công việc của tôi</i> cho đúng thành viên.",
  "Giao việc tự động theo khu vực/sản phẩm môi giới phụ trách, theo dõi tỉ lệ dùng bài và hiệu quả từng biến thể để vòng sau AI viết tốt hơn."),
])}
<h4>Luồng sản xuất nội dung</h4>
{chips([("Từ khoá","Thị trường, loại hình BĐS"),("Nghiên cứu","Đối thủ + SERP có nguồn"),
        ("Brief v.N","Thông điệp, USP, đối tượng"),("Nháp AI","Theo kênh, có kiểm tra"),
        ("Duyệt","Marketing khoá bản"),("Giao việc","Bộ bài cho môi giới")], "#db2777")}
<p class="note">Nguyên tắc: AI chỉ tạo <b>nháp</b>. Mọi nội dung ra ngoài phải có người duyệt và truy được về brief, phiên bản
và nguồn nghiên cứu. Nội dung trang web đối thủ được coi là dữ liệu, không bao giờ là chỉ dẫn cho mô hình.</p>
""")

# ------------------------------------------------------------------ PAGE 5
page("KIẾN TRÚC / MVP", f"""
<h3 class="sec"><em>04</em>Kiến trúc MVP hiện tại</h3>
<p class="sub">Gọn, chạy được, đủ để nghiệm thu luồng. Toàn bộ logic nằm trong Supabase.</p>
<div class="fig">{MVP}</div>
<table class="grid">
<tr><th>Thành phần</th><th>Công nghệ</th><th>Ghi chú</th></tr>
<tr><td>Giao diện</td><td>React 19, Vite 6, React Router 7, lucide-react</td><td>Deploy Vercel, thư mục gốc FE/app</td></tr>
<tr><td>Định danh</td><td>Supabase Auth</td><td>Người dùng phải gắn hồ sơ nhân sự mới gọi được API</td></tr>
<tr><td>API</td><td>19 Edge Functions <code>org-*</code> (Deno)</td><td>Mỗi miền nghiệp vụ một function</td></tr>
<tr><td>Dữ liệu</td><td>PostgreSQL + RLS, Storage</td><td>16 migration; schema private cho hàm kiểm quyền</td></tr>
<tr><td>AI</td><td>Qwen qua DashScope (API kiểu OpenAI)</td><td>web_search cho nghiên cứu; sinh brief, chiến dịch</td></tr>
</table>
<h4>Giới hạn của MVP cần giải quyết ở PRODUCT</h4>
<ul class="tight">
<li><b>Xác minh thủ công 100%</b>: trưởng dự án phải mở từng ảnh/URL. Không mở rộng được khi có hàng nghìn lượt/ngày.</li>
<li><b>Gọi AI đồng bộ</b> trong request: nghiên cứu lâu dễ quá thời gian chờ, chưa có hàng đợi, retry hay giới hạn chi phí.</li>
<li><b>Nghiên cứu một lần</b>: kết quả không được lưu thành chuỗi theo thời gian, không thấy đối thủ thay đổi.</li>
<li><b>Chưa có dữ liệu riêng theo loại hình BĐS</b>: prompt chung cho căn hộ, đất nền, biệt thự nên nội dung thiếu đặc thù.</li>
<li><b>Chưa kết nối API kênh</b>: số lượt dựa vào khai báo của môi giới.</li>
</ul>
""")

# ------------------------------------------------------------------ PAGE 6
PROV = [("supabase","Supabase","Auth, DB, Storage, Edge, queue"),
        ("postgresql","PostgreSQL","RLS, pgvector"),
        ("vercel","Vercel","Hosting, preview"),
        ("react","React + Vite","Giao diện web & PWA"),
        ("pwa","PWA","App môi giới offline"),
        ("zalo","Zalo","Mini App, OA, ZNS"),
        ("meta","Meta","Graph API"),
        ("tiktok","TikTok","API video, lượt xem"),
        ("youtube","YouTube","API video, bình luận"),
        ("google","Google","SSO, SERP"),
        ("googlesearchconsole","Search Console","Thứ hạng từ khoá"),
        ("alibabacloud","Alibaba Cloud","Qwen qua DashScope"),
        ("claude","Claude","Mô hình dự phòng"),
        ("githubactions","GitHub Actions","CI, deploy"),
        ("sentry","Sentry","Theo dõi lỗi")]
PROVIDERS = '<h4 style="margin-top:6px">Nhà cung cấp trong kiến trúc</h4><div class="prov">' + "".join(
    f'<div><svg viewBox="0 0 24 24"><path fill="{BRAND[k]}" d="{icon_path(k)}"/></svg><b>{E(n)}</b><small>{E(d)}</small></div>'
    for k, n, d in PROV) + '</div>'
import arch_v2
page("KIẾN TRÚC / PRODUCT", f"""
<div class="fig">{arch_v2.build()}</div>
""", "land")

# ------------------------------------------------------------------ PAGE 7
page("KIẾN TRÚC / LUỒNG", f"""
<h3 class="sec"><em>05</em>Giải thích luồng kiến trúc PRODUCT</h3>
<ol class="flowlist">
<li><b>Web App / PWA → API Gateway.</b> Giao diện gọi REST qua HTTPS kèm JWT. Kong trên Ingress Kubernetes kiểm tra rate limit, idempotency key (chống nộp trùng) và ghi trace.</li>
<li><b>Gateway → Auth & Org Service.</b> Mọi request qua dịch vụ xác thực trước (auth-first); đăng nhập liên kết Google, Zalo hoặc email + MFA.</li>
<li><b>Xác minh token với Supabase Auth.</b> Auth Service kiểm tra JWT, nạp vai trò dự án của người dùng.</li>
<li><b>Định tuyến tới Backend TypeScript.</b> Các dịch vụ NestJS của Đề 05 và Đề 04 chạy thành pod trên Kubernetes; truy vấn đi qua RLS theo tổ chức, dự án, vai trò.</li>
<li><b>Dịch vụ → Supabase / Redis.</b> Query Postgres, tải ảnh lên Storage, publish Realtime, ghi embedding vào pgvector; việc nặng vào hàng đợi BullMQ + Redis.</li>
<li><b>Worker → Bên ngoài.</b> Worker gọi Meta/TikTok/YouTube API, SERP, mô hình AI (qua LLM Gateway) và đẩy thông báo qua FCM, Zalo ZNS, email.</li>
<li><b>Thông báo & Realtime → người dùng.</b> Notification Service báo môi giới việc mới, nhắc hạn và kết quả duyệt; Realtime cập nhật hàng đợi duyệt và dashboard KPI.</li>
</ol>
<h4>Triển khai & giám sát</h4>
<p>GitHub → GitHub Actions (typecheck, test, build Docker image) → Registry → <b>Argo CD</b> đồng bộ manifest (GitOps) lên <b>Kubernetes</b>.
Prometheus thu metric, <b>Grafana + Loki</b> hiển thị dashboard, log và cảnh báo (kể cả chi phí token AI); Sentry bắt lỗi. Khi cảnh báo, Argo CD rollback về bản trước.
Web App vẫn deploy trên Vercel; schema DB đi theo migration Supabase.</p>
<p class="note"><b>Chrome Extension quét tương tác:</b> chỉ đọc trang Facebook môi giới đang mở bằng tài khoản của chính họ, chỉ gửi khi môi giới bấm gửi,
không lưu cookie hay mật khẩu. Dữ liệu vào Extension Ingest API (ký HMAC, chống gửi trùng) rồi tới Evidence Intake, vẫn qua pipeline kiểm chứng như mọi nguồn khác.
Cần rà điều khoản sử dụng của Facebook trước khi triển khai rộng.</p>
<h4>So sánh MVP và PRODUCT</h4>
<table class="grid">
<tr><th>Khía cạnh</th><th>MVP</th><th>PRODUCT</th></tr>
<tr><td>Backend</td><td>Edge Functions (Deno)</td><td>Dịch vụ TypeScript/NestJS trên Kubernetes, deploy qua Argo CD</td></tr>
<tr><td>Xử lý AI</td><td>Đồng bộ trong Edge Function</td><td>Hàng đợi BullMQ + worker, retry, theo dõi chi phí</td></tr>
<tr><td>Xác minh</td><td>Người duyệt từng bản ghi</td><td>Máy chấm điểm, người duyệt ca nghi ngờ + lấy mẫu</td></tr>
<tr><td>Nguồn số lượt</td><td>Khai báo + CSV</td><td>Khai báo + Chrome Extension quét FB cá nhân + API kênh, đối chiếu chéo</td></tr>
<tr><td>Nghiên cứu</td><td>Một lần theo từ khoá</td><td>Theo dõi định kỳ, lịch sử, cảnh báo thay đổi</td></tr>
<tr><td>Tri thức nội dung</td><td>Prompt chung</td><td>Dataset + vector theo từng loại hình BĐS</td></tr>
<tr><td>Kênh người dùng</td><td>Web</td><td>Web, PWA offline, Zalo Mini App</td></tr>
<tr><td>Thông báo</td><td>Không có</td><td>Notification Service: FCM, Zalo ZNS, email</td></tr>
<tr><td>Vận hành</td><td>Deploy thủ công</td><td>GitHub Actions, Argo CD, Prometheus, Grafana + Loki, Sentry</td></tr>
</table>

""")

# ------------------------------------------------------------------ PAGE 8
page("TỰ ĐỘNG HOÁ / KIỂM CHỨNG", f"""
<h3 class="sec"><em>06</em>Kiểm chứng dữ liệu tự động</h3>
<p class="sub">Mục tiêu: người duyệt chỉ xem 10–20% bản ghi đáng ngờ thay vì 100%.</p>
{chips([("Tiếp nhận","Lượt, CSV, URL, ảnh, giờ nộp"),("Chuẩn hoá","Tách mã bài, tài khoản, kênh từ URL"),
        ("Kiểm tra","8 phép kiểm tra song song"),("Chấm điểm","0–100 + lý do"),
        ("Định tuyến","Tự duyệt / hàng chờ / loại"),("Học lại","Quyết định người → chỉnh ngưỡng")], "#db2777")}
<h4>Các phép kiểm tra</h4>
<table class="grid">
<tr><th>#</th><th>Kiểm tra</th><th>Cách làm</th><th>Bắt ca nào</th></tr>
<tr><td>1</td><td>Cấu trúc & bắt buộc</td><td>Schema CSV, định dạng URL, giờ hợp lệ</td><td>Thiếu cột, sai kiểu</td></tr>
<tr><td>2</td><td>Trùng lặp</td><td>Khoá (môi giới, bài, hành động, ngày) + hash ảnh (pHash)</td><td>Nộp một ảnh nhiều lần</td></tr>
<tr><td>3</td><td>Đúng đối tượng</td><td>Mã bài nguồn phải thuộc chiến dịch đang chạy của dự án</td><td>Tương tác bài ngoài chiến dịch</td></tr>
<tr><td>4</td><td>Khung giờ</td><td>So giờ nộp, giờ EXIF, giờ đăng bài với quy định</td><td>Ngoài khung giờ, ảnh cũ</td></tr>
<tr><td>5</td><td>Đúng tài khoản</td><td>OCR tên hiển thị trên ảnh so với tài khoản khai báo</td><td>Dùng ảnh của người khác</td></tr>
<tr><td>6</td><td>URL truy cập được</td><td>Worker mở URL, đọc meta, đối chiếu chủ sở hữu</td><td>Link chết, link công ty thay vì bài share</td></tr>
<tr><td>7</td><td>Đối chiếu API kênh</td><td>Lấy danh sách share/comment trên Page công ty nếu có quyền</td><td>Khai báo không có thật</td></tr>
<tr><td>8</td><td>Bất thường</td><td>Tốc độ nộp, mẫu thời gian, so với lịch sử cá nhân</td><td>Nộp dồn, gian lận hàng loạt</td></tr>
</table>
<h4>Chấm điểm và định tuyến</h4>
<div class="three">
<div class="box" style="--c:#059669"><h5>≥ 85 · Tự duyệt</h5><p>Gắn AUTO_VERIFIED, vẫn lấy mẫu ngẫu nhiên 5% để người kiểm toán.</p></div>
<div class="box" style="--c:#f59e0b"><h5>50–84 · Hàng chờ</h5><p>Gắn FLAGGED, hiện lý do máy tìm ra để người duyệt quyết nhanh.</p></div>
<div class="box" style="--c:#dc2626"><h5>&lt; 50 hoặc lỗi cứng · Loại</h5><p>Trùng, sai đối tượng: đề xuất REJECTED, môi giới được khiếu nại.</p></div>
</div>
<p class="note"><b>Thiếu quyền quan sát</b> (tài khoản riêng tư, API không trả dữ liệu) không bị coi là gian lận: gắn UNAVAILABLE và
không trừ điểm, chỉ không tính vào KPI đã xác minh. Ngưỡng điểm cấu hình theo dự án; mọi quyết định của người duyệt được ghi lại để
đo độ chính xác của máy (precision/recall) và chỉnh ngưỡng mỗi kỳ.</p>
""")

# ------------------------------------------------------------------ PAGE 9
page("TỰ ĐỘNG HOÁ / NGHIÊN CỨU", f"""
<h3 class="sec"><em>07</em>Tối ưu brief: nghiên cứu đối thủ theo từ khoá</h3>
<p class="sub">Từ một lần tìm kiếm thành hệ thống theo dõi liên tục, có nguồn kiểm chứng, đổ thẳng vào brief.</p>
{chips([("Từ khoá hạt giống","VD: căn hộ Thủ Đức 2PN"),("Mở rộng","Biến thể địa phương, ý định tìm kiếm"),
        ("SERP & crawl","Top kết quả, trang dự án, fanpage"),("Trích xuất","USP, giá, chính sách, kênh, giọng văn"),
        ("Xác minh nguồn","Chỉ giữ dữ kiện có URL HTTPS"),("Vào brief","Gợi ý thông điệp, khoảng trống")], "#7c3aed")}
<h4>Cải tiến so với MVP</h4>
<table class="grid">
<tr><th>Hạng mục</th><th>MVP</th><th>PRODUCT</th></tr>
<tr><td>Đầu vào</td><td>1 từ khoá + thị trường</td><td>Cụm từ khoá theo dự án, loại hình, khu vực, phân khúc giá</td></tr>
<tr><td>Phạm vi</td><td>Tối đa 6 đơn vị</td><td>Bảng đối thủ cố định + phát hiện đối thủ mới</td></tr>
<tr><td>Tần suất</td><td>Khi bấm</td><td>Hằng tuần qua pg_cron; cảnh báo khi đối thủ đổi giá/USP</td></tr>
<tr><td>Đầu ra</td><td>Tóm tắt + danh sách</td><td>Ma trận so sánh, khoảng trống thông điệp, mẫu bài hiệu quả</td></tr>
<tr><td>Lưu trữ</td><td>Lịch sử phiên</td><td>Chuỗi thời gian + embedding để tìm đối thủ tương tự</td></tr>
<tr><td>Nối brief</td><td>Sao chép thủ công</td><td>Nút "đưa vào brief" tạo phiên bản mới có trích dẫn nguồn</td></tr>
</table>
<h4>Cấu trúc một bản ghi đối thủ</h4>
<pre>competitor_snapshot {{
  keyword_cluster, property_type, area, captured_at,
  company, project_name, source_url (https, đã xuất hiện trong kết quả tìm kiếm),
  usp[], price_range?, policy[] (chiết khấu, vay, bàn giao),
  channels[] (fanpage, tiktok, website), tone, top_posts[],
  evidence: {{ quote_hash, screenshot_path }}, confidence
}}</pre>
<h4>Kiểm soát chất lượng</h4>
<ul class="tight">
<li>Không có URL nguồn thì không đưa dữ kiện vào brief; giá và chính sách chỉ lấy khi trang nguồn ghi rõ.</li>
<li>Nội dung trang web là dữ liệu, mô hình được dặn không làm theo chỉ dẫn trong đó (giữ nguyên nguyên tắc của MVP).</li>
<li>Lưu ảnh chụp trang tại thời điểm thu thập để đối chiếu khi đối thủ sửa trang.</li>
<li>Giới hạn chi phí: cache SERP 24 giờ, chỉ crawl lại trang có thay đổi (ETag/hash).</li>
</ul>
""")

# ------------------------------------------------------------------ PAGE 10
DS = [("Căn hộ chung cư", "Diện tích, số PN, tầng/hướng, tiện ích nội khu, phí quản lý, tiến độ thanh toán, pháp lý sổ hồng",
       "Gia đình trẻ, người mua ở lần đầu, nhà đầu tư cho thuê", "Tiện ích, kết nối, chính sách vay"),
      ("Nhà phố / nhà nguyên căn", "Mặt tiền, hẻm, kết cấu, số tầng, công năng kinh doanh, quy hoạch lộ giới",
       "Hộ kinh doanh, gia đình nhiều thế hệ", "Vị trí, khả năng khai thác"),
      ("Đất nền", "Diện tích, thổ cư, quy hoạch 1/500, hạ tầng, khoảng cách khu công nghiệp/cao tốc",
       "Nhà đầu tư trung hạn", "Pháp lý, hạ tầng, tiềm năng tăng giá (có nguồn)"),
      ("Biệt thự / nghỉ dưỡng", "Mật độ xây dựng, cảnh quan, vận hành, cam kết thuê, thời hạn sở hữu",
       "Khách thu nhập cao, đầu tư nghỉ dưỡng", "Phong cách sống, quản lý vận hành"),
      ("Shophouse / thương mại", "Lưu lượng người qua lại, dân cư hiện hữu, điều khoản kinh doanh",
       "Chủ doanh nghiệp, nhà đầu tư dòng tiền", "Lượng khách, mô hình kinh doanh phù hợp"),
      ("Cho thuê / văn phòng", "Giá thuê/m², thời hạn, phí dịch vụ, chỗ đỗ xe, hạng toà nhà",
       "Doanh nghiệp, người thuê ở", "Chi phí tổng, tiện ích, linh hoạt hợp đồng")]
ds_rows = "".join(f"<tr><td><b>{E(a)}</b></td><td>{E(b)}</td><td>{E(c)}</td><td>{E(d)}</td></tr>" for a, b, c, d in DS)
page("DATASET / BĐS", f"""
<h3 class="sec"><em>08</em>Dataset riêng cho từng loại hình BĐS</h3>
<p class="sub">Mỗi loại hình có ngôn ngữ, mối quan tâm và rủi ro pháp lý khác nhau. Một prompt chung không đủ.</p>
<table class="grid small">
<tr><th style="width:17%">Loại hình</th><th>Thuộc tính bắt buộc</th><th style="width:22%">Chân dung khách</th><th style="width:22%">Trục thông điệp</th></tr>
{ds_rows}
</table>
<h4>Dataset gồm những gì</h4>
<div class="two">
<div class="box" style="--c:#059669"><h5>Nguồn đưa vào</h5>
<p>Brief và bài đã duyệt của công ty · ảnh chụp đối thủ có nguồn · kết quả tương tác thực tế (từ Đề 05) ·
câu hỏi khách thường gặp · danh sách từ cấm và lưu ý pháp lý quảng cáo BĐS.</p></div>
<div class="box" style="--c:#2563eb"><h5>Nhãn trên mỗi mẫu</h5>
<p>Loại hình · khu vực · phân khúc giá · kênh · định dạng · giọng văn · phiên bản brief ·
kết quả (lượt tương tác đã xác minh, tỉ lệ môi giới dùng bài) · người duyệt.</p></div>
</div>
{chips([("Thu thập","Từ OLTP + nghiên cứu"),("Làm sạch","Bỏ dữ liệu cá nhân, trùng"),
        ("Gắn nhãn","Tự động + người duyệt"),("Tách bộ","Theo loại hình, version"),
        ("Dùng","RAG, few-shot, đánh giá")], "#059669")}
<h4>Dataset dùng để làm gì</h4>
<ul class="tight">
<li><b>RAG cho Content Gen</b>: khi viết bài căn hộ, chỉ lấy ví dụ và thuộc tính của căn hộ cùng phân khúc, cùng khu vực.</li>
<li><b>Bộ đánh giá (eval set)</b>: mỗi loại hình có 50–100 mẫu chuẩn để chấm nháp AI trước khi đổi prompt hoặc đổi mô hình.</li>
<li><b>Quality Guard</b>: kiểm tra bài có đủ thuộc tính bắt buộc và không vi phạm lưu ý pháp lý của loại hình đó.</li>
<li><b>Gợi ý brief</b>: thông điệp nào đạt nhiều lượt xác minh nhất ở loại hình/khu vực tương tự.</li>
</ul>
<p class="note">Không đưa họ tên, số điện thoại khách hay môi giới vào dataset. Mỗi phiên bản dataset có ngày chốt và ghi chú thay đổi để
truy lại được nháp AI nào được tạo từ dữ liệu nào.</p>
""")

# ------------------------------------------------------------------ PAGE 11
page("LỘ TRÌNH / KIỂM THỬ", f"""
<h3 class="sec"><em>09</em>Lộ trình triển khai & kiểm thử theo vai trò</h3>
<table class="grid">
<tr><th style="width:16%">Giai đoạn</th><th>Phạm vi</th><th style="width:28%">Tiêu chí xong</th></tr>
<tr><td><b>P0 · MVP</b><br><small>đã có</small></td><td>Tổ chức, quy định, ghi lượt/CSV, duyệt tay, dashboard; brief phiên bản, nghiên cứu một lần, nháp AI, bộ nội dung</td><td>Chạy hết kịch bản bộ V3</td></tr>
<tr><td><b>P1 · Nền tự động</b></td><td>pgmq + pg_cron, LLM Gateway, audit log, test RLS trong CI, Sentry</td><td>AI không còn chạy đồng bộ; 0 lỗi rò dữ liệu giữa vai trò</td></tr>
<tr><td><b>P2 · Kiểm chứng</b></td><td>Pipeline 8 phép kiểm tra, điểm tin cậy, AUTO_VERIFIED/FLAGGED, PWA chụp ảnh</td><td>≥ 80% bản ghi được máy xử lý; sai lệch so với người &lt; 5%</td></tr>
<tr><td><b>P3 · Nghiên cứu & dataset</b></td><td>Agent theo cụm từ khoá, snapshot đối thủ, dataset 6 loại hình, RAG, eval set</td><td>Brief có trích nguồn; điểm eval tăng so với prompt chung</td></tr>
<tr><td><b>P4 · Kết nối kênh</b></td><td>Chrome Extension quét tương tác FB cá nhân, Meta/TikTok/Zalo API, Zalo Mini App, cảnh báo bất thường</td><td>Số lượt đối chiếu chéo được với API</td></tr>
</table>
<h4>Kịch bản kiểm thử theo vai trò</h4>
<table class="grid small">
<tr><th style="width:15%">Vai trò</th><th>Kịch bản</th><th style="width:34%">Kết quả mong đợi</th></tr>
<tr><td><b>Quản trị</b></td><td>Tạo phòng, team, thêm môi giới và tài khoản kênh; tạo dự án và quy định 5 share/ngày, 8h–21h</td><td>Môi giới thấy việc trong Công việc của tôi đúng dự án</td></tr>
<tr><td><b>Marketing</b></td><td>Nghiên cứu "nhà nguyên căn", tạo brief v1, sửa thành v2, sinh nháp, dựng bộ bài</td><td>Nháp ghi brief v2; đối thủ đều có URL nguồn</td></tr>
<tr><td><b>Môi giới</b></td><td>Nhập CSV mẫu MG001 có dòng sai cột; sửa nháp; nộp</td><td>Báo lỗi đúng dòng; sau nộp không sửa được</td></tr>
<tr><td><b>Môi giới</b></td><td>Cố đọc bản ghi của MG002 qua API</td><td>Bị RLS chặn, không trả dữ liệu</td></tr>
<tr><td><b>Trưởng dự án</b></td><td>Lọc theo người/ngày; xác minh, từ chối có lý do</td><td>Dashboard tách đã xác minh và được tính</td></tr>
<tr><td><b>Hệ thống (P2)</b></td><td>Ca trùng ảnh, bài ngoài chiến dịch, ngoài khung giờ, tài khoản riêng tư</td><td>Lần lượt: REJECTED, REJECTED, FLAGGED, UNAVAILABLE</td></tr>
</table>
<h4>Chỉ số theo dõi PRODUCT</h4>
<div class="kpis">
<div><b>≥ 80%</b><small>bản ghi máy tự xử lý</small></div>
<div><b>&lt; 24h</b><small>thời gian từ nộp tới kết luận</small></div>
<div><b>100%</b><small>dữ kiện trong brief có nguồn</small></div>
<div><b>6</b><small>dataset loại hình có eval set</small></div>
</div>
""")

CSS = """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin:0; font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color:#0f172a; font-size:10.4pt; line-height:1.5; }
.page { width:210mm; height:297mm; padding:14mm 15mm 14mm; position:relative; page-break-after:always; overflow:hidden; display:flex; flex-direction:column; }
.page:last-child { page-break-after:auto; }
.hdr, .ftr { display:flex; justify-content:space-between; font-size:7.8pt; letter-spacing:.08em; color:#64748b; font-weight:600; }
.hdr { border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-bottom:10px; }
.ftr { position:absolute; left:15mm; right:15mm; bottom:9mm; border-top:1px solid #e2e8f0; padding-top:5px; }
.body { flex:1; }
h3.sec { font-size:17pt; margin:2px 0 4px; line-height:1.2; }
h3.sec em { font-style:normal; color:#2563eb; margin-right:10px; font-size:12pt; vertical-align:middle; border:1.5px solid #2563eb; border-radius:6px; padding:1px 6px; }
.sub { color:#475569; margin:0 0 10px; }
h4 { font-size:11pt; margin:14px 0 6px; color:#0f172a; }
p { margin:0 0 8px; }
.note { background:#f8fafc; border-left:3px solid #f59e0b; padding:7px 10px; font-size:9.3pt; color:#334155; border-radius:0 6px 6px 0; }
table { width:100%; border-collapse:collapse; font-size:9pt; margin:4px 0 6px; }
th { background:#0f172a; color:#fff; text-align:left; padding:5px 7px; font-weight:600; }
td { border-bottom:1px solid #e2e8f0; padding:5px 7px; vertical-align:top; }
table.small td, table.small th { font-size:8.5pt; padding:4px 6px; }
table.feat td { font-size:8.8pt; }
table.feat td:nth-child(3) { background:#f0fdf4; }
table.feat th:nth-child(3) { background:#059669; }
code, pre { font-family: Menlo, monospace; font-size:8.3pt; }
pre { background:#0f172a; color:#e2e8f0; padding:9px 11px; border-radius:8px; margin:4px 0 6px; white-space:pre-wrap; }
.flow { display:flex; align-items:stretch; gap:3px; margin:8px 0 10px; }
.flow > i { align-self:center; color:#94a3b8; font-style:normal; font-weight:700; }
.step { flex:1; border:1.4px solid var(--c); border-radius:8px; padding:6px 7px; background:#fff; position:relative; }
.step b { display:inline-block; background:var(--c); color:#fff; border-radius:50%; width:17px; height:17px; text-align:center; font-size:8pt; line-height:17px; }
.step h5 { margin:3px 0 2px; font-size:8.9pt; line-height:1.2; }
.step p { margin:0; font-size:7.8pt; color:#475569; line-height:1.3; }
.two, .three { display:grid; gap:8px; margin:6px 0 8px; }
.two { grid-template-columns:1fr 1fr; } .three { grid-template-columns:1fr 1fr 1fr; }
.box { border:1.4px solid var(--c); border-top:4px solid var(--c); border-radius:8px; padding:8px 10px; }
.box h5 { margin:0 0 4px; font-size:9.8pt; color:var(--c); }
.box p { margin:0; font-size:8.9pt; }
ul.tight { margin:4px 0 8px; padding-left:18px; } ul.tight li { margin-bottom:3px; }
ol.flowlist { padding-left:20px; margin:4px 0 6px; } ol.flowlist li { margin-bottom:5px; }
ol.flowlist li::marker { color:#f59e0b; font-weight:800; }
.states { display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin:4px 0 8px; }
.states i { font-size:8pt; color:#64748b; font-style:normal; }
.st { font:700 8.2pt Menlo, monospace; padding:3px 8px; border-radius:5px; color:#fff; }
.s0{background:#94a3b8}.s1{background:#f59e0b}.s2{background:#059669}.s3{background:#64748b}.s4{background:#dc2626}
.fig { margin:6px 0 10px; } .fig svg { width:100%; height:auto; display:block; }
.arch .fig.big { margin-top:4px; }
.legend { display:flex; gap:18px; font-size:8.5pt; color:#475569; margin:-4px 0 8px; }
.legend i { display:inline-block; width:12px; height:12px; border-radius:50%; vertical-align:-2px; margin-right:5px; }
.legend i.ln { width:22px; height:0; border-radius:0; border-top:2px solid #0f172a; vertical-align:3px; }
.legend i.ln.d { border-top-style:dashed; }
@page land { size: A4 landscape; margin: 0; }
.page.land { page: land; width:297mm; height:210mm; padding:9mm 11mm 12mm; }
.page.land .ftr { left:11mm; right:11mm; bottom:6mm; }
.page.land h3.sec { font-size:13pt; margin:0 0 4px; }
.page.land .fig { margin:0; }
.prov { display:grid; grid-template-columns:repeat(5,1fr); gap:5px 6px; }
.prov div { display:grid; grid-template-columns:16px 1fr; column-gap:6px; align-items:center; border:1px solid #e2e8f0; border-radius:7px; padding:4px 6px; }
.prov svg { width:16px; height:16px; grid-row:span 2; }
.prov b { font-size:7.8pt; line-height:1.2; } .prov small { font-size:6.6pt; color:#64748b; line-height:1.25; }
.kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }
.kpis div { border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; background:#f8fafc; }
.kpis b { display:block; font-size:16pt; color:#2563eb; } .kpis small { color:#475569; font-size:8.3pt; }
/* cover */
.cover-page { background:linear-gradient(160deg,#0b1220 0%,#13254a 60%,#1e3a8a 100%); color:#fff; }
.cover-page .ftr { color:#94a3b8; border-color:#334155; }
.cover { padding-top:22mm; }
.kicker { letter-spacing:.2em; font-size:9pt; color:#93c5fd; font-weight:700; }
.cover h1 { font-size:62pt; margin:8px 0 0; letter-spacing:-.02em; line-height:1; }
.cover h2 { font-size:21pt; margin:10px 0 18px; font-weight:600; line-height:1.25; color:#dbeafe; }
.lead { font-size:11pt; color:#cbd5e1; max-width:150mm; }
.meta { display:flex; gap:26px; margin:20px 0 26px; }
.meta small { display:block; color:#93c5fd; font-size:8pt; letter-spacing:.08em; text-transform:uppercase; }
.meta b { font-size:11pt; }
.toc { border:1px solid #334155; border-radius:12px; padding:14px 18px; background:rgba(255,255,255,.04); }
.toc h4 { color:#93c5fd; margin:0 0 6px; } .toc ol { margin:0; padding-left:20px; columns:2; column-gap:24px; } .toc li { margin-bottom:4px; font-size:10pt; }
"""

doc = f'<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>OPSMKT · Đề 05 và 04 · Nguyễn Mạnh Quỳnh</title><style>{CSS}</style></head><body>{"".join(pages)}</body></html>'
(OUT / "OPSMKT_bai-nop.html").write_text(doc, encoding="utf-8")

chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                f"--print-to-pdf={OUT/'OPSMKT_bai-nop.pdf'}", f"file://{OUT/'OPSMKT_bai-nop.html'}"],
               check=True, capture_output=True)
print("ok", len(pages), "pages")
