/**
 * 重置数据库：删除默认（或 QIANHENG_DB 指定）的 SQLite 数据库文件及 -wal/-shm。
 * 用法：npm run reset:db
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = (process.env.QIANHENG_DB || path.join(root, 'data', 'qianheng.db')).trim();

if (dbPath === ':memory:') {
  console.log('[reset-db] 当前为内存数据库（:memory:），无需清理。');
  process.exit(0);
}

const targets = [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`];
let removed = 0;
for (const file of targets) {
  try {
    if (fs.existsSync(file)) {
      fs.rmSync(file, { force: true });
      removed += 1;
      console.log(`[reset-db] 已删除：${file}`);
    }
  } catch (err) {
    console.error(`[reset-db] 删除失败：${file} — ${(err as Error).message}`);
    process.exit(1);
  }
}
console.log(removed > 0 ? `[reset-db] 完成，共删除 ${removed} 个文件。` : '[reset-db] 数据库文件不存在，无需清理。');
process.exit(0);
