// supabase/migrations içindeki, veritabanında henüz uygulanmamış dosyaları sırayla uygular.
// Supabase Management API (SUPABASE_ACCESS_TOKEN) kullanır; veritabanı şifresi gerekmez.
// Her dosya tek istekte çalışır ve supabase_migrations.schema_migrations'a kaydedilir.
import { readdirSync, readFileSync } from 'node:fs';

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) throw new Error('SUPABASE_PROJECT_REF ve SUPABASE_ACCESS_TOKEN gerekli.');

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Sorgu hatası (${res.status}): ${text}`);
  return text ? JSON.parse(text) : [];
}

const applied = new Set((await query('select version from supabase_migrations.schema_migrations')).map((r) => String(r.version)));
const files = readdirSync('supabase/migrations').filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();
let n = 0;
for (const f of files) {
  const version = f.slice(0, 14);
  if (applied.has(version)) continue;
  const name = f.slice(15, -4);
  const sql = readFileSync(`supabase/migrations/${f}`, 'utf8');
  console.log(`Uygulanıyor: ${f}`);
  await query(`begin;\n${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${name.replace(/'/g, "''")}');\ncommit;`);
  n++;
}
console.log(n ? `${n} migration uygulandı.` : 'Yeni migration yok.');
