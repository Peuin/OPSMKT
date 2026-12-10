import { briefApi, type BriefFields } from '../../services/briefs';

export async function saveDesignBrief(projectId: string, id: string, keyword: string, brief: string, prepareFields: () => Promise<BriefFields>) {
  const code = `RESEARCH-${id}`;
  const existing = (await briefApi.list(projectId)).find((item) => item.code === code);
  const record = existing ?? await briefApi.create({ project_id: projectId, code, title: keyword });
  const { brief_versions: versions } = await briefApi.get(record.id);
  const last = [...versions].sort((a, b) => b.version.localeCompare(a.version, 'vi', { numeric: true }))[0];
  const fields = { ...await prepareFields(), notes: brief };
  const same = last && (['headline', 'message', 'schedule', 'location', 'cta', 'notes'] as const)
    .every((key) => (last.fields[key] ?? '') === (fields[key] ?? ''))
    && JSON.stringify(last.fields.hashtags ?? []) === JSON.stringify(fields.hashtags ?? []);
  const version = same ? last : last?.status === 'draft'
    ? await briefApi.updateVersion(last.id, { fields: { ...last.fields, ...fields } })
    : await briefApi.addVersion(record.id, {
      version: `V${Math.max(0, ...versions.map((item) => Number(item.version.match(/^V(\d+)$/i)?.[1] ?? 0))) + 1}`,
      fields,
    });
  return { record, version };
}
