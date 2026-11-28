// A headless browser driven over the DevTools protocol, for the brand assets.
// Whatever goes wrong, the browser is stopped, its temporary folder is removed
// and no request is left waiting.
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Whether the promise settles before the time runs out. */
function settlesWithin(promise, ms) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, ms, false);
  });

  return Promise.race([promise.then(() => true), late]).finally(() => clearTimeout(timer));
}

/**
 * Sends requests through an open DevTools socket. A request is rejected when the
 * browser refuses it, does not answer in time, or the connection closes.
 */
export function createSession(socket, { timeout = 30_000 } = {}) {
  const waiting = new Map();
  let lastId = 0;
  let closed = false;
  const take = (id) => {
    const request = waiting.get(id);
    waiting.delete(id);
    clearTimeout(request?.timer);

    return request;
  };
  const fail = (id, reason) => {
    const request = take(id);
    request?.reject(new Error(`${request.method}: ${reason}`));
  };

  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    if (error) fail(id, error.message);
    else take(id)?.resolve(result);
  };
  socket.onclose = () => {
    closed = true;
    for (const id of [...waiting.keys()]) fail(id, 'the browser connection closed.');
  };

  return function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (closed) {
        reject(new Error(`${method}: the browser connection closed.`));
        return;
      }
      const id = (lastId += 1);
      const timer = setTimeout(() => fail(id, `no answer after ${timeout} ms.`), timeout);
      waiting.set(id, { method, resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  };
}

/** The port the browser writes in its profile once it accepts connections. */
async function readPort(child, profile, deadline, launchError) {
  for (;;) {
    const port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
      .then((text) => text.split('\n')[0])
      .catch(() => undefined);
    if (port) return port;
    // Checked after the read: by then a failed launch has reported its error.
    const error = launchError();
    if (error) throw new Error(`The browser could not be started: ${error.message}`);
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error('The browser exited before opening its DevTools port.');
    }
    if (Date.now() > deadline) throw new Error('The browser did not start in time.');
    await delay(50);
  }
}

/** An open socket to the one tab of the browser. */
async function connect(port, deadline) {
  const remaining = () => Math.max(1, deadline - Date.now());
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(remaining()),
  });
  const page = (await response.json()).find((target) => target.type === 'page');
  if (!page) throw new Error('The browser opened no page.');

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  const opened = new Promise((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = socket.onclose = () =>
      reject(new Error('The browser refused the DevTools connection.'));
  });
  if (!(await settlesWithin(opened, remaining()))) {
    socket.close();
    throw new Error('The browser did not connect in time.');
  }

  return socket;
}

/** Ends the browser and, on Windows, the processes it started. */
function kill(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  }
  child.kill('SIGKILL');
}

/**
 * Runs `use(send, folder)` against a browser started by `launch(profile)`, which
 * returns its child process. The folder is temporary and holds the profile.
 */
export async function withBrowser(
  { launch, startTimeout = 15_000, requestTimeout = 30_000, exitTimeout = 5_000 },
  use,
) {
  const folder = await mkdtemp(join(tmpdir(), 'dev-atlas-assets-'));
  let child;
  let exited;
  let socket;
  let send;
  try {
    const profile = join(folder, 'profile');
    child = launch(profile);
    let launchError;
    exited = new Promise((resolve) => {
      child.once('exit', resolve);
      // A browser that cannot be launched reports an error and never exits.
      child.once('error', (error) => {
        launchError = error;
        resolve();
      });
    });
    const deadline = Date.now() + startTimeout;
    const port = await readPort(child, profile, deadline, () => launchError);
    socket = await connect(port, deadline);
    send = createSession(socket, { timeout: requestTimeout });

    return await use(send, folder);
  } finally {
    if (child) {
      // Asked first, so the browser closes every process of its own.
      const asked = send
        ? await send('Browser.close').then(
            () => true,
            () => false,
          )
        : false;
      if (!asked || !(await settlesWithin(exited, exitTimeout))) kill(child);
      await settlesWithin(exited, exitTimeout);
    }
    socket?.close();
    // The browser may take a moment to release its profile.
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(
      (error) => console.warn(`Could not remove ${folder}: ${error.message}`),
    );
  }
}
