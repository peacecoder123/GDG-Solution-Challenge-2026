import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE || '';

const client = axios.create({
  baseURL,
  timeout: 120_000,
});

export async function uploadCsv(file) {
  const fd = new FormData();
  fd.append('file', file);
  const { data } = await client.post('/api/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function runAudit({ datasetId, targetColumn, protectedAttributes, positiveLabel }) {
  const { data } = await client.post('/api/audit', {
    dataset_id: datasetId,
    target_column: targetColumn,
    protected_attributes: protectedAttributes,
    positive_label: positiveLabel || null,
  });
  return data;
}

export async function runRemediation({ datasetId, technique, targetAttribute }) {
  const { data } = await client.post('/api/remediate', {
    dataset_id: datasetId,
    technique,
    target_attribute: targetAttribute || null,
  });
  return data;
}

export function downloadUrl(datasetId) {
  return `${baseURL}/api/download/${datasetId}`;
}

export async function health() {
  const { data } = await client.get('/api/health');
  return data;
}
