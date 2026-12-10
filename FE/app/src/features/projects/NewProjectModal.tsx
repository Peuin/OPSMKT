import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Field, Input, Modal, toast } from '../../components/ui';
import { FREE_LIMITS, mutate, now, uid, useDB } from '../../lib/store';
import type { Project } from '../../lib/types';

/** Project chỉ cần tên + thành viên. Các trường hồ sơ cũ để trống (module khác vẫn đọc được). */
export function blankProject(workspaceId: string, name: string, url = ''): Project {
  return { id: uid('pj'), workspaceId, name, url, tagline: '', short: '', long: '', categories: '', tags: '', pricing: '', targetUser: '', pain: '', competitors: [], seedKeywords: [], voice: { samples: '', notes: '', attributes: [] }, sourceContext: '', screenshots: [], logo: '', demoVideos: [], repoPath: '', gscProperty: '', ga4Property: '', createdAt: now(), memberIds: [] };
}

export function NewProjectModal({ onClose }: { onClose: () => void }) {
  const { workspaces, count, plan, active } = useDB((d) => ({ workspaces: d.workspaces, count: d.projects.length, plan: d.settings.license.plan, active: d.projects.find((p) => p.id === d.activeProjectId) }));
  const [name, setName] = useState('');
  const nav = useNavigate();
  const limited = plan === 'free' && count >= FREE_LIMITS.projects;
  const create = () => {
    if (!name.trim()) return toast('Cần nhập tên dự án', true);
    const p = blankProject(active?.workspaceId ?? workspaces[0]?.id, name.trim());
    mutate((d) => { d.projects.push(p); d.activeProjectId = p.id; d.signalSettings[p.id] = { listenFor: '', exclude: '', sources: ['Reddit', 'Hacker News', 'Stack Overflow'], otherCommunities: '', minScore: 40, onlyQuestions: true, paused: false, autoCapture: false }; });
    toast('Đã tạo dự án'); onClose(); nav(`/app/projects/${p.id}`);
  };
  return (
    <Modal title="Thêm dự án" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn primary" disabled={limited} onClick={create}>Tạo dự án</button></>}>
      {limited && <div className="badge warning" style={{ height: 'auto', padding: 10 }}>Bản Free giới hạn {FREE_LIMITS.projects} project. Nâng cấp Pro để có project không giới hạn.</div>}
      <form onSubmit={(e) => { e.preventDefault(); create(); }}>
        <Field label="Tên dự án *"><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      </form>
      <p className="small muted">Sau khi tạo, thêm thành viên tham gia ở trang dự án.</p>
    </Modal>
  );
}
