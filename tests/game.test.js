'use strict';
// Rules and game flow, run against both docs/js/<name>.js and docs/js/<name>.min.js:
// the page loads the .min.js files, and people edit the .js files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const JS_DIR = path.join(__dirname, '..', 'docs', 'js');
// The order of the <script> tags in docs/index.html, without func.js, which needs a DOM.
const MODULES = ['ReversiPoint', 'ReversiHistory', 'ReversiAnz', 'Reversi', 'ReversiSetting', 'ReversiPlay'];
const BLACK = 1;
const WHITE = 2;

// Load the scripts as the page does, with a fake clock and a seeded Math.random.
function load(suffix, seed = 1) {
  const timers = [];
  let now = 0;
  let order = 0;
  const context = vm.createContext({
    $: { extend: (deep, target, source) => source.map((row) => [...row]) },
    setTimeout: (fn, ms, ...args) => { timers.push({ at: now + (ms || 0), order: order++, fn, args }); },
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  });
  vm.runInContext('Math.random = random;', context);
  for (const name of MODULES) {
    vm.runInContext(fs.readFileSync(path.join(JS_DIR, name + suffix), 'utf8'), context, { filename: name + suffix });
  }
  const flush = () => {
    while (timers.length) {
      timers.sort((a, b) => a.at - b.at || a.order - b.order);
      const timer = timers.shift();
      now = timer.at;
      timer.fn(...timer.args);
    }
  };
  return { context, flush };
}

function newBoard(context, size = 8) {
  const board = new context.Reversi(size, 16);
  board.reset();
  return board;
}

function legalMoves(board, color, size = 8) {
  const moves = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (board.getMasuStsEna(color, y, x) !== 0) moves.push([y, x]);
  }
  return moves;
}

// '.' is empty, 'B' black, 'W' white.
function arrange(board, rows) {
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    const sts = '.BW'.indexOf(c);
    if (board.getMasuSts(y, x) !== sts) board.setMasuStsForcibly(sts, y, x);
  }));
  board.makeMasuSts(BLACK);
  board.makeMasuSts(WHITE);
}

function rowsOf(board, size = 8) {
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => '.BW'[board.getMasuSts(y, x)]).join(''));
}

// The number of move sequences of a length. The values are well known for Reversi, so they
// check the move generator and the flips without repeating their logic here.
function perft(board, color, depth) {
  if (depth === 1) return legalMoves(board, color).length;
  const before = rowsOf(board);
  let nodes = 0;
  for (const [y, x] of legalMoves(board, color)) {
    board.setMasuSts(color, y, x);
    nodes += perft(board, 3 - color, depth - 1);
    arrange(board, before);
  }
  return nodes;
}

// Play one game against the CPU, always taking the first legal move, and record all output.
function playGame(suffix, { seed, type, size, player }) {
  const { context, flush } = load(suffix, seed);
  const play = new context.ReversiPlay();
  const dialogs = [];
  const trace = [];
  play.setViewMsgDlgFunc((title, msg) => { dialogs.push([title, msg]); });
  play.setDrawSingleFunc((...args) => { trace.push(args.join()); });
  play.setCurColMsgFunc((text) => { trace.push(text); });
  play.setCurStsMsgFunc((text) => { trace.push(text); });
  const setting = new context.ReversiSetting();
  Object.assign(setting, { mType: type, mMasuCnt: size, mPlayer: player });
  play.setSetting(setting);
  play.reset();
  flush();
  let turns = 0;
  while (play.mGameEndSts === 0) {
    assert.ok(turns++ < size * size, 'the game does not end');
    const [move] = legalMoves(play.mReversi, player, size);
    assert.ok(move, 'the player has the turn without a legal move');
    play.reversiPlay(...move);
    flush();
  }
  return { dialogs, trace, turns, stones: rowsOf(play.mReversi, size).join('') };
}

const GAMES = [];
for (const type of [0, 1, 2]) {
  for (const size of [6, 8]) {
    for (const player of [BLACK, WHITE]) GAMES.push({ seed: 7 + GAMES.length, type, size, player });
  }
}

// Black-white results of GAMES, recorded from the current code. They change when the CPU
// plays differently: update them only when that is the purpose of the change.
const SCORES = [
  '19-17', '10-26', '13-51', '36-28',
  '10-26', '16-20', '19-45', '27-37',
  '9-27', '32-4', '31-33', '48-16',
];

for (const suffix of ['.js', '.min.js']) {
  test(`${suffix}: the opening position`, () => {
    const board = newBoard(load(suffix).context);
    assert.deepEqual(rowsOf(board), [
      '........', '........', '........', '...BW...', '...WB...', '........', '........', '........',
    ]);
    assert.deepEqual(legalMoves(board, BLACK), [[2, 4], [3, 5], [4, 2], [5, 3]]);
    assert.deepEqual(legalMoves(board, WHITE), [[2, 3], [3, 2], [4, 5], [5, 4]]);
    assert.equal(board.getGameEndSts(), 0);
  });

  test(`${suffix}: a move flips in all eight directions and stops at the own stone`, () => {
    const board = newBoard(load(suffix).context);
    arrange(board, [
      'B..B..B.', '.W.W.W..', '..WWW...', 'BWW.WWB.', '..WWW...', '.W.W.W..', 'B..B..BW', '........',
    ]);
    assert.equal(board.getMasuStsCnt(BLACK, 3, 3), 16);
    assert.equal(board.setMasuSts(BLACK, 3, 3), 0);
    assert.equal(board.getHistoryCnt(), 1);
    const { color, point } = board.getHistory(0);
    assert.deepEqual([color, point.y, point.x], [BLACK, 3, 3]);
    assert.deepEqual(rowsOf(board), [
      'B..B..B.', '.B.B.B..', '..BBB...', 'BBBBBBB.', '..BBB...', '.B.B.B..', 'B..B..BW', '........',
    ]);
  });

  test(`${suffix}: an illegal move changes nothing`, () => {
    const board = newBoard(load(suffix).context);
    const before = rowsOf(board);
    for (const [y, x] of [[0, 0], [3, 3], [2, 3], [-1, 0], [8, 8]]) {
      assert.notEqual(board.setMasuSts(BLACK, y, x), 0, `${y},${x}`);
    }
    assert.deepEqual(rowsOf(board), before);
    assert.equal(board.getHistoryCnt(), 0);
  });

  test(`${suffix}: one side without a move passes, both sides end the game`, () => {
    const board = newBoard(load(suffix).context);
    const empty = Array(7).fill('........');
    arrange(board, ['BW......', ...empty]);
    assert.equal(board.getColorEna(BLACK), 0);
    assert.notEqual(board.getColorEna(WHITE), 0);
    assert.equal(board.getGameEndSts(), 0);
    arrange(board, ['BB.....W', ...empty]);
    assert.notEqual(board.getGameEndSts(), 0);
  });

  test(`${suffix}: the known numbers of move sequences`, () => {
    const board = newBoard(load(suffix).context);
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((depth) => perft(board, BLACK, depth)), [4, 12, 56, 244, 1396, 8200]);
  });

  test(`${suffix}: games against the CPU end with one result`, () => {
    const scores = [];
    for (const game of GAMES) {
      const { dialogs, turns, stones } = playGame(suffix, game);
      const name = JSON.stringify(game);
      assert.ok(turns > 3, name);
      assert.equal(dialogs.filter(([title]) => title === 'ゲーム終了').length, 1, name);
      const [title, message] = dialogs.at(-1);
      assert.equal(title, 'ゲーム終了', name);
      const [, black, white, result] = message.match(/^プレイヤー1 = (\d+) プレイヤー2 = (\d+)(.+)$/);
      const own = Number(game.player === BLACK ? black : white);
      const cpu = Number(game.player === BLACK ? white : black);
      assert.equal(Number(black), stones.split('B').length - 1, name);
      assert.equal(Number(white), stones.split('W').length - 1, name);
      scores.push(`${black}-${white}`);
      const expected = own === cpu ? '引き分けです。' : own > cpu ? 'あなたの勝ちです。' : 'あなたの負けです。';
      assert.equal(result, expected, name);
    }
    assert.deepEqual(scores, SCORES);
  });
}

for (const suffix of ['.js', '.min.js']) {
  test(`${suffix}: the theme name reaches the page only as an attribute`, () => {
    const { context } = load(suffix);
    const theme = '"><script>alert(1)</script>';
    const link = { id: 'themeCss', rel: 'stylesheet', media: 'screen', href: `./css/theme/${theme}/bootstrap.min.css` };
    const handlers = {};
    let strings = [];
    let links = [];
    // A jQuery stand-in: every method returns the element, and all string arguments are kept.
    const query = (...args) => {
      const [selector, attributes] = args;
      strings.push(...args.filter((arg) => typeof arg === 'string'));
      if (selector === '<link>') links.push({ ...attributes });
      const element = new Proxy({}, {
        get: (_, method) => (...params) => {
          strings.push(...params.filter((param) => typeof param === 'string'));
          if (method === 'ready') params[0]();
          if (method === 'on') handlers[`${selector} ${params[1]}`] = params.at(-1);
          if (method === 'val') return selector.startsWith('#mTheme') ? theme : '#00ff00';
          if (['width', 'height'].includes(method) && params.length === 0) return 800;
          return element;
        },
      });
      return element;
    };
    context.$ = context.jQuery = Object.assign(query, context.$);
    context.window = {};
    context.document = {};
    context.console = { log() {} };
    const stored = JSON.stringify({ ...new context.ReversiSetting(), mTheme: theme });
    context.localStorage = { getItem: () => stored, setItem() {} };
    const check = (step) => {
      assert.deepEqual(links, [link], step);
      assert.deepEqual(strings.filter((text) => text.includes(theme) && text.trimStart().startsWith('<')), [], step);
      strings = [];
      links = [];
    };
    vm.runInContext(fs.readFileSync(path.join(JS_DIR, `func${suffix}`), 'utf8'), context);
    check('the stored setting on load');
    handlers['#appMenuModal .btn-primary']();
    check('the apply button');
  });
}

test('.js and .min.js draw the same games', () => {
  assert.equal(GAMES.length, 12);
  for (const game of GAMES) {
    const source = playGame('.js', game);
    assert.ok(source.trace.length > game.size ** 2);
    assert.deepEqual(playGame('.min.js', game), source, JSON.stringify(game));
  }
});
