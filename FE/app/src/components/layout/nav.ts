import {
  LayoutDashboard, FolderKanban, PenSquare, Library, Palette, Images, Clapperboard, Share2, CalendarDays, BarChart3, History,
  Radar, Search, ClipboardCheck, LineChart, ScanSearch, ListOrdered, FileText, Network, Briefcase,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: '', items: [{ to: '/app', label: 'Tổng quan', icon: LayoutDashboard, end: true }, { to: '/app/broker', label: 'Công việc của tôi', icon: Briefcase }, { to: '/app/projects', label: 'Dự án', icon: FolderKanban }] },
  { title: 'Tổ chức', items: [{ to: '/app/org', label: 'Sơ đồ tổ chức', icon: Network, end: true }, { to: '/app/org/rules', label: 'Quy định tương tác', icon: ClipboardCheck }] },
  { title: 'Sản xuất nội dung', items: [
    { to: '/app/content/new', label: 'Chiến dịch mới', icon: PenSquare }, { to: '/app/content/library', label: 'Thư viện nội dung', icon: Library },
    { to: '/app/content/design', label: 'Thiết kế', icon: Palette },
    { to: '/app/content/assets', label: 'Tài nguyên', icon: Images }, { to: '/app/content/video', label: 'Video ngắn', icon: Clapperboard } ] },
  { title: 'Phân phối', items: [
    { to: '/app/distribution/channels', label: 'Kênh', icon: Share2 }, { to: '/app/distribution/calendar', label: 'Lịch nội dung', icon: CalendarDays },
    { to: '/app/distribution/performance', label: 'Hiệu quả', icon: BarChart3 }, { to: '/app/distribution/history', label: 'Lịch sử', icon: History } ] },
  { title: 'Nghiên cứu đối thủ', items: [{ to: '/app/research/serp', label: 'SERP Analysis', icon: ListOrdered }, { to: '/app/research/brief', label: 'Brief nội dung', icon: FileText }] },
  { title: 'Cộng đồng', items: [{ to: '/app/community/signalify', label: 'Signalify', icon: Radar }] },
  { title: 'SEO', items: [
    { to: '/app/seo/performance', label: 'Hiệu quả', icon: LineChart }, { to: '/app/seo/audit', label: 'Kiểm tra website', icon: ScanSearch },
    { to: '/app/seo/keywords', label: 'Khám phá từ khoá', icon: Search } ] },
];

// View Môi giới — sidebar thu gọn, chỉ việc của cá nhân.
export const BROKER_NAV: { title: string; items: NavItem[] }[] = [
  { title: '', items: [{ to: '/app/broker', label: 'Công việc của tôi', icon: Briefcase }] },
];
