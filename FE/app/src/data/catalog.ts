// Danh mục tĩnh: kênh, AI CLI, engine AI, client MCP, thư mục, check Site Audit…

export type AuthModel = 'token' | 'oauth' | 'manual';
export interface ChannelField { key: string; label: string; secret?: boolean; placeholder?: string; type?: 'text' | 'select'; options?: string[] }
export interface ChannelDef {
  id: string; name: string; auth: AuthModel; color: string; maxChars: number;
  media: 'none' | 'optional' | 'image-required' | 'video-required' | 'media-required';
  followUp: boolean; analytics: boolean; redirect?: string; fields: ChannelField[]; notes: string[];
}

const OAUTH_CB = 'https://oauth.opsmkt.app/cb';

export const CHANNELS: ChannelDef[] = [
  { id: 'facebook', name: 'Facebook Page', auth: 'oauth', color: '#1877f2', maxChars: 63206, media: 'optional', followUp: true, analytics: true, redirect: OAUTH_CB,
    fields: [{ key: 'appId', label: 'App ID' }, { key: 'appSecret', label: 'App Secret', secret: true }, { key: 'pageId', label: 'Page ID (tuỳ chọn)' }],
    notes: ['Quyền pages_show_list, pages_read_engagement, pages_manage_posts.', 'Token gia hạn ~60 ngày; đăng text, ảnh, album, video.'] },
  { id: 'tiktok', name: 'TikTok', auth: 'oauth', color: '#010101', maxChars: 2200, media: 'video-required', followUp: false, analytics: true, redirect: OAUTH_CB,
    fields: [{ key: 'clientKey', label: 'Client Key' }, { key: 'clientSecret', label: 'Client Secret', secret: true }],
    notes: ['Login Kit + Content Posting API; scope user.info.basic, video.upload.', 'Video vào inbox/drafts TikTok, bạn tự bấm Post.'] },
  { id: 'youtube', name: 'YouTube', auth: 'oauth', color: '#ff0000', maxChars: 5000, media: 'video-required', followUp: true, analytics: true,
    fields: [{ key: 'clientId', label: 'Client ID (Advanced, tuỳ chọn)' }, { key: 'clientSecret', label: 'Client Secret', secret: true }, { key: 'visibility', label: 'Visibility', type: 'select', options: ['public', 'unlisted', 'private'] }, { key: 'shorts', label: 'Shorts mode', type: 'select', options: ['Tự nhận (dọc/vuông ≤3 phút)', 'Luôn Shorts', 'Không'] }],
    notes: ['Dòng đầu = tiêu đề, phần còn lại = mô tả.', 'App Google chưa verify: refresh token hết hạn ~7 ngày.'] },
  { id: 'zalo', name: 'Zalo OA', auth: 'oauth', color: '#0068ff', maxChars: 2000, media: 'optional', followUp: false, analytics: true, redirect: OAUTH_CB,
    fields: [{ key: 'appId', label: 'App ID' }, { key: 'secretKey', label: 'Secret Key', secret: true }, { key: 'oaId', label: 'OA ID (tuỳ chọn)' }],
    notes: ['Cần Zalo Official Account đã xác thực và app trên Zalo for Developers.', 'Liên kết app với OA, cấp quyền quản lý bài viết và tin nhắn.', 'Access token OA hết hạn ~25 giờ, refresh token ~3 tháng.'] },
];
export const channelById = (id: string) => CHANNELS.find((c) => c.id === id);

/** Loại bài được tạo/đăng — chỉ 4 kênh đang dùng. */
export const CAMPAIGN_CHANNELS = ['facebook', 'tiktok', 'youtube-short', 'zalo'];
export const PIECE_LABEL: Record<string, string> = {
  linkedin: 'LinkedIn post', x: 'X thread', reddit: 'Reddit post', blog: 'Blog article', instagram: 'Instagram caption', facebook: 'Facebook post',
  bluesky: 'Bluesky post', 'youtube-short': 'YouTube Short script', threads: 'Threads post', mastodon: 'Mastodon post', tiktok: 'TikTok video', pinterest: 'Pinterest Pin',
  telegram: 'Telegram message', discord: 'Discord message', wordpress: 'WordPress article', ghost: 'Ghost article', devto: 'Dev.to article', hashnode: 'Hashnode article',
  zalo: 'Zalo OA post',
};
// PIECE_LABEL giữ nhãn kênh cũ để bài đã tạo trước đây vẫn hiện đúng tên; lựa chọn mới chỉ dùng CAMPAIGN_CHANNELS.
export const pieceToChannel = (t: string) => (t === 'blog' ? 'wordpress' : t === 'youtube-short' ? 'youtube' : t);

export const AI_CLIS = [
  { id: 'claude', name: 'Claude Code', image: false }, { id: 'codex', name: 'Codex', image: true }, { id: 'gemini', name: 'Gemini', image: true },
  { id: 'agy', name: 'Antigravity (agy)', image: true }, { id: 'opencode', name: 'OpenCode', image: false }, { id: 'amp', name: 'Amp', image: false },
  { id: 'qwen', name: 'Qwen', image: true }, { id: 'hermes', name: 'Hermes Agent', image: false }, { id: 'aider', name: 'Aider', image: false }, { id: 'grok', name: 'Grok', image: false },
];

export const AI_ENGINES = ['Google AI Overview', 'Google AI Mode', 'ChatGPT', 'Perplexity', 'Gemini', 'Claude', 'Grok'];
export const ENGINE_ROUTES: Record<string, string[]> = {
  'Google AI Overview': ['Browser scrape', 'DataForSEO'], 'Google AI Mode': ['DataForSEO'], ChatGPT: ['DataForSEO', 'Your key', 'Local CLI'],
  Perplexity: ['Your key'], Gemini: ['Your key', 'Local CLI'], Claude: ['Your key', 'Local CLI'], Grok: ['Your key', 'Local CLI'],
};

export const SIGNAL_SOURCES = ['Reddit', 'X', 'LinkedIn', 'Hacker News', 'Quora', 'Stack Overflow', 'Indie Hackers', 'Product Hunt', 'Facebook', 'Threads', 'YouTube', 'Forums'];

export const MCP_CLIENTS = ['Claude Code', 'Codex CLI', 'Gemini CLI', 'OpenCode', 'Cursor', 'Windsurf', 'VS Code', 'Claude Desktop', 'Cline', 'Kiro', 'Grok Build', 'Hermes Agent', 'Antigravity CLI', 'Kimi Code', 'Roo Code', 'Qoder CLI', 'Trae', 'Factory Droid', 'Kilo Code', 'Warp', 'Augment', 'Pi', 'Devin CLI'];
export const MCP_CLIENT_CONFIG: Record<string, string> = { 'Claude Code': '~/.claude.json', 'Codex CLI': '~/.codex/config.toml', 'Gemini CLI': '~/.gemini/settings.json', Cursor: '~/.cursor/mcp.json', 'Claude Desktop': '~/Library/Application Support/Claude/claude_desktop_config.json' };
export type ToolAccess = 'Read' | 'Writes' | 'Publishes';
export const MCP_GROUPS: { id: string; name: string; tools: { name: string; access: ToolAccess; desc: string }[] }[] = [
  { id: 'rank', name: 'Rank & keywords', tools: [
    { name: 'get_products', access: 'Read', desc: 'Liệt kê project (luôn bật)' }, { name: 'keyword_ideas', access: 'Read', desc: 'Ý tưởng keyword + volume' },
    { name: 'serp_check', access: 'Read', desc: 'Kiểm tra SERP theo yêu cầu' }, { name: 'search_performance', access: 'Read', desc: 'Số liệu Search Console' },
    { name: 'site_audit_run', access: 'Writes', desc: 'Chạy crawl Site Audit' }, { name: 'site_audit_issues', access: 'Read', desc: 'Đọc issue của crawl gần nhất' } ] },
  { id: 'content', name: 'Content', tools: [
    { name: 'create_campaign', access: 'Writes', desc: 'Tạo campaign (hỗ trợ repurpose)' }, { name: 'list_content', access: 'Read', desc: 'Đọc Content Library' },
    { name: 'rewrite_piece', access: 'Writes', desc: 'Viết lại một piece' }, { name: 'generate_image', access: 'Writes', desc: 'Sinh ảnh vào Assets' } ] },
  { id: 'video', name: 'Video', tools: [{ name: 'render_short', access: 'Writes', desc: 'Render Short/Reel MP4 cục bộ' }, { name: 'list_storyboards', access: 'Read', desc: 'Đọc storyboard' }] },
  { id: 'browser', name: 'Website capture', tools: [{ name: 'capture_page', access: 'Read', desc: 'Đọc trang trong cửa sổ sandbox' }, { name: 'capture_style', access: 'Read', desc: 'Lấy màu/font của website' }] },
  { id: 'publish', name: 'Publishing', tools: [{ name: 'schedule_posts', access: 'Publishes', desc: 'Lên lịch bài' }, { name: 'post_now', access: 'Publishes', desc: 'Đăng ngay' }, { name: 'list_channels', access: 'Read', desc: 'Kênh đã kết nối' }] },
];

export const DIRECTORY_CATS = ['Launch', 'SaaS', 'AI tools', 'Startup', 'Dev tools', 'Productivity', 'Marketing', 'No-code'];
export const DIRECTORIES: { id: string; name: string; category: string; da: number; url: string }[] = [];

export const AUDIT_CATEGORIES = ['Indexability', 'Links', 'Redirects', 'Content', 'Sitemaps', 'robots.txt', 'hreflang', 'Social tags', 'Duplicates', 'Structured data', 'Core Web Vitals', 'AI discoverability'];
export type Level = 'error' | 'warning' | 'notice';
export const AUDIT_CHECKS: { id: string; name: string; cat: string; level: Level; why: string; fix: string }[] = [
  { id: 'http-4xx', name: 'Trang trả về 4xx', cat: 'Indexability', level: 'error', why: 'Trang lỗi lãng phí crawl budget và làm hỏng link nội bộ.', fix: 'Sửa link trỏ tới, hoặc redirect 301 tới trang thay thế.' },
  { id: 'http-5xx', name: 'Lỗi máy chủ 5xx', cat: 'Indexability', level: 'error', why: 'Google giảm tần suất crawl khi gặp lỗi server.', fix: 'Kiểm tra log server, timeout và tài nguyên.' },
  { id: 'noindex-linked', name: 'Trang noindex có link nội bộ', cat: 'Indexability', level: 'warning', why: 'Link tới trang không được index.', fix: 'Gỡ noindex hoặc gỡ link.' },
  { id: 'canonical-other', name: 'Canonical trỏ sang URL khác', cat: 'Indexability', level: 'notice', why: 'Trang có thể không được index.', fix: 'Xác nhận canonical đúng ý định.' },
  { id: 'broken-internal', name: 'Link nội bộ hỏng', cat: 'Links', level: 'error', why: 'Trải nghiệm kém, mất link equity.', fix: 'Cập nhật href tới URL đúng.' },
  { id: 'broken-external', name: 'Link ngoài hỏng', cat: 'Links', level: 'warning', why: 'Tín hiệu chất lượng thấp.', fix: 'Thay hoặc gỡ link.' },
  { id: 'orphan', name: 'Trang mồ côi (không có link vào)', cat: 'Links', level: 'warning', why: 'Crawler khó tìm thấy.', fix: 'Thêm link nội bộ từ trang liên quan.' },
  { id: 'redirect-chain', name: 'Chuỗi redirect', cat: 'Redirects', level: 'warning', why: 'Chậm và mất tín hiệu.', fix: 'Trỏ thẳng tới đích cuối.' },
  { id: 'redirect-loop', name: 'Vòng lặp redirect', cat: 'Redirects', level: 'error', why: 'Trang không truy cập được.', fix: 'Sửa quy tắc redirect.' },
  { id: 'title-missing', name: 'Thiếu thẻ title', cat: 'Content', level: 'error', why: 'Title là tín hiệu xếp hạng chính.', fix: 'Thêm title duy nhất 30–60 ký tự.' },
  { id: 'title-long', name: 'Title quá dài', cat: 'Content', level: 'notice', why: 'Bị cắt trên SERP.', fix: 'Rút gọn dưới 60 ký tự.' },
  { id: 'meta-missing', name: 'Thiếu meta description', cat: 'Content', level: 'warning', why: 'Google tự sinh snippet.', fix: 'Viết mô tả 120–155 ký tự.' },
  { id: 'h1-missing', name: 'Thiếu H1', cat: 'Content', level: 'warning', why: 'Cấu trúc nội dung kém rõ.', fix: 'Thêm một H1 mô tả chủ đề.' },
  { id: 'thin', name: 'Nội dung mỏng (<200 từ)', cat: 'Content', level: 'notice', why: 'Ít giá trị với người tìm kiếm.', fix: 'Mở rộng nội dung hoặc gộp trang.' },
  { id: 'not-in-sitemap', name: 'Trang indexable không có trong sitemap', cat: 'Sitemaps', level: 'notice', why: 'Chậm được phát hiện.', fix: 'Thêm vào sitemap.xml.' },
  { id: 'sitemap-non200', name: 'Sitemap chứa URL không phải 200', cat: 'Sitemaps', level: 'warning', why: 'Sitemap bẩn làm giảm tin cậy.', fix: 'Chỉ giữ URL 200 indexable.' },
  { id: 'robots-blocked', name: 'Bị chặn bởi robots.txt', cat: 'robots.txt', level: 'warning', why: 'Không crawl được.', fix: 'Kiểm tra quy tắc Disallow.' },
  { id: 'hreflang-return', name: 'hreflang thiếu return link', cat: 'hreflang', level: 'warning', why: 'Google bỏ qua cặp hreflang.', fix: 'Thêm liên kết hai chiều.' },
  { id: 'og-missing', name: 'Thiếu Open Graph', cat: 'Social tags', level: 'notice', why: 'Chia sẻ mạng xã hội kém đẹp.', fix: 'Thêm og:title, og:image, og:description.' },
  { id: 'dup-title', name: 'Title trùng lặp', cat: 'Duplicates', level: 'warning', why: 'Cannibalization.', fix: 'Viết title riêng cho từng trang.' },
  { id: 'dup-content', name: 'Nội dung trùng lặp', cat: 'Duplicates', level: 'warning', why: 'Chia nhỏ tín hiệu xếp hạng.', fix: 'Canonical hoặc gộp trang.' },
  { id: 'schema-invalid', name: 'Structured data không hợp lệ', cat: 'Structured data', level: 'error', why: 'Mất rich results.', fix: 'Sửa theo lỗi validator.' },
  { id: 'lcp-slow', name: 'LCP > 2.5s', cat: 'Core Web Vitals', level: 'warning', why: 'Ảnh hưởng xếp hạng và chuyển đổi.', fix: 'Tối ưu ảnh hero, preload, giảm JS chặn render.' },
  { id: 'cls-high', name: 'CLS > 0.1', cat: 'Core Web Vitals', level: 'warning', why: 'Layout nhảy.', fix: 'Đặt kích thước cho ảnh/iframe.' },
  { id: 'llms-missing', name: 'Thiếu llms.txt', cat: 'AI discoverability', level: 'notice', why: 'AI crawler khó hiểu cấu trúc site.', fix: 'Thêm /llms.txt mô tả trang chính.' },
  { id: 'ai-bot-blocked', name: 'Chặn GPTBot/ClaudeBot/PerplexityBot', cat: 'AI discoverability', level: 'notice', why: 'Không xuất hiện trong câu trả lời AI.', fix: 'Cho phép bot AI trong robots.txt nếu muốn.' },
];
export const AUDIT_CHECK_COUNT = 156;

export const LANGUAGES = ['English', 'Tiếng Việt', '中文', '日本語', 'ไทย', 'Bahasa Indonesia', '한국어', 'Suomi', 'اردو', 'हिन्दी', 'Español', 'Deutsch', 'Français'];
export const COUNTRIES = ['Global', 'United States', 'Vietnam', 'United Kingdom', 'Germany', 'Japan', 'India', 'Singapore', 'Australia', 'Canada'];
export const INDEXNOW_ENGINES = ['Bing', 'Yandex', 'Naver', 'Seznam', 'Yep'];
