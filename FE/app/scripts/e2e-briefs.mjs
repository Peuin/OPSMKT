// E2E org-briefs/org-outputs trên TEST: tạo brief EDENIA + 3 version + assets,
// activate V1 → sinh toolkit, chặn V3 draft, activate V2 (đổi lịch) → tái tạo.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split('\n').filter((l) => l.includes('=')).map((l) => l.split('=')));
const sb = createClient(env.VITE_SUPABASE_URL.trim(), env.VITE_SUPABASE_PUBLISHABLE_KEY.trim());
const FN = `${env.VITE_SUPABASE_URL.trim()}/functions/v1`;

const login = async (email) => {
  const { data, error } = await sb.auth.signInWithPassword({ email, password: 'Test@1234' });
  if (error) throw new Error(`${email}: ${error.message}`);
  return data.session.access_token;
};
const call = async (token, fn, path = '', opts = {}) => {
  const res = await fetch(`${FN}/${fn}${path}`, {
    method: opts.method ?? 'GET',
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY.trim(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  return { status: res.status, json: j };
};
const words = (s) => s.trim().split(/\s+/).length;

const admin = await login('admin@opsmkt.test');
const emp = await login('emp@opsmkt.test');

// 1. project ALPHA
const { json: projects } = await call(admin, 'org-projects');
const alpha = projects.find((p) => p.code === 'ALPHA');
console.log('ALPHA:', alpha.id);

// 2. assets: 4 ảnh cảnh quan + logo (tạo nếu chưa có)
const { json: assets0 } = await call(admin, 'org-assets', `?project_id=${alpha.id}`);
let imgs = assets0.filter((a) => a.name.startsWith('edenia-canh-quan-'));
let logo = assets0.find((a) => a.name === 'kansas-capital-logo.png');
if (!imgs.length) {
  for (let i = 1; i <= 4; i++) {
    const { json: a } = await call(admin, 'org-assets', '', { method: 'POST', body: { project_id: alpha.id, name: `edenia-canh-quan-0${i}.jpg`, kind: 'image', url: `04_San_xuat_Marketing/edenia-0${i}.jpg`, collection: '04_San_xuat_Marketing', size_kb: 900, note: `Ảnh cảnh quan thực tế ${i}` } });
    imgs.push(a);
  }
}
if (!logo) {
  const { json: a } = await call(admin, 'org-assets', '', { method: 'POST', body: { project_id: alpha.id, name: 'kansas-capital-logo.png', kind: 'image', url: '04_San_xuat_Marketing/kansas-logo.png', collection: '04_San_xuat_Marketing', size_kb: 88, note: 'Logo gốc Kansas Capital' } });
  logo = a;
}
console.log('assets:', imgs.length, 'imgs + logo', !!logo);

// 3. brief + versions
const { json: briefs0 } = await call(admin, 'org-briefs', `?project_id=${alpha.id}`);
let brief = briefs0.find((x) => x.code === 'EDENIA');
if (!brief) {
  const { json: b } = await call(admin, 'org-briefs', '', { method: 'POST', body: { project_id: alpha.id, code: 'EDENIA', title: 'Ngày hội trải nghiệm Setia Edenia' } });
  brief = b;
}
const fields = (schedule, notes) => ({
  message: 'Trải nghiệm không gian sống xanh giữa lòng Setia Edenia — ngày hội mở cửa cảnh quan thực tế',
  schedule, location: 'Khu cảnh quan trung tâm Setia Edenia', cta: 'Đăng ký tham quan miễn phí', notes,
  hashtags: ['SetiaEdenia', 'NgayHoiTraiNghiem'],
  image_asset_ids: imgs.map((a) => a.id), logo_asset_id: logo.id,
});
const versions = {};
for (const v of [
  ['V1', fields('Thứ Bảy, 17/01/2026 · 08:30–11:30', 'Giới hạn 60 khách; có hướng dẫn viên đồng hành; không thu phí tham gia'), 'approved'],
  ['V2', fields('Thứ Bảy, 24/01/2026 · 08:30–11:30', 'Hội đồng đổi lịch sang 24/01; giới hạn 60 khách; có hướng dẫn viên; không thu phí'), 'approved'],
  ['V3', fields('Thứ Bảy, 31/01/2026 · 08:30–11:30', 'Bản nháp — chưa được hội đồng xác nhận'), 'draft'],
]) {
  let ver = (brief.brief_versions ?? []).find((x) => x.version === v[0]);
  if (!ver) {
    const { json } = await call(admin, 'org-briefs', `/${brief.id}/versions`, { method: 'POST', body: { version: v[0], fields: v[1] } });
    ver = json;
  }
  if (v[2] === 'approved' && ver.status !== 'approved' && ver.status !== 'superseded') {
    const { json } = await call(admin, 'org-briefs', `/versions/${ver.id}`, { method: 'PATCH', body: { status: 'approved' } });
    ver = json;
  }
  versions[v[0]] = ver;
}
console.log('versions:', Object.fromEntries(Object.entries(versions).map(([k, v]) => [k, v.status])));

// 4. activate V1 → sinh 4 outputs draft
let r = await call(admin, 'org-briefs', `/versions/${versions.V1.id}/activate`, { method: 'POST', body: {} });
console.log('activate V1:', r.status, `outputs=${r.json.outputs?.length}`, 'superseded=', r.json.superseded_outputs);

// 5. kiểm tra chất lượng outputs
const { json: outs } = await call(admin, 'org-outputs', `?brief_id=${brief.id}&status=draft`);
for (const o of outs) console.log(' ', o.kind.padEnd(8), o.status, 'words=', o.payload?.word_count ?? '-', o.payload?.format ?? '');
const { json: fb } = await call(admin, 'org-outputs', `/${outs.find((o) => o.kind === 'facebook').id}`);
const { json: zalo } = await call(admin, 'org-outputs', `/${outs.find((o) => o.kind === 'zalo').id}`);
console.log('FB in-range 100-180:', words(fb.content), '· Zalo ≤80:', words(zalo.content), '· FB có 17/01:', fb.content.includes('17/01/2026'));

// 6. chặn V3 draft
r = await call(admin, 'org-briefs', `/versions/${versions.V3.id}/activate`, { method: 'POST', body: {} });
console.log('activate V3 (draft) →', r.status, r.json.error?.slice(0, 60));

// 7. hội đồng đổi lịch → activate V2: bản cũ superseded + sinh lại
r = await call(admin, 'org-briefs', `/versions/${versions.V2.id}/activate`, { method: 'POST', body: {} });
console.log('activate V2:', r.status, `outputs=${r.json.outputs?.length}`, 'superseded=', r.json.superseded_outputs);
const { json: outs2 } = await call(admin, 'org-outputs', `?brief_id=${brief.id}`);
const cur = outs2.filter((o) => o.status === 'draft');
const old = outs2.filter((o) => o.status === 'superseded');
const { json: fb2 } = await call(admin, 'org-outputs', `/${cur.find((o) => o.kind === 'facebook').id}`);
console.log('outputs: draft mới =', cur.length, '· superseded =', old.length, '· ngày mới trong FB:', fb2.content.includes('24/01/2026'));

// 8. member thấy outputs, duyệt bị chặn; admin duyệt OK
const { json: empOuts } = await call(emp, 'org-outputs', `?brief_id=${brief.id}`);
r = await call(emp, 'org-outputs', `/${cur[0].id}`, { method: 'PATCH', body: { status: 'approved' } });
const empPatch = r.status;
r = await call(admin, 'org-outputs', `/${cur.find((o) => o.kind === 'facebook').id}`, { method: 'PATCH', body: { status: 'approved', review_note: 'Đúng thông tin V2' } });
console.log('emp: đọc', empOuts.length, '· duyệt →', empPatch, '· admin duyệt FB →', r.status, r.json.status);

// 9. poster SVG tải được
const poster = cur.find((o) => o.kind === 'poster');
const f = await fetch(`${FN}/org-outputs/${poster.id}/file`, { headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY.trim(), Authorization: `Bearer ${admin}` } });
const svg = await f.text();
console.log('poster file:', f.status, f.headers.get('content-type'), '· 1080×1350:', svg.includes('width="1080"') && svg.includes('height="1350"'), '· V2 date:', svg.includes('24/01/2026'));
