export type ID = string;

export interface Workspace { id: ID; name: string }
export interface Project {
  id: ID; workspaceId: ID; name: string; url: string; tagline: string; short: string; long: string;
  categories: string; tags: string; pricing: string; targetUser: string; pain: string;
  competitors: string[]; seedKeywords: string[];
  voice: { samples: string; notes: string; attributes: string[] };
  sourceContext: string; screenshots: string[]; logo: string; demoVideos: string[]; repoPath: string;
  gscProperty: string; ga4Property: string; createdAt: string;
  /** employees.id (sơ đồ tổ chức) của thành viên tham gia project */
  memberIds?: string[];
}

export type PieceStatus = 'draft' | 'approved' | 'scheduled' | 'published' | 'failed';
export type OutputFormat = 'Markdown' | 'Plain text' | 'HTML';
export interface PieceVersion { text: string; at: string; note: string; ai: string }
export interface Piece {
  id: ID; campaignId: ID; projectId: ID; type: string; language: string; format: OutputFormat;
  status: PieceStatus; versions: PieceVersion[]; current: number; mediaIds: ID[]; createdAt: string; pipeline?: boolean;
}
export interface Campaign {
  id: ID; projectId: ID; title: string; brief: string; source: 'brief' | 'url' | 'repurpose' | 'pipeline' | 'mcp';
  repurposeFrom?: string; sourceUrl?: string; createdAt: string; pipelineId?: ID;
}

export type ConnStatus = 'not-connected' | 'saved' | 'connected' | 'error';
export interface ChannelConn { id: ID; projectId: ID; channelId: string; values: Record<string, string>; status: ConnStatus; account?: string; connectedAt?: string; error?: string }

export interface FollowComment { id: ID; text: string; delaySec: number; status: 'waiting' | 'posted' | 'needs-attention' | 'cancelled'; url?: string; at?: string }
export type PostStatus = 'scheduled' | 'published' | 'failed' | 'publishing';
export interface ScheduledPost {
  id: ID; projectId: ID; pieceId?: ID; channelId: string; text: string; at: string; status: PostStatus;
  url?: string; error?: string; comments: FollowComment[]; mediaIds: ID[]; source: 'manual' | 'pipeline' | 'mcp'; shortened?: boolean;
  metrics?: { exposure: number; reach: number; engagement: number; replies: number; answered: number };
}
export interface SavedComment { id: ID; name: string; text: string; autoChannels: string[] }
export interface Draft { id: ID; projectId: ID; kind: 'schedule' | 'campaign'; title: string; data: Record<string, unknown>; updatedAt: string }

export interface Asset { id: ID; projectId: ID; name: string; kind: 'image' | 'video' | 'document'; color: string; collection: string; sizeKb: number; createdAt: string; source: string; prompt?: string; dims?: string }
export interface ImageJob { id: ID; projectId: ID; prompt: string; route: 'local' | 'api'; agent: string; size: string; quality: string; n: number; refAssetId?: ID; status: 'running' | 'done' | 'failed' | 'cancelled'; progress: number; assetIds: ID[]; createdAt: string }
export interface WebStyle { bg: string; fg: string; accent: string; font: string; radius: string; url: string }
export interface Design { id: ID; projectId: ID; name: string; template: string; headline: string; sub: string; bg: string; fg: string; size: string; websiteStyle: boolean; createdAt: string }

export interface PipelineRun { id: ID; at: string; manual: boolean; result: 'ok' | 'empty' | 'failed'; items: number; message: string; campaignId?: ID }
export interface Pipeline {
  id: ID; projectId: ID; name: string; kind: 'social' | 'folder'; live: boolean; createdAt: string;
  source: { mode: 'account' | 'url'; channel: string; url: string; milestone?: string; interval: string };
  folder: { paths: string[]; subfolders: boolean; mode: 'file' | 'subfolder'; ignoreExisting: boolean; types: string[]; otherExt: string; notes: string };
  transform: { language: string; detail: 'Concise' | 'Balanced' | 'Detailed'; format: OutputFormat };
  destinations: { channel: string; languages: string[]; format?: OutputFormat; detail?: string }[];
  delivery: { mode: 'drafts' | 'auto'; firstDelay: string };
  runs: PipelineRun[]; lastCheck?: string;
}

export interface Signal {
  id: ID; projectId: ID; platform: string; community: string; title: string; body: string; author: string; url: string;
  ageHours: number; score: number; reasons: string[]; status: 'open' | 'saved' | 'replied' | 'dismissed'; angle: string; draft: string; replies: number; upvotes: number;
}
export interface Person { id: ID; projectId: ID; name: string; platform: string; context: string; status: 'new' | 'shortlisted' | 'contacted'; draft: string }
export interface SignalSettings { listenFor: string; exclude: string; sources: string[]; otherCommunities: string; minScore: number; onlyQuestions: boolean; paused: boolean; autoCapture: boolean }

export interface Keyword { id: ID; projectId: ID; keyword: string; volume: number; kd: number; cpc: number; intent: string; cluster?: string; saved: boolean; country: string }

export interface AuditIssue { checkId: string; count: number; added: number; removed: number; urls: string[] }
export interface AuditPage { url: string; status: number; depth: number; indexable: boolean; title: string; words: number; loadMs: number; inlinks: number; issues: string[] }
export interface Audit { id: ID; projectId: ID; startUrl: string; startedAt: string; finishedAt?: string; status: 'running' | 'done' | 'stopped'; maxPages: number; pages: AuditPage[]; issues: AuditIssue[]; health: number; log: string[]; options: Record<string, boolean | string | number> }

export interface TrackerRun { at: string; byEngine: Record<string, { vis: number; lo: number; hi: number; sentiment: number; citations: number }>; competitors: Record<string, number>; responses: { engine: string; term: string; route: string; model: string; sample: number; mentioned: boolean; text: string }[] }
export interface Tracker { id: ID; projectId: ID; name: string; domain: string; brands: string[]; terms: string[]; location: string; engines: string[]; samples: 1 | 3 | 5; schedule: string; competitors: string[]; runs: TrackerRun[]; createdAt: string }
export interface PromptRun { id: ID; projectId: ID; prompt: string; agents: string[]; at: string; results: { agent: string; text: string; mentioned: boolean; sentiment: number; competitors: string[] }[] }

export interface DirSubmission { status: 'Not submitted' | 'Submitted' | 'Pending' | 'Listed' | 'Rejected'; listingUrl: string; notes: string; reason: string }
export interface IndexEntry { id: ID; projectId: ID; url: string; target: 'indexnow' | 'google'; at: string; status: 'accepted' | 'failed' | 'queued'; verdict?: 'indexed' | 'not-indexed' | 'unknown'; checkedAt?: string }

export interface Alert { id: ID; at: string; kind: string; severity: 'info' | 'warning' | 'critical'; title: string; link: string; read: boolean }
export interface McpCall { id: ID; at: string; client: string; tool: string; result: 'OK' | 'Failed' | 'Blocked'; message: string }
export interface DfsKey { id: ID; name: string; login: string; balance: number; status: 'ok' | 'exhausted' | 'failing' }
export interface ProviderKey { id: string; name: string; key: string; tested?: boolean }

export interface Settings {
  aiCli: string; model: string; aiRoute: 'cli' | 'byok' | 'local';
  providers: ProviderKey[];
  local: { gateway: 'openai' | 'anthropic'; baseUrl: string; model: string; key: string; active: boolean };
  dfs: { keys: DfsKey[]; mode: 'one' | 'rotate'; activeId?: ID };
  google: { serviceAccount?: string; bing: boolean; pagespeedKey: string };
  mcp: { allow: boolean; groups: Record<string, boolean>; disabledTools: string[]; guardrail: 'any' | 'approved'; clients: Record<string, 'Connected' | 'Needs update' | 'Not connected'>; skills: string[] };
  updates: { style: 'pill' | 'dialog' | 'silent'; autoDownload: boolean; installOnQuit: boolean; interval: string };
  notifications: { desktop: boolean; floor: 'info' | 'warning' | 'critical' };
  license: { plan: 'free' | 'pro'; key?: string; devices: number };
  storage: { keepAuditsFull: boolean };
  tourDone: number[];
}

export interface DB {
  version: number;
  workspaces: Workspace[]; projects: Project[]; activeProjectId: ID;
  /** Id các dự án trên Supabase người dùng được xem; có giá trị thì picker chỉ hiện các dự án này. */
  dbProjectIds?: ID[];
  campaigns: Campaign[]; pieces: Piece[];
  channels: ChannelConn[]; posts: ScheduledPost[]; savedComments: SavedComment[]; drafts: Draft[];
  assets: Asset[]; imageJobs: ImageJob[]; designs: Design[]; collections: string[];
  styles: Record<ID, WebStyle>;
  pipelines: Pipeline[];
  signals: Signal[]; people: Person[]; signalSettings: Record<ID, SignalSettings>;
  keywords: Keyword[];
  audits: Audit[]; auditSchedule: Record<ID, { repeat: string; time: string; alert: boolean; indexnow: boolean } | undefined>;
  issueLevels: Record<string, string>;
  trackers: Tracker[]; promptRuns: PromptRun[]; mentionSearches: { id: ID; domain: string; mode: string; at: string }[];
  directories: Record<string, DirSubmission>; // key `${projectId}:${dirId}`
  indexEntries: IndexEntry[];
  alerts: Alert[]; mcpCalls: McpCall[]; logs: { id: ID; at: string; area: string; level: 'info' | 'error'; msg: string }[];
  settings: Settings;
}
