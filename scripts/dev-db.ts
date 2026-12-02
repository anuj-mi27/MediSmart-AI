import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const databaseDir = path.resolve(process.cwd(), '.pgdata');
const pgVersionFile = path.join(databaseDir, 'PG_VERSION');
const dbName = 'medismart_ai';

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password: 'postgres',
    port: 5432,
    persistent: true,
    onLog: (msg) => {
      if (msg.trim()) {
        console.log(`[dev-db] ${msg.trim()}`);
      }
    },
  });

  if (!fs.existsSync(pgVersionFile)) {
    if (fs.existsSync(databaseDir)) {
      fs.rmSync(databaseDir, { recursive: true, force: true });
    }
    await pg.initialise();
  }

  await pg.start();

  try {
    await pg.createDatabase(dbName);
    console.log(`[dev-db] Created database "${dbName}".`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('already exists')) {
      console.log(`[dev-db] Database "${dbName}" already exists.`);
    } else {
      throw err;
    }
  }

  console.log(
    `[dev-db] PostgreSQL ready at postgresql://postgres:postgres@127.0.0.1:5432/${dbName}?schema=public`
  );

  const shutdown = async () => {
    console.log('\n[dev-db] Stopping embedded PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[dev-db] Failed to start embedded PostgreSQL:', err);
  process.exit(1);
});
