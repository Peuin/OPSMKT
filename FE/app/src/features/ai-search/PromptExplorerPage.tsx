import { useState } from 'react';
import { Play, ShieldAlert } from 'lucide-react';
import { Badge, BarList, Card, Empty, PageHeader, TextArea, ago, toast } from '../../components/ui';
import { useDB, useProject } from '../../lib/store';
import { AI_CLIS } from '../../data/catalog';
import type { PromptRun } from '../../lib/types';

export function PromptExplorerPage() {
  const project = useProject();
  const runs = useDB((d) => d.promptRuns.filter((r) => r.projectId === project.id));
  const [agents, setAgents] = useState(['claude', 'codex', 'gemini']);
  const [prompt, setPrompt] = useState(`What is the best ${project.seedKeywords[0] ?? 'tool'} for ${project.targetUser || 'a small team'}?`);
  const [cur, setCur] = useState<PromptRun | null>(runs[0] ?? null);
  const run = () => toast('Chưa có tích hợp chạy prompt từ CLI', true);
  const sov = cur ? Object.entries(cur.results.reduce<Record<string, number>>((a, r) => { if (r.mentioned) a[project.name] = (a[project.name] ?? 0) + 1; r.competitors.forEach((c) => { a[c] = (a[c] ?? 0) + 1; }); return a; }, {})) : [];
  return (
    <div className="page">
      <PageHeader crumb="Tìm kiếm AI" title="Prompt Explorer" sub="Chạy một prompt qua các agent/CLI đã cài và so sánh câu trả lời: có nhắc tới bạn không, sentiment, đối thủ, share of voice. Dùng để tìm ý tưởng prompt cho tracker." />
      <div className="split">
        <Card title="Prompt">
          <div className="col" style={{ gap: 12 }}>
            <div className="row">{AI_CLIS.map((c) => <button key={c.id} className={`chip ${agents.includes(c.id) ? 'on' : ''}`} onClick={() => setAgents(agents.includes(c.id) ? agents.filter((x) => x !== c.id) : [...agents, c.id])}>{c.name}</button>)}</div>
            <TextArea value={prompt} onChange={(e) => setPrompt(e.target.value)} style={{ minHeight: 120 }} />
            <button className="btn primary" disabled={!agents.length} onClick={run}><Play />{`Chạy trên ${agents.length} agent`}</button>
            <p className="small muted"><ShieldAlert size={13} /> Đừng đưa bí mật hoặc dữ liệu riêng tư vào prompt — CLI local vẫn có thể gọi model từ xa.</p>
            <div className="label">Lịch sử</div>
            {runs.slice(0, 8).map((r) => <button key={r.id} className={`menu-item small ${cur?.id === r.id ? 'active' : ''}`} onClick={() => setCur(r)}><span className="ellipsis grow">{r.prompt}</span><span className="muted">{ago(r.at)}</span></button>)}
          </div>
        </Card>
        {!cur ? <Card><Empty>Chạy prompt để so sánh.</Empty></Card> : (
          <div className="col" style={{ gap: 14 }}>
            <div className="grid g3">
              <Card><div className="stat"><span className="k">Lượt nhắc</span><span className="v">{cur.results.filter((r) => r.mentioned).length}/{cur.results.length}</span></div></Card>
              <Card><div className="stat"><span className="k">Cảm xúc TB</span><span className="v">{(cur.results.reduce((a, r) => a + r.sentiment, 0) / cur.results.length).toFixed(2)}</span></div></Card>
              <Card title="Thị phần thảo luận"><BarList items={sov.map(([k, v]) => ({ label: k, value: v }))} /></Card>
            </div>
            {cur.results.map((r) => <Card key={r.agent} title={r.agent} actions={<>{r.mentioned ? <Badge tone="success">Nhắc tới {project.name}</Badge> : <Badge>Không nhắc</Badge>}{r.competitors.map((c) => <Badge key={c} tone="warning">{c}</Badge>)}</>}><p className="small secondary">{r.text}</p></Card>)}
          </div>
        )}
      </div>
    </div>
  );
}
