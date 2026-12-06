// Zero-dependency Neon PostgreSQL HTTP SQL adapter (fail-closed, zero Supabase)
// Uses parameterized SQL ($1, $2...) over Neon's native HTTP SQL endpoint

const DB_TIMEOUT_MS = 4500;

function getConnectionString() {
  const conn = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  return typeof conn === 'string' ? conn.trim() : '';
}

export function isDbConfigured() {
  const conn = getConnectionString();
  return Boolean(conn.startsWith('postgres://') || conn.startsWith('postgresql://'));
}

function getNeonHttpEndpoint(connStr) {
  try {
    const parsed = new URL(connStr.trim());
    if (!parsed.hostname) return null;
    return `https://${parsed.hostname}/sql`;
  } catch {
    return null;
  }
}

/** Execute a parameterized SQL query against Neon PostgreSQL HTTP endpoint. */
export async function dbQuery(sql, params = []) {
  if (typeof sql !== 'string' || !sql.trim()) {
    throw new Error('SQL query must be a non-empty string');
  }
  if (!Array.isArray(params)) {
    throw new Error('SQL params must be an array');
  }

  const connStr = getConnectionString();
  if (!isDbConfigured()) return null;

  const endpoint = getNeonHttpEndpoint(connStr);
  if (!endpoint) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DB_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Neon-Connection-String': connStr.trim(),
      },
      body: JSON.stringify({ query: sql, params }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.rows) ? data.rows : [];
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
