/**
 * Lanza la ingesta contra el despliegue (local o Vercel):
 *   SITE=http://localhost:3000 CRON_SECRET=xxx npm run ingest
 */
const site = process.env.SITE ?? "http://localhost:3000";
const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error("Falta CRON_SECRET");
  process.exit(1);
}
const res = await fetch(`${site}/api/cron/ingest`, { headers: { authorization: `Bearer ${secret}` } });
console.log(res.status, JSON.stringify(await res.json(), null, 2));

export {};
