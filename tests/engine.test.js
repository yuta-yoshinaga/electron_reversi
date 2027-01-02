'use strict';
// Checks docs/local/engine.js, the file that the page loads: the answers to the commands of
// the shared page, and the game that it keeps in the storage of the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

require('../docs/local/engine.js');
const { answer, install } = globalThis.ReversiLocal;
const KEY = 'reversi-game-electron';
const EMPTY = { Auth: '', Callbacks: { Funcs: [] } };
const plain = (value) => JSON.parse(JSON.stringify(value));

class Store {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
  get saved() { return JSON.parse(this.getItem(KEY)); }
  change(values) { this.setItem(KEY, JSON.stringify({ ...this.saved, ...values })); }
}

const start = (store, setting = {}, func = 'setSetting') => answer({ func, para: JSON.stringify(setting) }, store);
const play = (store, y, x) => answer({ func: 'reversiPlay', y, x }, store);
const events = (reply, name) => plain(reply.body.Callbacks.Funcs).filter((event) => event.Function === name);
const movesOf = (reply) => events(reply, 'Moves').at(-1).Param1;

function succeeds(reply) {
  assert.equal(reply.status, 200);
  assert.equal(reply.body.Auth, '[SUCCESS]');
  return reply;
}
function refuses(reply, status, message) {
  assert.deepEqual(plain(reply), { status, body: EMPTY }, message);
}

// The CPU picks with Math.random. This is the sequence of the recording in reversinodejs.
function withFixedRandom(run) {
  const original = Math.random;
  let state = 1;
  Math.random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  try { return run(); } finally { Math.random = original; }
}

function firstLegalMove({ mCurColor, mReversi }, size) {
  const squares = mCurColor === 1 ? mReversi.mMasuStsEnaB : mReversi.mMasuStsEnaW;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (squares[y][x] !== 0) return [y, x];
  return [0, 0]; // The player has to pass; any square makes the game go on.
}

// Plays as test/golden.test.js in reversinodejs does, but through the commands and the storage.
function playGame(setting) {
  const store = new Store();
  const size = setting.MasuCnt ?? 8;
  const replies = crypto.createHash('sha256');
  let reply = succeeds(start(store, setting));
  let requests = 0;
  for (;;) {
    replies.update(JSON.stringify(reply.body.Callbacks));
    if (store.saved.session.mGameEndSts === 1) break;
    assert.ok(++requests <= size * size * 2, 'the game does not end');
    reply = succeeds(play(store, ...firstLegalMove(store.saved.session, size)));
  }
  const board = store.saved.session.mReversi.mMasuSts.slice(0, size).map((row) => row.slice(0, size).join(''));
  return { result: { requests, board, replies: replies.digest('hex') }, reply, store };
}

const games = {
  'two players, 6x6': { Mode: 1, MasuCnt: 6 },
  'two players, 8x8': { Mode: 1, MasuCnt: 8 },
  'two players, 16x16': { Mode: 1, MasuCnt: 16 },
  'two players, 10x10, no assist, no end animation': { Mode: 1, MasuCnt: 10, Assist: 0, EndAnim: 0 },
};
for (const [Type, level] of ['easy', 'normal', 'hard', 'fair'].entries()) {
  for (const [Player, color] of [[1, 'black'], [2, 'white']]) {
    games[`${color} against the ${level} CPU, 8x8`] = { Mode: 0, Type, Player };
  }
}
const golden = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden.json'), 'utf8'));

test('the recording has exactly the games of this file', () => {
  assert.equal(Object.keys(golden).length, 12);
  assert.deepEqual(Object.keys(golden).sort(), Object.keys(games).sort());
});
for (const [name, setting] of Object.entries(games)) {
  test(`the recorded game: ${name}`, () => {
    assert.deepEqual(withFixedRandom(() => playGame(setting)).result, golden[name]);
  });
}

test('commands for a missing game answer 409 and store nothing', () => {
  for (const func of ['reversiPlay', 'reset', 'redraw', 'undo']) {
    const store = new Store();
    refuses(answer({ func, y: 2, x: 4 }, store), 409, func);
    assert.equal(store.values.size, 0, func);
  }
});

test('invalid settings answer 400 and keep the game', () => {
  const store = new Store();
  start(store, { Mode: 1 });
  succeeds(play(store, 2, 4));
  const before = store.getItem(KEY);
  for (const func of ['setSetting', 'resume']) {
    for (const para of ['{', '[]', undefined, '{"MasuCnt":21}', '{"Mode":"1"}', JSON.stringify({ Theme: 'あ'.repeat(22) })]) {
      refuses(answer({ func, para }, store), 400, `${func} ${para}`);
    }
  }
  assert.equal(store.getItem(KEY), before);
  succeeds(start(store, { Theme: 'あ'.repeat(21) }));
});

test('an unknown command does nothing', () => {
  const store = new Store();
  refuses(answer({ func: 'other' }, store), 200);
  assert.equal(store.values.size, 0);
  start(store);
  const before = store.getItem(KEY);
  refuses(answer({ func: 'other' }, store), 200);
  assert.equal(store.getItem(KEY), before);
});

test('resume continues the game, and setSetting and reset start another', () => {
  const store = new Store();
  start(store, { Mode: 1 });
  assert.equal(movesOf(succeeds(play(store, 2, 4))), '1e3');
  assert.equal(movesOf(succeeds(start(store, { Mode: 1, Assist: 0 }, 'resume'))), '1e3');
  assert.equal(movesOf(succeeds(start(store, { Mode: 1, MasuCnt: 6 }, 'resume'))), '');
  succeeds(play(store, 1, 3));
  assert.equal(movesOf(succeeds(answer({ func: 'reset' }, store))), '');
  succeeds(play(store, 1, 3));
  assert.equal(movesOf(succeeds(start(store, { Mode: 1, MasuCnt: 6 }))), '');
});

test('undo takes back a move', () => {
  const store = new Store();
  start(store, { Mode: 1 });
  play(store, 2, 4);
  assert.equal(movesOf(succeeds(answer({ func: 'undo' }, store))), '');
});

test('every command reads the game from the storage, because another tab may have changed it', () => {
  const store = new Store();
  start(store, { Mode: 1 });
  const other = store.getItem(KEY);
  play(store, 2, 4);
  store.setItem(KEY, other);
  assert.equal(movesOf(succeeds(answer({ func: 'redraw' }, store))), '');
});

test('a game of another version, or with a damaged session, goes on from its moves', () => {
  const damages = [
    { engine: 'older' }, { session: null }, { session: {} }, { session: 'x' }, { session: { mReversi: {} } },
  ];
  for (const change of damages) {
    const store = new Store();
    start(store, { Mode: 1 });
    play(store, 2, 4);
    const intact = plain(answer({ func: 'redraw' }, store));
    store.change(change);
    const name = JSON.stringify(change);
    const reply = succeeds(answer({ func: 'redraw' }, store));
    assert.equal(movesOf(reply), '1e3', name);
    assert.deepEqual(plain(reply), intact, name);
    assert.equal(movesOf(succeeds(play(store, 2, 3))), '1e3 2d3', name);
  }
});

test('a session with deeper damage neither stops the game nor blocks a new one', () => {
  const damages = [{ mMasuPointB: [], mMasuPointW: [] }, { mMasuHist: [], mMasuHistCur: 1 }, { mMasuHistCur: 9999 }];
  for (const damage of damages) {
    for (const [data, moves] of [
      [{ func: 'reversiPlay', y: 2, x: 3 }, '1e3 2d3'], [{ func: 'undo' }, ''], [{ func: 'reset' }, ''],
      [{ func: 'resume', para: '{"Mode":1}' }, '1e3'], [{ func: 'setSetting', para: '{"Mode":1}' }, ''],
    ]) {
      const store = new Store();
      start(store, { Mode: 1 });
      play(store, 2, 4);
      const { session } = store.saved;
      store.change({ session: { ...session, mReversi: { ...session.mReversi, ...damage } } });
      assert.equal(movesOf(succeeds(answer(data, store))), moves, `${data.func} ${JSON.stringify(damage)}`);
    }
  }
});

// Runs a command while the engine fails: when the CPU picks a move, or when a reply is made from the events.
function withFailure(kind, run) {
  const { random } = Math;
  const { map } = Array.prototype;
  if (kind === 'cpu') Math.random = () => { throw new Error('the engine failed'); };
  else {
    Array.prototype.map = function (...args) {
      if (this.some((item) => item?.type === 'moves')) throw new Error('the engine failed');
      return map.apply(this, args);
    };
  }
  try { return run(); } finally { Math.random = random; Array.prototype.map = map; }
}

test('a failure of the engine answers 500 and keeps the game', () => {
  const store = new Store();
  start(store, { Mode: 0 });
  succeeds(play(store, 2, 4));
  const before = store.getItem(KEY);
  const [y, x] = firstLegalMove(store.saved.session, 8);
  assert.equal(withFailure('cpu', () => play(store, y, x)).status, 500);
  assert.equal(store.getItem(KEY), before);
  for (const data of [{ func: 'resume', para: '{"Mode":0}' }, { func: 'redraw' }, { func: 'undo' }]) {
    assert.equal(withFailure('reply', () => answer(data, store)).status, 500, data.func);
    assert.equal(store.getItem(KEY), before, data.func);
  }
  succeeds(play(store, y, x));
});

test('setSetting takes nothing over from the stored game', () => {
  const store = new Store();
  start(store, { Mode: 1 });
  const { session } = store.saved;
  const { mMasuCntMax, ...mReversi } = session.mReversi;
  assert.equal(typeof mMasuCntMax, 'number');
  store.change({ session: { ...session, mReversi } });
  assert.equal(movesOf(succeeds(play(store, 2, 4))), '1e3'); // From the moves, not the damaged session.
  store.change({ session: { ...session, mReversi, mSpare: 1 } });
  succeeds(start(store, { Mode: 1 }));
  assert.equal(store.saved.session.mReversi.mMasuCntMax, mMasuCntMax);
  assert.equal(movesOf(succeeds(play(store, 2, 4))), '1e3');
});

test('a game that cannot be read is lost, and a new one can start', () => {
  for (const value of ['', '{', 'null', '1', '[]', '{}', '{"engine":"older","session":{},"code":"2.9"}', '{"code":5}']) {
    const store = new Store();
    store.setItem(KEY, value);
    refuses(answer({ func: 'redraw' }, store), 409, value);
    succeeds(start(store, {}, 'resume'));
    succeeds(answer({ func: 'redraw' }, store));
  }
});

test('a finished game keeps its result', () => {
  const { reply, store } = playGame({ Mode: 1, MasuCnt: 6 });
  const result = events(reply, 'GameResult');
  assert.equal(result.length, 1);
  assert.deepEqual(events(succeeds(answer({ func: 'redraw' }, store)), 'GameResult'), result);
  store.change({ engine: 'older' }); // Only games that go on can be restored from their moves.
  refuses(answer({ func: 'redraw' }, store), 409);
});

test('the transport answers local addresses only, later, and reports failures', async () => {
  let factory;
  const store = new Store();
  install({ ajaxTransport: (type, make) => { assert.equal(type, '+json'); factory = make; } }, store);
  assert.equal(factory({ url: './FrontController' }, { data: {} }), undefined);
  assert.equal(factory({ url: 'https://example.com/?local:' }, { data: {} }), undefined);
  const send = (data) => {
    const transport = factory({ url: 'local:game' }, { data });
    let returned = false;
    const done = new Promise((resolve) => transport.send({}, (status, _text, responses) => resolve({ returned, status, responses })));
    returned = true;
    return done;
  };
  const started = await send({ func: 'setSetting', para: '{"Mode":1}' });
  assert.equal(started.returned, true);
  assert.equal(started.status, 200);
  assert.equal(JSON.parse(started.responses.text).Auth, '[SUCCESS]');
  assert.equal((await send({ func: 'setSetting', para: '{' })).status, 400);
  store.setItem = () => { throw new Error('the storage is full'); };
  assert.equal((await send({ func: 'reversiPlay', y: 2, x: 4 })).status, 500);

  const aborted = factory({ url: 'local:game' }, { data: { func: 'redraw' } });
  let calls = 0;
  aborted.send({}, () => { calls++; });
  aborted.abort();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 0);
});
