// Dev only (docker/dev-entrypoint.sh): creates the database DATABASE_URL names
// if the Postgres server doesn't have it yet. compose.yaml's postgres only
// makes the site's database on its first start. In production, the database
// is made with the server.
import pg from "pg";

const url = new URL(process.env.DATABASE_URL ?? "");
const name = decodeURIComponent(url.pathname.slice(1));
if (!name) throw new Error("DATABASE_URL names no database.");

// Any database on the server will do to ask; postgres is always there.
url.pathname = "/postgres";
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
try {
  const { rowCount } = await client.query(
    "select 1 from pg_database where datname = $1",
    [name],
  );
  if (rowCount === 0) {
    await client.query(`create database "${name.replaceAll('"', '""')}"`);
    console.log(`Created the database ${name}.`);
  }
} finally {
  await client.end();
}
