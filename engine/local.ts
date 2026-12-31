import ReversiPlay = require("./ReversiPlay");
import ReversiSetting = require("./ReversiSetting");
import CallbacksJson = require("./CallbacksJson");
import ReversiPlayDelegate = require("./ReversiPlayDelegate");
import ReversiPlayInterfaceImpl = require("./ReversiPlayInterfaceImpl");
import GameCookie = require("./GameCookie");

declare const ENGINE_VERSION: string;
// Answers the commands of the shared page as POST /FrontController of reversinodejs does, without a server.
// Every command reads the game from the storage, because another tab may have changed it.
const KEY = "reversi-game-electron";
const EMPTY = { Auth: "", Callbacks: { Funcs: [] } };
interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; }
// GameCookie restores a game from its moves when the session comes from another version or is damaged.
const validSession = (value: any): boolean => {
  const board = value?.mReversi;
  const setting = value?.mSetting;
  const boardFields = ["mMasuSts", "mMasuStsOld", "mMasuStsEnaB", "mMasuStsCntB", "mMasuStsEnaW", "mMasuStsCntW"];
  const boardArrays = boardFields.every((key) => Array.isArray(board?.[key]) && board[key].length === board.mMasuCntMax && board[key].every((row: unknown) => Array.isArray(row) && row.length === board.mMasuCntMax));
  const boardLists = Array.isArray(board?.mMasuPointB) && Array.isArray(board?.mMasuPointW) && Array.isArray(board?.mMasuHist);
  return boardArrays && boardLists &&
    Number.isInteger(board.mMasuCntMax) && board.mMasuCntMax >= 6 && board.mMasuCntMax <= 16 &&
    board.mMasuPointB.length === board.mMasuCntMax * board.mMasuCntMax &&
    board.mMasuPointW.length === board.mMasuCntMax * board.mMasuCntMax &&
    board.mMasuHist.length === board.mMasuCntMax * board.mMasuCntMax &&
    Number.isInteger(board.mMasuCnt) && board.mMasuCnt >= 6 && board.mMasuCnt <= board.mMasuCntMax &&
    Number.isInteger(board.mMasuHistCur) && Number.isInteger(board.mMasuPointCntB) &&
    Number.isInteger(board.mMasuPointCntW) &&
    Number.isInteger(board.mMasuBetCntB) && Number.isInteger(board.mMasuBetCntW) &&
    setting !== null && typeof setting === "object" &&
    Number.isInteger(setting.mMasuCnt) && setting.mMasuCnt >= 6 && setting.mMasuCnt <= 20 &&
    ["mMode", "mType", "mPlayer", "mAssist", "mGameSpd", "mEndAnim", "mMasuCntMenu", "mPlayCpuInterVal", "mPlayDrawInterVal", "mEndDrawInterVal", "mEndInterVal", "mTheme"].every((key) => Object.hasOwn(setting, key)) &&
    Number.isInteger(value.mCurColor) && Array.isArray(value.mCpu) && Array.isArray(value.mEdge) && Number.isInteger(value.mGameEndSts) && Number.isInteger(value.mPlayLock);
};
const newPlay = (): any => {
  return attachHandlers(new ReversiPlay());
};
const attachHandlers = (play: any): any => {
  play.setmDelegate(new ReversiPlayDelegate(new ReversiPlayInterfaceImpl()));
  play.setmCallbacks(new CallbacksJson());
  return play;
};
const startGame = (setting: any): any => {
  const play = newPlay();
  play.setSetting(setting);
  play.reset();
  return play;
};
const restoreSession = (session: any): any => {
  const play = new ReversiPlay();
  play.setSession(session);
  return attachHandlers(play);
};
const restoreCookie = (code: string): any => {
  const play = GameCookie.decode(code);
  return play === null ? null : attachHandlers(play);
};
const save = (play: any, store: StorageLike): { status: number; body: any } => {
  const body = { Auth: "[SUCCESS]", Callbacks: play.getmCallbacks() };
  store.setItem(KEY, JSON.stringify({ engine: ENGINE_VERSION, session: play, code: play.isEnded() ? null : GameCookie.encode(play) }));
  return { status: 200, body };
};
const run = (play: any, func: string, data: any): any => {
  if (func === "redraw") play.redraw();
  else if (func === "reset") play.reset();
  else if (func === "reversiPlay") play.play(Number(data.y), Number(data.x));
  else play.undo();
  return play;
};
const isReadable = (code: any): boolean => {
  if (typeof code !== "string") return false;
  try { return GameCookie.decode(code) !== null; }
  catch (_) { return false; }
};
const answer = (data: any, store: StorageLike): { status: number; body: any } => {
  try {
    const func = data && data.func;
    if (!["setSetting", "resume", "reset", "redraw", "undo", "reversiPlay"].includes(func)) return { status: 200, body: EMPTY };
    let setting: any = null;
    if (func === "setSetting" || func === "resume") {
      setting = ReversiSetting.fromPara(data.para);
      if (setting === null) return { status: 400, body: EMPTY };
    }
    if (func === "setSetting") {
      const play = startGame(setting);
      return save(play, store);
    }
    let saved: any = null;
    try { const raw = store.getItem(KEY); if (raw) saved = JSON.parse(raw); } catch (_) { saved = null; }
    const sources: Array<() => any> = [];
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      if (saved.engine === ENGINE_VERSION && validSession(saved.session)) {
        sources.push(() => restoreSession(saved.session));
      }
      if (typeof saved.code === "string") sources.push(() => restoreCookie(saved.code));
    }
    let play: any = null;
    let otherGame = false; // The page asks for a game with other settings than the stored one.
    for (const source of sources) {
      try {
        play = source();
        if (play === null) continue;
        if (func === "resume") otherGame = !play.continueGame(setting);
        else run(play, func, data);
        break;
      } catch (_) { play = null; }
    }
    if (play !== null && !otherGame) return save(play, store);
    // The engine failed, not the stored game: a 409 or a new game would make the player lose it.
    if (!otherGame && isReadable(saved?.code)) return { status: 500, body: "error" };
    if (func === "resume") return save(startGame(setting), store);
    return { status: 409, body: EMPTY };
  } catch (_) { return { status: 500, body: "error" }; }
};
const install = (jquery: any, store: StorageLike): void => {
  jquery.ajaxTransport("+json", (options: any, originalOptions: any) => {
    if (typeof options.url !== "string" || !options.url.startsWith("local:")) return undefined;
    let aborted = false;
    return { send(_headers: any, complete: (status: number, statusText: string, responses: any, headers: string) => void) {
      setTimeout(() => {
        if (aborted) return;
        try { const result = answer(originalOptions.data, store); complete(result.status, result.status === 200 ? "success" : "error", { text: JSON.stringify(result.body) }, "Content-Type: application/json; charset=utf-8\r\n"); }
        catch (_) { complete(500, "error", { text: "error" }, ""); }
      }, 0);
    }, abort() { aborted = true; } };
  });
};
const root: any = globalThis as any;
root.ReversiLocal = { answer, install };
if (root.jQuery && root.localStorage) install(root.jQuery, root.localStorage);
