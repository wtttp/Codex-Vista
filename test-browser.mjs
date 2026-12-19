import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { connect } from './bridge.mjs';

export class EnvironmentError extends Error {}

function installed(name) {
  const roots = [process.env.ProgramW6432, process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const relative = name === 'Edge'
    ? 'Microsoft/Edge/Application/msedge.exe'
    : 'Google/Chrome/Application/chrome.exe';
  const exe = roots.map(root => join(root, relative)).find(existsSync);
  if (!exe) throw new EnvironmentError('默认安装位置未找到浏览器');
  return exe;
}

async function launch(name) {
  const exe = installed(name);
  let dir;
  try { dir = mkdtempSync(join(tmpdir(), 'WideView-test-')); }
  catch (e) { throw new EnvironmentError('临时目录创建失败：' + e.code); }
  let child, send, error, closed;
  const exited = () => child.exitCode !== null || child.signalCode !== null;
  const reason = () => error?.code || child.signalCode ||
    (child.exitCode === null ? '无退出码' : 'exit=' + child.exitCode);

  async function close() {
    if (child?.pid) {
      if (!exited()) await send('Browser.close').catch(() => {});
      const wait = () => Promise.race([closed, delay(2500, false, {ref:false})]);
      if (!await wait()) {
        // Only the isolated child started here, never an existing user window.
        if (!exited()) child.kill();
        if (!await wait()) throw new EnvironmentError('测试进程未退出，保留临时目录');
      }
    }
    rmSync(dir, {recursive:true, force:true, maxRetries:5});
  }

  let stage = '启动';
  try {
    ({child, send} = connect(exe, ['--headless=new', '--disable-background-networking',
      '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + dir, 'about:blank']));
    closed = new Promise(resolve => child.once('close', () => resolve(true)));
    child.once('error', e => { error = e; });
    stage = '管道握手';
    let page;
    for (let attempt = 0; attempt < 10; attempt++) {
      const {targetInfos} = await send('Target.getTargets');
      page = targetInfos.find(t => t.type === 'page' && t.url === 'about:blank');
      if (page) break;
      await delay(100);
    }
    if (!page) throw new Error('未找到空白测试页');
    async function request(...args) {
      try { return await send(...args); }
      catch (e) {
        if (exited() || e.message === 'pipe' || child.stdio[4].readableEnded)
          throw new EnvironmentError(name + ' 测试中断：' + e.message + ' (' + reason() + ')');
        throw e;
      }
    }
    return {dir, send:request, page, close};
  } catch (e) {
    if (closed) await Promise.race([closed, delay(150)]);
    const detail = child ? reason() : e.code;
    try { await close(); }
    catch (cleanup) { console.warn('[清理警告]', name, cleanup.message); }
    throw new EnvironmentError(stage + '失败：' + e.message + ' (' + detail + ')');
  }
}

export async function runSuite(test, start = launch, log = console) {
  for (const name of ['Edge', 'Chrome']) {
    let session;
    try {
      session = await start(name);
    } catch (e) {
      if (!(e instanceof EnvironmentError)) throw e;
      log.warn('[环境]', name, e.message);
      if (name === 'Edge') log.warn('[回退] 尝试 Chrome');
      continue;
    }
    log.info('[已连接]', name);
    // No retry beyond this point. Never mask a regression with another browser.
    let failure;
    try { await test(session); }
    catch (e) { failure = e; }
    try { await session.close(); }
    catch (e) {
      if (!failure) throw new EnvironmentError('清理失败：' + e.message);
      log.warn('[清理警告]', e.message);
    }
    if (failure) throw failure;
    log.info('[通过]', name);
    return;
  }
  throw new EnvironmentError('两个浏览器均不可用，未运行功能测试');
}

export function exitCode(error) {
  return error instanceof EnvironmentError ? 2 : 1;
}
