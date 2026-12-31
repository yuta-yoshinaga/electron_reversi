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
  const boardArrays = boardFields.every((key) => Array.isArray(board?.[key]) && board[key].length >= 6 && board[key].every((row: unknown) => Array.isArray(row) && row.length >= 6));
  const boardLists = Array.isArray(board?.mMasuPointB) && Array.isArray(board?.mMasuPointW) && Array.isArray(board?.mMasuHist);
  return boardArrays && boardLists && Number.isInteger(board.mMasuCnt) && board.mMasuCnt >= 6 && board.mMasuCnt <= 20 &&
    Number.isInteger(board.mMasuHistCur) && Number.isInteger(board.mMasuPointCntB) && Number.isInteger(board.mMasuPointCntW) &&
    Number.isInteger(board.mMasuBetCntB) && Number.isInteger(board.mMasuBetCntW) && setting !== null && typeof setting === "object" &&
    Number.isInteger(setting.mMasuCnt) && setting.mMasuCnt >= 6 && setting.mMasuCnt <= 20 &&
    ["mMode", "mType", "mPlayer", "mAssist", "mGameSpd", "mEndAnim", "mMasuCntMenu", "mPlayCpuInterVal", "mPlayDrawInterVal", "mEndDrawInterVal", "mEndInterVal", "mTheme"].every((key) => Object.hasOwn(setting, key)) &&
    Number.isInteger(value.mCurColor) && Array.isArray(value.mCpu) && Array.isArray(value.mEdge) && Number.isInteger(value.mGameEndSts) && Number.isInteger(value.mPlayLock);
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
    let saved: any = null;
    try { const raw = store.getItem(KEY); if (raw) saved = JSON.parse(raw); } catch (_) { saved = null; }
    const starts = func === "setSetting" || func === "resume";
    const sources: Array<() => any> = [];
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      if (saved.engine === ENGINE_VERSION && validSession(saved.session)) {
        sources.push(() => { const game = new ReversiPlay(); game.setSession(saved.session); return game; });
      }
      if (typeof saved.code === "string") sources.push(() => GameCookie.decode(saved.code));
    }
    if (starts) sources.push(() => new ReversiPlay());
    let play: any = null;
    for (const source of sources) {
      // A session can be damaged in ways that validSession misses; then the command throws, and the next source counts.
      try {
        play = source();
        if (play === null) continue;
        play.setmDelegate(new ReversiPlayDelegate(new ReversiPlayInterfaceImpl()));
        play.setmCallbacks(new CallbacksJson());
        if (starts) {
          if (func !== "resume" || !play.continueGame(setting)) { play.setSetting(setting); play.reset(); }
        } else if (func === "redraw") play.redraw();
        else if (func === "reset") play.reset();
        else if (func === "reversiPlay") play.play(Number(data.y), Number(data.x));
        else play.undo();
        break;
      } catch (_) { play = null; }
    }
    if (play === null) return { status: 409, body: EMPTY };
    const body = { Auth: "[SUCCESS]", Callbacks: play.getmCallbacks() };
    store.setItem(KEY, JSON.stringify({ engine: ENGINE_VERSION, session: play, code: play.isEnded() ? null : GameCookie.encode(play) }));
    return { status: 200, body };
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
