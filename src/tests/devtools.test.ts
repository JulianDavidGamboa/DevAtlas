// The browser that draws the brand assets must never be left running, nor leave
// the script waiting forever. A small Node process stands in for it.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createSession, withBrowser } from '../../scripts/devtools.mjs';

function fakeSocket() {
  const sent: { id: number; method: string }[] = [];
  const socket = {
    onmessage: null as null | ((event: { data: string }) => void),
    onclose: null as null | (() => void),
    send: (text: string) => void sent.push(JSON.parse(text)),
  };
  const reply = (message: object) => socket.onmessage!({ data: JSON.stringify(message) });

  return { socket, sent, reply };
}

describe('createSession', () => {
  it('gives each request its own answer', async () => {
    const { socket, sent, reply } = fakeSocket();
    const send = createSession(socket);

    const first = send('Page.first');
    const second = send('Page.second');
    reply({ id: sent[1]!.id, result: 'b' });
    reply({ id: sent[0]!.id, result: 'a' });

    await expect(first).resolves.toBe('a');
    await expect(second).resolves.toBe('b');
  });

  it('rejects a request the browser refuses', async () => {
    const { socket, sent, reply } = fakeSocket();
    const answer = createSession(socket)('Page.navigate');

    reply({ id: sent[0]!.id, error: { message: 'No such page' } });

    await expect(answer).rejects.toThrow('Page.navigate: No such page');
  });

  it('rejects what is pending, and what comes later, once the connection closes', async () => {
    const { socket } = fakeSocket();
    const send = createSession(socket);
    const pending = [send('Page.first'), send('Page.second')];
    const settled = Promise.allSettled(pending);

    socket.onclose!();

    expect((await settled).map((result) => result.status)).toEqual(['rejected', 'rejected']);
    await expect(pending[0]).rejects.toThrow(/Page\.first: .*closed/);
    await expect(send('Page.third')).rejects.toThrow(/Page\.third: .*closed/);
  });

  it('rejects a request that gets no answer in time', async () => {
    const { socket } = fakeSocket();

    await expect(createSession(socket, { timeout: 20 })('Page.silent')).rejects.toThrow(
      /Page\.silent: no answer/,
    );
  });
});

describe('withBrowser', () => {
  const children: ChildProcess[] = [];
  const servers: { server: Server; sockets: Set<Socket> }[] = [];
  let profile = '';

  afterEach(() => {
    for (const child of children.splice(0)) child.kill('SIGKILL');
    for (const { server, sockets } of servers.splice(0)) {
      for (const socket of sockets) socket.destroy();
      server.close();
    }
  });

  /** A "browser" that stays alive, and writes the given port file if asked to. */
  const launch = (port?: number) => (folder: string) => {
    profile = folder;
    const write =
      port === undefined
        ? ''
        : `const fs = require('node:fs'); fs.mkdirSync(process.argv[1], { recursive: true });` +
          `fs.writeFileSync(require('node:path').join(process.argv[1], 'DevToolsActivePort'), '${port}\\n');`;
    const child = spawn(process.execPath, ['-e', `${write}setInterval(() => {}, 1000)`, folder], {
      stdio: 'ignore',
    });
    children.push(child);

    return child;
  };

  /** A DevTools endpoint that lists one page and, if asked to, accepts it. */
  async function devtools({ accept }: { accept: boolean }) {
    const sockets = new Set<Socket>();
    const server = createServer((_request, response) => {
      const { port } = server.address() as AddressInfo;
      response.end(
        JSON.stringify([{ type: 'page', webSocketDebuggerUrl: `ws://127.0.0.1:${port}/page` }]),
      );
    });
    server.on('connection', (socket) => sockets.add(socket));
    server.on('upgrade', (request, socket) => {
      if (!accept) return;
      const key = createHash('sha1')
        .update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
          `Sec-WebSocket-Accept: ${key}\r\n\r\n`,
      );
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    servers.push({ server, sockets });

    return (server.address() as AddressInfo).port;
  }

  /** A port with nothing listening on it. */
  async function closedPort() {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    await new Promise((resolve) => server.close(resolve));

    return port;
  }

  const hasStopped = (child: ChildProcess) =>
    child.exitCode !== null || child.signalCode !== null;
  const options = { startTimeout: 1500, requestTimeout: 100, exitTimeout: 2000 };

  const expectCleanedUp = () => {
    expect(children.every(hasStopped)).toBe(true);
    expect(profile).toContain('dev-atlas-assets-');
    expect(existsSync(dirname(profile))).toBe(false);
  };

  it('cleans up when the browser never opens its port', async () => {
    await expect(withBrowser({ ...options, launch: launch() }, async () => {})).rejects.toThrow(
      /did not start/,
    );
    expectCleanedUp();
  });

  it('cleans up when nothing answers on the port', async () => {
    const port = await closedPort();

    await expect(
      withBrowser({ ...options, launch: launch(port) }, async () => {}),
    ).rejects.toThrow();
    expectCleanedUp();
  });

  it('cleans up when the connection is never accepted', async () => {
    const port = await devtools({ accept: false });

    await expect(
      withBrowser({ ...options, launch: launch(port) }, async () => {}),
    ).rejects.toThrow(/did not connect/);
    expectCleanedUp();
  });

  it('gives up at once when the browser exits while starting', async () => {
    const exiting = (folder: string) => {
      profile = folder;
      const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
      children.push(child);

      return child;
    };

    await expect(
      withBrowser({ ...options, startTimeout: 60_000, launch: exiting }, async () => {}),
    ).rejects.toThrow(/exited/);
    expectCleanedUp();
  });

  it('cleans up when the browser cannot be launched', async () => {
    const missing = (folder: string) => {
      profile = folder;

      return spawn(join(folder, 'no-such-browser'), [], { stdio: 'ignore' });
    };

    await expect(withBrowser({ ...options, launch: missing }, async () => {})).rejects.toThrow(
      /could not be started/,
    );
    expectCleanedUp();
  });

  it('stops a browser that does not close when asked, even after a failure', async () => {
    const port = await devtools({ accept: true });

    await expect(
      withBrowser(
        { ...options, exitTimeout: 100, launch: launch(port) },
        async (send: ReturnType<typeof createSession>) => {
          await send('Page.navigate');
        },
      ),
    ).rejects.toThrow(/Page\.navigate: no answer/);
    expectCleanedUp();
  });
});
