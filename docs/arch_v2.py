# -*- coding: utf-8 -*-
"""Sơ đồ kiến trúc PRODUCT dạng cột (Client → API → Dịch vụ → Supabase → Bên ngoài)."""
import html, pathlib, re

ICONS = pathlib.Path(__file__).parent / "icons"
E = html.escape

BRAND = dict(supabase="#3ECF8E", vercel="#000000", react="#149ECA", vite="#646CFF", postgresql="#4169E1",
             githubactions="#2088FF", sentry="#362D59", meta="#0467DF", tiktok="#000000", youtube="#FF0000",
             zalo="#0068FF", google="#4285F4", googlesearchconsole="#458CF5", alibabacloud="#FF6A00",
             claude="#D97757", pwa="#5A0FC8", github="#181717", deno="#000000", grafana="#F46800",
             typescript="#3178C6", argo="#EF7B4D", kubernetes="#326CE5", nestjs="#E0234E",
             nodedotjs="#5FA04E", firebase="#DD2C00", docker="#2496ED", prometheus="#E6522C", kong="#003459",
             nginx="#009639", redis="#FF4438", googlechrome="#4285F4")

C = dict(cli="#1d4ed8", api="#15803d", svc="#6d28d9", be="#db2777", ext="#0d9488", db="#1e40af",
         ops="#ea580c", mon="#2563eb", flow="#f59e0b", note="#7c3aed")

_cache = {}
def brand(name, x, y, s=22):
    if name not in _cache:
        t = (ICONS / f"{name}.svg").read_text(encoding="utf-8")
        _cache[name] = re.search(r'<path d="([^"]+)"', t).group(1)
    return (f'<svg x="{x}" y="{y}" width="{s}" height="{s}" viewBox="0 0 24 24">'
            f'<path fill="{BRAND[name]}" d="{_cache[name]}"/></svg>')

def lu(name, x, y, s=22, color="#0f172a", sw=2):
    key = "lu:" + name
    if key not in _cache:
        _cache[key] = (ICONS / "lucide" / f"{name}.svg").read_text(encoding="utf-8")
    return (f'<svg x="{x}" y="{y}" width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" color="{color}" stroke="{color}" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{_cache[key]}</svg>')

def ic(spec, x, y, s, color):
    kind, name = spec.split(":")
    return brand(name, x, y, s) if kind == "b" else lu(name, x, y, s, color)

def text(x, y, t, size=12, weight=400, color="#0f172a", anchor="start", italic=False):
    st = ' font-style="italic"' if italic else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{color}" '
            f'text-anchor="{anchor}"{st}>{E(t)}</text>')

def section(x, y, w, h, title, color, dashed=False, tint="#ffffff"):
    d = ' stroke-dasharray="7 5"' if dashed else ""
    pw = len(title) * 8.6 + 44
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{tint}" stroke="{color}" stroke-width="2.2"{d}/>'
            f'<rect x="{x + w/2 - pw/2}" y="{y - 16}" width="{pw}" height="32" rx="8" fill="{color}"/>'
            + text(x + w / 2, y + 6, title, 16, 700, "#fff", "middle"))

def card(x, y, w, h, icon, title, sub, color, chips=(), dashed=False, isz=26):
    d = ' stroke-dasharray="6 4"' if dashed else ""
    s = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="#fff" stroke="{color}" stroke-width="1.6"{d}/>']
    s.append(ic(icon, x + 11, y + h / 2 - isz / 2, isz, color))
    tx = x + 11 + isz + 10
    lines = [sub] if isinstance(sub, str) else list(sub)
    lines = [l for l in lines if l]
    total = 15 + 13 * len(lines)
    ty = y + h / 2 - total / 2 + 12
    s.append(text(tx, ty, title, 13.5, 700))
    for i, l in enumerate(lines):
        s.append(text(tx, ty + 15 + i * 13, l, 10.6, 400, "#475569"))
    for k, c in enumerate(reversed(chips)):
        s.append(brand(c, x + w - 24 - k * 21, y + 7, 16))
    return "".join(s)

MARK = ('<defs>'
        + "".join(f'<marker id="m{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
                  f'orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'
                  for k, c in dict(k="#0f172a", p=C["note"], o=C["flow"], g="#64748b").items())
        + '</defs>')

def path(d, kind="sync", end=True, start=False):
    st = dict(sync=("#0f172a", "", "k", 2), async_=("#0f172a", ' stroke-dasharray="7 5"', "k", 1.8),
              note=(C["note"], ' stroke-dasharray="3 4"', "p", 2.2), bus=("#64748b", ' stroke-dasharray="5 4"', "g", 1.6))[kind]
    m = (f' marker-end="url(#m{st[2]})"' if end else "") + (f' marker-start="url(#m{st[2]})"' if start else "")
    return f'<path d="{d}" fill="none" stroke="{st[0]}" stroke-width="{st[3]}"{st[1]}{m}/>'

def badge(x, y, n):
    return (f'<circle cx="{x}" cy="{y}" r="12" fill="{C["flow"]}" stroke="#fff" stroke-width="2"/>'
            + text(x, y + 4.5, str(n), 13, 800, "#fff", "middle"))

def label(x, y, lines, color="#15803d", anchor="start", size=11.5, weight=600):
    return "".join(text(x, y + i * 14, l, size, weight, color, anchor) for i, l in enumerate(lines))


def build():
    s = [MARK]
    # ---------------------------------------------------------------- title
    s.append(lu("house", 470, 14, 34, C["cli"], 2.2))
    s.append(text(515, 42, "OPSMKT — Kiến trúc hệ thống PRODUCT & luồng nghiệp vụ", 28, 800))

    # ------------------------------------------------------- 1. Users & client
    x, w = 20, 250
    s.append(section(x, 82, w, 520, "1. Người dùng & Client", C["cli"]))
    for k in range(3):
        s.append(lu("users", x + 72 + k * 36, 102, 34, C["cli"], 2.2))
    s.append(text(x + w / 2, 156, "Người dùng", 14, 700, "#0f172a", "middle"))
    s.append(text(x + w / 2, 172, "Quản trị · Marketing · Trưởng DA · Môi giới", 10.2, 400, "#475569", "middle"))
    s.append(path(f"M{x+w/2},178 V196"))
    s.append(f'<rect x="{x+14}" y="200" width="{w-28}" height="214" rx="10" fill="#eff6ff" stroke="{C["cli"]}" stroke-width="1.6"/>')
    s.append(lu("monitor", x + 26, 211, 26, C["cli"]))
    s.append(text(x + 62, 224, "Web App", 15, 800))
    s.append(text(x + 62, 239, "React 19 + Vite · Vercel", 10.6, 400, "#475569"))
    s.append(brand("react", x + 168, 213, 15) + brand("vite", x + 187, 213, 15) + brand("vercel", x + 206, 213, 14))
    for i, t in enumerate(["Brief Studio", "Nghiên cứu đối thủ", "Hàng đợi duyệt", "Dashboard KPI", "Quy định & tổ chức"]):
        yy = 252 + i * 31
        s.append(f'<rect x="{x+26}" y="{yy}" width="{w-52}" height="25" rx="6" fill="#fff" stroke="#93c5fd"/>')
        s.append(text(x + w / 2, yy + 17, t, 11.5, 500, "#0f172a", "middle"))
    s.append(card(x + 14, 422, w - 28, 44, "b:pwa", "PWA môi giới", "Công việc của tôi · nộp offline", C["cli"], isz=24))
    s.append(card(x + 14, 472, w - 28, 40, "b:zalo", "Zalo Mini App", "Nhận việc, nhắc hạn", C["cli"], isz=24))

    # ------------------------------------------------------------ 2. API layer
    x2, w2 = 300, 215
    s.append(section(x2, 82, w2, 520, "2. API Layer", C["api"]))
    s.append(f'<rect x="{x2+12}" y="104" width="{w2-24}" height="262" rx="10" fill="#f0fdf4" stroke="{C["api"]}" stroke-width="1.6"/>')
    s.append(lu("cloud-upload", x2 + 22, 114, 34, C["api"], 2.2))
    s.append(text(x2 + 64, 128, "API Gateway", 15.5, 800))
    s.append(text(x2 + 64, 143, "Kong · Ingress trên K8s", 10.4, 500, C["api"]))
    s.append(brand("kong", x2 + 64, 149, 14) + brand("nginx", x2 + 82, 149, 14) + brand("kubernetes", x2 + 100, 149, 14))
    s.append(f'<rect x="{x2+22}" y="172" width="{w2-44}" height="184" rx="8" fill="#fff" stroke="#86efac"/>')
    for i, (icn, t) in enumerate([("key-round", "Xác thực JWT"), ("gauge", "Rate limiting"),
                                  ("shield-check", "Idempotency key"), ("route", "Định tuyến /v2"),
                                  ("scroll-text", "Audit log & tracing")]):
        yy = 180 + i * 35
        s.append(lu(icn, x2 + 32, yy + 3, 20, C["api"]))
        s.append(text(x2 + 62, yy + 18, t, 12, 500))
    s.append(f'<rect x="{x2+12}" y="378" width="{w2-24}" height="132" rx="10" fill="#fff" stroke="{C["note"]}" stroke-width="1.6" stroke-dasharray="6 4"/>')
    s.append(text(x2 + w2 / 2, 397, "Nhà cung cấp định danh", 12, 700, C["note"], "middle"))
    for i, (b, t) in enumerate([("b:google", "Google SSO"), ("b:zalo", "Zalo ID"), ("u:lock", "Email + MFA")]):
        yy = 405 + i * 34
        s.append(f'<rect x="{x2+26}" y="{yy}" width="{w2-52}" height="28" rx="6" fill="#fff" stroke="#cbd5e1"/>')
        s.append(ic(b if b.startswith("b") else "l:lock", x2 + 38, yy + 5, 18, C["note"]))
        s.append(text(x2 + 66, yy + 19, t, 11.5, 500))

    # Chrome extension quét tương tác FB cá nhân -> Ingest API
    s.append(card(x + 14, 522, w - 28, 66, "b:googlechrome", "Chrome Extension", ("Quét like/share/comment trên", "FB cá nhân · môi giới bấm gửi"), C["cli"], chips=("meta",), isz=26))
    s.append(card(x2 + 12, 522, w2 - 24, 66, "l:upload", "Extension Ingest API", ("Nhận lượt quét, ký HMAC,", "chống gửi trùng"), C["api"], isz=24))
    s.append(path(f"M{x+w-14},555 H{x2+12}", "sync"))
    s.append(label(x + w - 6, 548, ["Gửi lượt quét"], "#0f172a", size=10, weight=500))
    s.append(path(f"M{x2+w2-12},555 H557 V338 H579", "async_"))
    # REST arrow + flow 1
    s.append(path(f"M{x+w},300 H{x2}", "sync"))
    s.append(label(x + w + 4, 292, ["HTTPS"], "#0f172a", size=10.5))
    s.append(badge(x + w + 15, 318, 1))

    # ------------------------------------------------------- 3. Services
    x3, w3 = 545, 540
    s.append(section(x3, 82, w3, 560, "3. Backend TypeScript · NestJS trên K8s", C["svc"], tint="#fbfaff"))
    s.append(card(x3 + 120, 106, 300, 54, "l:lock", "Auth & Org Service", "Hồ sơ nhân sự, vai trò dự án", C["svc"], chips=("typescript", "nestjs")))
    s.append(badge(x3 + 132, 104, 2))
    # gateway -> auth
    s.append(path(f"M{x2+w2-12},134 H{x3+60} V133 H{x3+120}", "sync"))
    s.append(label(x2 + w2 + 6, 120, ["Chuyển tới Auth"], C["svc"], size=10.5))
    # auth -> route down
    s.append(path(f"M{x3+270},160 V186", "sync"))
    s.append(label(x3 + 282, 177, ["Đã xác thực → định tuyến theo vai trò (RLS)"], C["api"], size=10.5))
    s.append(badge(x3 + 255, 176, 4))
    # sub-columns
    L = x3 + 34; R = x3 + 300; cw = 226
    s.append(text(L, 206, "ĐỀ 05 · GIÁM SÁT", 11.5, 800, C["svc"]))
    s.append(text(R, 206, "ĐỀ 04 · NỘI DUNG", 11.5, 800, C["svc"]))
    s.append(path(f"M{x3+270},186 H{L-14} V{216+5*50+22}", "sync", end=False))
    s.append(path(f"M{x3+270},186 H{R-14} V{216+5*50+22}", "sync", end=False))
    left = [("l:building-2", "Org & tài khoản kênh", "Phòng, team, môi giới"),
            ("l:sliders-horizontal", "Rules Engine", "Hành động, mức tối thiểu"),
            ("l:upload", "Evidence Intake", "Lượt, CSV, URL, ảnh"),
            ("l:scan-search", "Verification Service", "Chấm điểm tin cậy 0–100"),
            ("l:list-checks", "Review Queue", "Xác minh / từ chối"),
            ("l:chart-column", "KPI & Đối soát", "Đã xác minh vs được tính")]
    right = [("l:file-text", "Brief Service", "Phiên bản, diff, khoá bản"),
             ("l:search", "Research Agent", "Đối thủ theo từ khoá"),
             ("l:sparkles", "Content Gen", "Nháp chiến dịch theo kênh"),
             ("l:shield-check", "Quality Guard", "Pháp lý, từ cấm, số liệu"),
             ("l:package", "Channel Kit", "Bộ bài giao môi giới"),
             ("l:image", "Asset Library", "Ảnh, video đã duyệt")]
    for i in range(6):
        yy = 216 + i * 50
        s.append(path(f"M{L-14},{yy+22} H{L}", "sync"))
        s.append(card(L, yy, cw, 44, left[i][0], left[i][1], left[i][2], C["svc"], isz=24))
        s.append(path(f"M{R-14},{yy+22} H{R}", "sync"))
        s.append(card(R, yy, cw, 44, right[i][0], right[i][1], right[i][2], C["svc"], isz=24))
    # workers
    wy = 530
    s.append(f'<rect x="{x3+14}" y="{wy}" width="{w3-28}" height="100" rx="10" fill="#fff" stroke="{C["svc"]}" stroke-width="1.6" stroke-dasharray="6 4"/>')
    s.append(text(x3 + 28, wy + 18, "TỰ ĐỘNG HOÁ & AI · chạy nền", 11.5, 800, C["svc"]))
    ww = (w3 - 28 - 4 * 10) / 3
    for k, (icn, t, sub, ch) in enumerate([
            ("l:timer", "Job Queue", ("BullMQ + Redis", "crawl, chấm điểm"), ()),
            ("l:brain", "LLM Gateway", ("Qwen · Claude", "cache, ngân sách token"), ()),
            ("l:bell-ring", "Notification", ("FCM · Zalo ZNS · email", "nhắc hạn, kết quả duyệt"), ())]):
        s.append(card(x3 + 24 + k * (ww + 10), wy + 26, ww, 64, icn, t, sub, C["svc"], chips=ch, isz=24))

    # ------------------------------------------------------ 4. Supabase
    x4, w4 = 1120, 232
    s.append(section(x4, 82, w4, 560, "4. Backend / Supabase", C["be"], tint="#fffafc"))
    be = [("b:supabase", "Supabase Auth", ("Users, roles, sessions",), ()),
          ("b:postgresql", "PostgreSQL + RLS", ("Dữ liệu nghiệp vụ chính",), ()),
          ("l:hard-drive", "Storage", ("Ảnh minh chứng, video,", "asset"), ("supabase",)),
          ("l:radio", "Realtime", ("Trạng thái duyệt, KPI",), ("supabase",)),
          ("l:layers", "pgvector", ("Embedding brief, đối thủ",), ("postgresql",)),
          ("b:redis", "Redis", ("Cache, session, hàng đợi",), ()),
          ("l:shield-check", "Migrations & Policies", ("Schema, RLS, seed V3",), ())]
    for i, (icn, t, sub, ch) in enumerate(be):
        yy = 106 + i * 76
        s.append(card(x4 + 14, yy, w4 - 28, 64, icn, t, sub, C["be"], chips=ch, isz=28))
    # auth service -> supabase auth (verify token)
    s.append(path(f"M{x3+420},126 H{x4+14}", "async_", start=True))
    s.append(label(x3 + 440, 112, ["Xác minh token"], "#0f172a", size=10.5, weight=500))
    s.append(badge(x3 + 520, 126, 3))
    # data bus from services to supabase
    bx = x3 + w3 + 17
    s.append(path(f"M{R+cw},{216+22} H{bx}", "bus", end=False))
    for i in range(1, 6):
        s.append(path(f"M{R+cw},{216+i*50+22} H{bx}", "bus", end=False))
    s.append(path(f"M{x3+w3-14},{wy+50} H{bx}", "bus", end=False))
    s.append(f'<line x1="{bx}" y1="186" x2="{bx}" y2="{wy+50}" stroke="#64748b" stroke-width="1.6" stroke-dasharray="5 4"/>')
    for i, lb in zip(range(1, 7), ["Query", "Upload", "Publish", "Embed", "Consume", "Migrate"]):
        yy = 106 + i * 76 + 32
        s.append(path(f"M{bx},{yy} H{x4+14}", "bus"))
        s.append(f'<rect x="{bx+4}" y="{yy-17}" width="{len(lb)*6.4+6}" height="14" fill="#fffafc"/>')
        s.append(text(bx + 7, yy - 6, lb, 10, 600, "#475569"))
    s.append(badge(bx, 250, 5))

    # ------------------------------------------------------ 5. External
    x5, w5 = 1385, 275
    s.append(section(x5, 82, w5, 330, "5. Dịch vụ bên ngoài", C["ext"], tint="#f8fffe"))
    ext = [("b:meta", "Meta Graph API", ("Page, reaction, share",), ()),
           ("b:tiktok", "TikTok / YouTube API", ("Video, lượt xem, bình luận",), ("youtube",)),
           ("b:firebase", "FCM · Zalo ZNS · Email", ("Kênh gửi thông báo",), ("zalo",)),
           ("b:google", "SERP & Search Console", ("Đối thủ, thứ hạng từ khoá",), ("googlesearchconsole",)),
           ("b:alibabacloud", "Mô hình AI", ("Qwen (DashScope), Claude, OCR",), ("claude",))]
    for i, (icn, t, sub, ch) in enumerate(ext):
        s.append(card(x5 + 14, 104 + i * 60, w5 - 28, 52, icn, t, sub, C["ext"], chips=ch, isz=26))
    s.append(section(x5, 440, w5, 202, "Dữ liệu & phân tích", C["db"], tint="#f8faff"))
    for i, (icn, t, sub) in enumerate([("l:tags", "Dataset BĐS theo loại hình", ("Dataset Builder: căn hộ, nhà phố,", "đất nền, biệt thự, shophouse…")),
                                       ("l:chart-column", "Kho phân tích", ("Sự kiện theo ngày, kênh, người",)),
                                       ("l:file-check", "Evidence Ledger", ("Hash + kết quả kiểm tra, chỉ ghi thêm",))]):
        hh = 62 if i == 0 else 50
        yy = [466, 536, 594][i]
        s.append(card(x5 + 14, yy, w5 - 28, hh if i == 0 else 48, icn, t, sub, C["db"], isz=26))
    # supabase -> datasets
    s.append(path(f"M{x4+w4},{106+1*76+32} H{x5-14} V496 H{x5+14}", "async_"))
    # workers -> external (flow 6)
    s.append(path(f"M{x3+w3/2},{wy+100} V655 H{x5-18} V250 H{x5+14}", "async_"))
    s.append(label(x5 - 14, 655 - 6, ["Gọi API kênh, SERP, mô hình AI"], "#0f172a", "end", 10.5, 500))
    s.append(badge(x5 - 18, 560, 6))

    # realtime / notify -> client (flow 7)
    s.append(path(f"M{x4+14},{106+3*76+32} H{x4-6} V672 H{x+w/2} V604", "note"))
    s.append(path(f"M{x5+14},{104+2*60+26} H{x5-6}", "note", end=False))
    s.append(text(x + w / 2 + 14, 664, "Realtime: trạng thái duyệt, KPI  ·  Push FCM / Zalo ZNS: nhắc việc, kết quả duyệt", 11.5, 600, C["note"]))
    s.append(lu("bell", x + w / 2 - 34, 640, 24, C["note"]))
    s.append(badge(x + w / 2, 600, 7))

    # ------------------------------------------------------ bottom: DevOps
    s.append(section(20, 712, 700, 190, "6. DevOps / Delivery", C["ops"], tint="#fffbf7"))
    dev = [("b:github", "GitHub", ("Mã nguồn,", "pull request")),
           ("b:githubactions", "GitHub Actions", ("Typecheck, test,", "build image")),
           ("b:docker", "Registry", ("Docker image", "theo tag")),
           ("b:argo", "Argo CD", ("GitOps sync,", "rollback")),
           ("b:kubernetes", "Kubernetes", ("Pod NestJS,", "worker, gateway")),
           ("b:grafana", "Grafana", ("Dashboard,", "cảnh báo"))]
    dw = 100
    for i, (icn, t, sub) in enumerate(dev):
        xx = 34 + i * (dw + 16)
        s.append(f'<rect x="{xx}" y="740" width="{dw}" height="132" rx="10" fill="#fff" stroke="{C["ops"]}" stroke-width="1.6"/>')
        s.append(ic(icn, xx + dw / 2 - 17, 752, 34, C["ops"]))
        s.append(text(xx + dw / 2, 808, t, 12.5, 700, "#0f172a", "middle"))
        for j, l in enumerate(sub):
            s.append(text(xx + dw / 2, 825 + j * 13, l, 10.2, 400, "#475569", "middle"))
        if i < 5:
            s.append(path(f"M{xx+dw+1},806 H{xx+dw+15}", "sync"))
    s.append(path(f"M{34+5*(dw+16)+dw/2},872 V890 H{34+3*(dw+16)+dw/2} V874", "async_"))
    s.append(text(34 + 4 * (dw + 16) + dw / 2, 886, "Cảnh báo → rollback", 9.8, 500, "#475569", "middle"))
    s.append(text(36, 896, "Web app: Vercel · DB: Supabase migration theo nhánh", 10, 500, "#9a3412"))

    # Monitoring
    s.append(section(740, 712, 360, 190, "Monitoring", C["mon"], tint="#f8fbff"))
    mon = [("b:prometheus", "Prometheus", "Metric pod, API, hàng đợi"),
           ("b:grafana", "Grafana + Loki", "Dashboard, log, cảnh báo, chi phí AI"),
           ("b:sentry", "Sentry", "Lỗi web & backend")]
    for i, (icn, t, sub) in enumerate(mon):
        s.append(card(756, 738 + i * 54, 328, 48, icn, t, sub, C["mon"], isz=26))

    # Legend
    lx, ly = 1120, 712
    s.append(f'<rect x="{lx}" y="{ly}" width="540" height="190" rx="12" fill="#fff" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="6 5"/>')
    s.append(text(lx + 16, ly + 26, "Chú thích", 14, 800))
    for i, (k, t) in enumerate([("cli", "Client / Frontend"), ("api", "API Gateway"), ("svc", "Dịch vụ nghiệp vụ"),
                                ("be", "Backend / Supabase"), ("ext", "Dịch vụ bên ngoài"), ("db", "Dữ liệu & phân tích"),
                                ("ops", "DevOps / Monitoring")]):
        yy = ly + 46 + i * 19
        s.append(f'<rect x="{lx+16}" y="{yy-10}" width="12" height="12" rx="2" fill="{C[k]}"/>')
        s.append(text(lx + 36, yy, t, 11, 500))
    ax = lx + 180
    for i, (kind, t) in enumerate([("sync", "Gọi đồng bộ / request"), ("async_", "Bất đồng bộ / sự kiện"),
                                   ("note", "Thông báo / Realtime"), ("bus", "Truy cập dữ liệu")]):
        yy = ly + 46 + i * 22
        s.append(path(f"M{ax},{yy-4} H{ax+40}", kind))
        s.append(text(ax + 50, yy, t, 11, 500))
    s.append(f'<circle cx="{ax+20}" cy="{ly+46+4*22-4}" r="9" fill="{C["flow"]}"/>'
             + text(ax + 20, ly + 46 + 4 * 22, "n", 10, 800, "#fff", "middle") + text(ax + 50, ly + 46 + 4 * 22, "Thứ tự luồng chính", 11, 500))
    s.append(f'<rect x="{lx+374}" y="{ly+40}" width="154" height="130" rx="10" fill="#fff1f2" stroke="#e11d48" stroke-width="1.4"/>')
    s.append(lu("shield-alert", lx + 384, ly + 52, 24, "#e11d48"))
    s.append(text(lx + 414, ly + 69, "RLS-first", 13, 800, "#be123c"))
    for j, l in enumerate(["Mọi truy vấn chạy dưới", "chính sách hàng theo tổ chức,", "dự án, vai trò. AI chỉ tạo",
                           "nháp; người duyệt quyết", "định cuối cùng."]):
        s.append(text(lx + 384, ly + 94 + j * 14, l, 10, 400, "#334155"))

    return (f'<svg viewBox="0 0 1680 912" xmlns="http://www.w3.org/2000/svg" '
            f'font-family="-apple-system, Helvetica Neue, Arial, sans-serif">' + "".join(s) + "</svg>")
