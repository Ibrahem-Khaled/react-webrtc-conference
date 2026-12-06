import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import {
  createSignalingServer,
  parseClientMessage,
  isValidRoomId,
  sanitizeUserName,
  sanitizeRoomConfig,
} from './index.js';

function startTestServer(options = {}) {
  const instance = createSignalingServer({
    port: 0,
    enableHeartbeat: false,
    enableLogging: false,
    ...options,
  });

  return new Promise((resolve, reject) => {
    instance.server.once('error', reject);
    instance.server.listen(0, '127.0.0.1', () => {
      const address = instance.server.address();
      resolve({
        ...instance,
        url: `ws://127.0.0.1:${address.port}`,
        httpUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function connectClient(url, options = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, options);
    const queue = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (waiters.length > 0) {
        const waiter = waiters.shift();
        waiter(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.nextMessage = (timeoutMs = 2000) => {
      if (queue.length > 0) {
        return Promise.resolve(queue.shift());
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          const idx = waiters.indexOf(onMsg);
          if (idx >= 0) waiters.splice(idx, 1);
          rej(new Error('Timed out waiting for WebSocket message'));
        }, timeoutMs);

        const onMsg = (msg) => {
          clearTimeout(timer);
          res(msg);
        };
        waiters.push(onMsg);
      });
    };

    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

test('unit validators reject malformed messages, control chars, and invalid rooms', () => {
  assert.equal(parseClientMessage('null').ok, false);
  assert.equal(parseClientMessage('[]').ok, false);
  assert.equal(parseClientMessage('{"type":"JOIN_ROOM","payload":null}').ok, false);
  assert.equal(parseClientMessage('{"type":"JOIN_ROOM"}').ok, true);

  assert.equal(isValidRoomId(''), false);
  assert.equal(isValidRoomId('   '), false);
  assert.equal(isValidRoomId('__proto__'), false);
  assert.equal(isValidRoomId('room\x00bad'), false);
  assert.equal(isValidRoomId('room-123'), true);

  assert.equal(sanitizeUserName('  أحمد\x07  '), 'أحمد');
  assert.equal(sanitizeUserName('   '), 'Guest');

  assert.deepEqual(sanitizeRoomConfig({ isSupervised: false, mandatoryCamera: true }), {
    isSupervised: false,
    mandatoryCamera: false,
    employeeFocusView: false,
  });
});

test('malformed frames never crash the server and return ERROR', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const client = await connectClient(srv.url);
  t.after(() => client.close());

  client.send('null');
  const err1 = await client.nextMessage();
  assert.equal(err1.type, 'ERROR');

  client.send(JSON.stringify({ type: 'JOIN_ROOM' }));
  const err2 = await client.nextMessage();
  assert.equal(err2.type, 'ERROR');

  const healthRes = await fetch(`${srv.httpUrl}/health`);
  assert.equal(healthRes.status, 200);
  const body = await healthRes.json();
  assert.equal(body.status, 'online');
});

test('host leaving promotes oldest peer and disables supervision automatically', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const hostWs = await connectClient(srv.url);
  const peerWs = await connectClient(srv.url);
  t.after(() => {
    if (hostWs.readyState === WebSocket.OPEN) hostWs.close();
    if (peerWs.readyState === WebSocket.OPEN) peerWs.close();
  });

  hostWs.send(
    JSON.stringify({
      type: 'JOIN_ROOM',
      payload: {
        roomId: 'room-handover',
        userName: 'HostUser',
        roomConfig: { isSupervised: true, mandatoryCamera: true, employeeFocusView: true },
      },
    })
  );
  const hostJoined = await hostWs.nextMessage();
  assert.equal(hostJoined.type, 'ROOM_JOINED');
  assert.equal(hostJoined.payload.isHost, true);
  assert.equal(hostJoined.payload.roomConfig.isSupervised, true);

  peerWs.send(
    JSON.stringify({
      type: 'JOIN_ROOM',
      payload: { roomId: 'room-handover', userName: 'ParticipantUser' },
    })
  );
  const peerJoined = await peerWs.nextMessage();
  assert.equal(peerJoined.type, 'ROOM_JOINED');
  assert.equal(peerJoined.payload.isHost, false);
  assert.equal(peerJoined.payload.roomConfig.mandatoryCamera, true);

  // Consume PEER_JOINED on host
  const notifyHost = await hostWs.nextMessage();
  assert.equal(notifyHost.type, 'PEER_JOINED');

  // Host disconnects
  hostWs.close();

  const msg1 = await peerWs.nextMessage();
  const msg2 = await peerWs.nextMessage();
  assert.equal(msg1.type, 'PEER_LEFT');
  assert.equal(msg2.type, 'ROOM_CONFIG_UPDATED');
  assert.equal(msg2.payload.hostPeerId, peerJoined.payload.peerId);
  assert.equal(msg2.payload.hostChanged, true);
  assert.deepEqual(msg2.payload.roomConfig, {
    isSupervised: false,
    mandatoryCamera: false,
    employeeFocusView: false,
  });
});

test('rate limiter protects server from flooding', async (t) => {
  const srv = await startTestServer({
    rateLimitWindowMs: 1000,
    rateLimitMaxMessages: 3,
    rateLimitDisconnectThreshold: 10,
  });
  t.after(() => srv.close());

  const client = await connectClient(srv.url);
  t.after(() => {
    if (client.readyState === WebSocket.OPEN) client.close();
  });

  for (let i = 0; i < 5; i += 1) {
    client.send(JSON.stringify({ type: 'WHITEBOARD_CLEAR', payload: {} }));
  }

  const errMsg = await client.nextMessage();
  assert.equal(errMsg.type, 'ERROR');
});

test('origin allow-list rejects unauthorized WebSocket upgrades when configured', async (t) => {
  const srv = await startTestServer({ allowedOrigins: ['https://lamma.app'] });
  t.after(() => srv.close());

  await assert.rejects(
    () => connectClient(srv.url, { headers: { Origin: 'https://evil.example' } }),
    /403|Unexpected server response/
  );

  const validClient = await connectClient(srv.url, { headers: { Origin: 'https://lamma.app' } });
  assert.equal(validClient.readyState, WebSocket.OPEN);
  validClient.close();
});
