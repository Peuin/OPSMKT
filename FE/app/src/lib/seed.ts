import type { DB, Settings } from './types';
import { MCP_GROUPS } from '../data/catalog';

export const defaultSettings = (): Settings => ({
  aiCli: 'claude', model: 'Auto', aiRoute: 'cli',
  providers: [{ id: 'openai', name: 'OpenAI', key: '' }, { id: 'anthropic', name: 'Anthropic', key: '' }, { id: 'gemini', name: 'Google Gemini', key: '' }, { id: 'xai', name: 'xAI', key: '' }],
  local: { gateway: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1', key: 'local', active: false },
  dfs: { keys: [], mode: 'one' },
  google: { pagespeedKey: '', bing: false },
  mcp: { allow: true, groups: Object.fromEntries(MCP_GROUPS.map((g) => [g.id, true])), disabledTools: [], guardrail: 'approved', clients: {}, skills: [] },
  updates: { style: 'pill', autoDownload: true, installOnQuit: true, interval: '6h' },
  notifications: { desktop: true, floor: 'warning' },
  license: { plan: 'free', devices: 1 },
  storage: { keepAuditsFull: false },
  tourDone: [],
});

export function buildSeed(): DB {
  return {
    version: 1,
    workspaces: [{ id: 'ws_main', name: 'Không gian làm việc chính' }],
    projects: [], activeProjectId: '',
    campaigns: [], pieces: [],
    channels: [], posts: [], savedComments: [], drafts: [],
    assets: [], imageJobs: [], designs: [], collections: [], styles: {},
    pipelines: [],
    signals: [], people: [], signalSettings: {},
    keywords: [], audits: [], auditSchedule: {}, issueLevels: {},
    trackers: [], promptRuns: [], mentionSearches: [],
    directories: {}, indexEntries: [],
    alerts: [], mcpCalls: [], logs: [],
    settings: defaultSettings(),
  };
}
