import ReversiPlay = require("./model/ReversiPlay");
import ReversiSetting = require("./model/ReversiSetting");
import ReversiInteractor = require("./usecase/ReversiInteractor");
import GameCookie = require("./adapter/GameCookie");
import ReversiJsonPresenter = require("./adapter/ReversiJsonPresenter");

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
const restoreSession = (session: any): any => {
  const play = new ReversiPlay();
  play.setSession(session);
  return play;
};
type Played = { play: any; body: any };
const operate = (play: any, operation: (interactor: ReversiInteractor) => void): Played => {
  const presenter = new ReversiJsonPresenter();
  operation(new ReversiInteractor(play, presenter));
  return { play, body: presenter.response() };
};
const startGame = (setting: any): Played => operate(new ReversiPlay(), (interactor) => interactor.setSetting(setting));
const run = (play: any, func: string, data: any, setting: any): Played => operate(play, (interactor) => {
  if (func === "resume") interactor.resume(setting, true);
  else if (func === "redraw") interactor.redraw();
  else if (func === "reset") interactor.reset();
  else if (func === "reversiPlay") interactor.play(Number(data.y), Number(data.x));
  else interactor.undo();
});
const save = ({ play, body }: Played, store: StorageLike): { status: number; body: any } => {
  store.setItem(KEY, JSON.stringify({ engine: ENGINE_VERSION, session: play, code: play.isEnded() ? null : GameCookie.encode(play) }));
  return { status: 200, body };
};
const isReadable = (code: any): boolean => {
  if (typeof code !== "string") return false;
  try { return GameCookie.decode(code) !== null; }
  catch (_) { return false; }
};
const answer = (data: any, store: StorageLike): { status: number; body: any } => {
  try {
    const func = data?.func;
    if (!["setSetting", "resume", "reset", "redraw", "undo", "reversiPlay"].includes(func)) return { status: 200, body: EMPTY };
    let setting: any = null;
    if (func === "setSetting" || func === "resume") {
      setting = ReversiSetting.fromPara(data.para);
      if (setting === null) return { status: 400, body: EMPTY };
    }
    if (func === "setSetting") return save(startGame(setting), store);
    let saved: any = null;
    try { const raw = store.getItem(KEY); if (raw) saved = JSON.parse(raw); } catch (_) { saved = null; }
    const sources: Array<() => any> = [];
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      if (saved.engine === ENGINE_VERSION && validSession(saved.session)) {
        sources.push(() => restoreSession(saved.session));
      }
      if (typeof saved.code === "string") sources.push(() => GameCookie.decode(saved.code));
    }
    let played: Played | null = null;
    for (const source of sources) {
      try {
        const play = source();
        if (play === null) continue;
        played = run(play, func, data, setting);
        break;
      } catch (_) { played = null; }
    }
    if (played !== null) return save(played, store);
    // The engine failed, not the stored game: a 409 or a new game would make the player lose it.
    if (isReadable(saved?.code)) return { status: 500, body: "error" };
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
