import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ProjectDetailPage, ProjectsPage } from './features/projects/ProjectsPage';
import { NewCampaignPage } from './features/content/NewCampaignPage';
import { CampaignPage } from './features/content/CampaignPage';
import { LibraryPage } from './features/content/LibraryPage';
import { DesignStudioPage } from './features/content/DesignStudioPage';
import { AssetsPage, ShortVideosPage } from './features/content/AssetsPage';
import { ChannelsPage } from './features/distribution/ChannelsPage';
import { CalendarPage } from './features/distribution/CalendarPage';
import { DistHistoryPage, DistPerformancePage } from './features/distribution/PerformancePage';
import { SignalifyPage } from './features/community/SignalifyPage';
import { SeoPerformancePage } from './features/seo/SeoPerformancePage';
import { SiteAuditPage } from './features/seo/SiteAuditPage';
import { KeywordsPage } from './features/seo/KeywordsPage';
import { BriefPage, SerpPage } from './features/research/ResearchPages';
import { OrgChartPage } from './features/org/OrgChartPage';
import { EngagementRulesPage } from './features/org/EngagementRulesPage';
import { BrokerPage } from './features/broker/BrokerPage';
import { AuthGate } from './features/auth/AuthGate';
import { schedulerTick } from './lib/publish';

function useBackgroundJobs() {
  useEffect(() => {
    schedulerTick(); // catch-up khi khởi động
    const a = window.setInterval(schedulerTick, 15_000);
    const wake = () => { if (document.visibilityState === 'visible') { schedulerTick(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { clearInterval(a); document.removeEventListener('visibilitychange', wake); };
  }, []);
}

export function App() {
  useBackgroundJobs();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/app" replace />} />
        <Route path="/app" element={<AuthGate><AppShell /></AuthGate>}>
          <Route index element={<DashboardPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:id" element={<ProjectDetailPage />} />
          <Route path="content/new" element={<NewCampaignPage />} />
          <Route path="content/campaign/:id" element={<CampaignPage />} />
          <Route path="content/library" element={<LibraryPage />} />
          <Route path="content/design" element={<DesignStudioPage />} />
          <Route path="content/assets" element={<AssetsPage />} />
          <Route path="content/video" element={<ShortVideosPage />} />
          <Route path="distribution/channels" element={<ChannelsPage />} />
          <Route path="distribution/calendar" element={<CalendarPage />} />
          <Route path="distribution/performance" element={<DistPerformancePage />} />
          <Route path="distribution/history" element={<DistHistoryPage />} />
          <Route path="community/signalify" element={<SignalifyPage />} />
          <Route path="seo/performance" element={<SeoPerformancePage />} />
          <Route path="seo/audit" element={<SiteAuditPage />} />
          <Route path="seo/keywords" element={<KeywordsPage />} />
          <Route path="research/serp" element={<SerpPage />} />
          <Route path="org" element={<OrgChartPage />} />
          <Route path="org/rules" element={<EngagementRulesPage />} />
          <Route path="broker" element={<BrokerPage />} />
          <Route path="research/brief" element={<BriefPage />} />
          <Route path="*" element={<div className="page"><h1>Không tìm thấy trang</h1><Link to="/app">Về tổng quan</Link></div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
