/**
 * 签衡 QianHeng — 后端服务入口。
 */
import { createApp } from './app';

const port = Number(process.env.PORT) || 8787;
const app = createApp({ publicBaseUrl: `http://127.0.0.1:${port}` });

const server = app.listen(port, () => {
  console.log(`[qianheng] 签衡服务已启动：http://127.0.0.1:${port}`);
  console.log(`[qianheng] 健康检查：http://127.0.0.1:${port}/api/health`);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[qianheng] 端口 ${port} 已被占用，请设置 PORT 环境变量或关闭占用进程后重试。`);
  } else {
    console.error('[qianheng] 服务启动失败：', err.message);
  }
  process.exit(1);
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[qianheng] 收到 ${signal}，正在优雅退出…`);
  const forceTimer = setTimeout(() => {
    console.error('[qianheng] 退出超时，强制结束进程。');
    process.exit(1);
  }, 5000);
  forceTimer.unref();
  server.close(() => {
    try {
      app.locals.close?.();
    } catch {
      // ignore
    }
    clearTimeout(forceTimer);
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
