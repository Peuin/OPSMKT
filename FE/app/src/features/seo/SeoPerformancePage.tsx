import { useState } from 'react';
import { Card, Empty, PageHeader, Tabs } from '../../components/ui';

const views = ['Tổng quan', 'Phân tích', 'Hiệu suất tìm kiếm', 'Lập chỉ mục', 'Liên kết', 'Analytics', 'Tốc độ trang'];

export function SeoPerformancePage() {
  const [view, setView] = useState(views[0]);
  return (
    <div className="page">
      <PageHeader crumb="SEO" title="Hiệu suất" />
      <Tabs value={view} onChange={setView} tabs={views} />
      <Card><Empty>Chưa có dữ liệu cho mục {view}.</Empty></Card>
    </div>
  );
}
