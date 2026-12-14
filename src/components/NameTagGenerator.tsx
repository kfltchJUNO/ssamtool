"use client";

import { useState, useCallback, useEffect, type CSSProperties } from "react";
import { useAuth } from "@/context/AuthContext";
import GateBanner from "@/components/GateBanner";

// ── 글꼴 목록 (로그인하면 전부 사용 가능) ─────────────────────────
const FONTS = [
  { id: "noto",     label: "기본체",     css: "'Noto Sans KR', sans-serif" },
  { id: "gothic",   label: "고딕체",     css: "'Nanum Gothic', sans-serif" },
  { id: "myeongjo", label: "명조체",     css: "'Nanum Myeongjo', serif" },
  { id: "pen",      label: "손글씨체",   css: "'Nanum Pen Script', cursive" },
  { id: "brush",    label: "붓글씨체",   css: "'Nanum Brush Script', cursive" },
  { id: "square",   label: "나눔스퀘어", css: "'Nanum Square', sans-serif" },
  { id: "gmarket",  label: "지마켓Sans", css: "'GmarketSans', sans-serif" },
  { id: "black",    label: "검은고딕",   css: "'Black Han Sans', sans-serif" },
  { id: "jua",      label: "주아체",     css: "'Jua', sans-serif" },
  { id: "gaegu",    label: "개구체",     css: "'Gaegu', cursive" },
];

// ── 이모지 ────────────────────────────────────────────────────────
const EMOJI_SETS = [
  { id: "spring", label: "봄",   icon: "🌸", emojis: ["🌸","🌷","🌱","🐝","🦋","🌼","🐣","🌿"] },
  { id: "summer", label: "여름", icon: "☀️", emojis: ["☀️","🍉","🏖️","🌊","🐠","🌻","🦕","🍦"] },
  { id: "autumn", label: "가을", icon: "🍁", emojis: ["🍁","🍂","🌰","🎃","🍄","🦔","🍎","🐿️"] },
  { id: "winter", label: "겨울", icon: "❄️", emojis: ["❄️","⛄","🧣","🎄","🐧","🌨️","🧤","🦌"] },
];

type EmojiMode = "none" | "smile" | "set" | "random";
type TraceMode = "normal" | "light" | "outline";

interface NameEntry { id: string; name: string; emoji: string; }

const TRACE_OPTIONS: { id: TraceMode; label: string; desc: string }[] = [
  { id: "normal",  label: "일반 (진하게)",         desc: "기본 진한 검정 글자로 인쇄합니다." },
  { id: "light",   label: "✏️ 따라 쓰기 (연하게)", desc: "초급 학습자가 연필·사인펜으로 이름을 직접 따라 써볼 수 있도록 연한 회색으로 인쇄합니다." },
  { id: "outline", label: "⬜ 속빈 글자",          desc: "글자 테두리만 인쇄되어 이름 따라 쓰기나 색칠 활동에 활용할 수 있습니다." },
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const PRESET = ["김준호","이서준","박지우","최민준","정하윤","강서연","조서준","윤예린","임지호","한수아"];

function randomFrom<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

const GFONT = "https://fonts.googleapis.com/css2?family=Nanum+Gothic&family=Nanum+Myeongjo&family=Nanum+Pen+Script&family=Nanum+Brush+Script&family=Nanum+Square&family=Black+Han+Sans&family=Jua&family=Gaegu&display=swap";

interface NameTagProps {
  preloadedStudents?: string[];
  preloadedLabel?: string;
  onOpenClassPanel?: () => void;
  isLoggedIn?: boolean;
}

export default function NameTagGenerator({ preloadedStudents = [], preloadedLabel = "", onOpenClassPanel, isLoggedIn }: NameTagProps) {
  const { user } = useAuth();
  const loggedIn = isLoggedIn ?? !!user;   // 로그인 여부만으로 전체 기능 게이트

  const [namesInput, setNamesInput] = useState("");
  const [entries,    setEntries]    = useState<NameEntry[]>([]);
  const [fontId,     setFontId]     = useState("noto");
  const [emojiMode,  setEmojiMode]  = useState<EmojiMode>("none");
  const [activeSet,  setActiveSet]  = useState("spring");
  const [showPreview,setShowPreview]= useState(false);
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [traceMode,  setTraceMode]  = useState<TraceMode>("normal");

  // 반에서 명단 불러오기
  useEffect(() => {
    if (preloadedStudents.length > 0) {
      setNamesInput(preloadedStudents.join("\n"));
    }
  }, [preloadedStudents]);

  // 비로그인 시 글꼴/이모지를 기본값으로 강제 (로그인 풀리는 경우 대비)
  useEffect(() => {
    if (!loggedIn) { setFontId("noto"); setEmojiMode("none"); }
  }, [loggedIn]);

  const currentFont = FONTS.find(f => f.id === fontId) || FONTS[0];
  const currentSet  = EMOJI_SETS.find(s => s.id === activeSet) || EMOJI_SETS[0];

  const resolveEmoji = useCallback((mode: EmojiMode): string => {
    if (mode === "none")   return "";
    if (mode === "smile")  return "😊";
    return randomFrom(currentSet.emojis);
  }, [currentSet]);

  const generate = useCallback(() => {
    const lines = namesInput.split(/[\n,、]/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return;
    setEntries(lines.map((name, i) => ({ id: `e-${i}-${Date.now()}`, name, emoji: resolveEmoji(emojiMode) })));
    setShowPreview(true);
  }, [namesInput, emojiMode, resolveEmoji]);

  const reshuffleEmoji = (id: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, emoji: resolveEmoji(emojiMode) } : e));
  };

  const openLogin = () => document.dispatchEvent(new CustomEvent("ssamtool:openLogin"));

  return (
    <>
      <link rel="stylesheet" href={GFONT} />

      <div className="space-y-5">
        {/* 입력 섹션 */}
        <div className="bg-white rounded-xl border border-[#E8E0D0] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#1B4332] text-lg">이름표 생성기</h2>
            <div className="flex items-center gap-3">
              {loggedIn && onOpenClassPanel && (
                <button onClick={onOpenClassPanel} className="flex items-center gap-1 text-xs text-[#1B4332] font-semibold bg-[#F0FFF4] border border-[#9AE6B4] px-2.5 py-1 rounded-lg hover:bg-[#D4EDDA] transition-colors">
                  👥 반 불러오기
                </button>
              )}
              <button onClick={() => setNamesInput(PRESET.join("\n"))} className="text-xs text-[#2D6A4F] underline underline-offset-2">예시</button>
            </div>
          </div>

          {preloadedLabel && (
            <div className="text-xs text-[#2D6A4F] bg-[#F0FFF4] px-3 py-1.5 rounded-lg border border-[#9AE6B4]">
              ✅ {preloadedLabel} · {preloadedStudents.length}명
            </div>
          )}

          <textarea value={namesInput} onChange={e => setNamesInput(e.target.value)}
            placeholder={"이름 입력 (줄바꿈 또는 쉼표 구분)\n\n예:\n김준호\n이서준\n박지우"}
            className="w-full h-36 border border-[#E8E0D0] rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-[#1B4332] focus:ring-1 focus:ring-[#1B4332]" />

          {/* 글꼴 */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs font-semibold text-[#4A4A4A]">글꼴</p>
              {!loggedIn && <span className="text-[10px] bg-[#E8E0D0] text-[#6A6A6A] px-2 py-0.5 rounded-full">로그인하면 선택 가능</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {FONTS.map(f => (
                <button key={f.id} onClick={() => loggedIn && setFontId(f.id)}
                  disabled={!loggedIn}
                  style={{ fontFamily: f.css }}
                  className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${fontId === f.id ? "border-[#1B4332] bg-[#F0FFF4] text-[#1B4332] font-bold" : "border-[#E8E0D0] text-[#4A4A4A] hover:border-[#1B4332] disabled:opacity-50 disabled:cursor-not-allowed"}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 이모지 */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs font-semibold text-[#4A4A4A]">이모지</p>
              {!loggedIn && <span className="text-[10px] bg-[#E8E0D0] text-[#6A6A6A] px-2 py-0.5 rounded-full">로그인하면 사용 가능</span>}
            </div>
            {loggedIn ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {([{ v:"none",label:"없음" },{ v:"smile",label:"😊 고정" },{ v:"random",label:"🎲 랜덤" }] as {v:EmojiMode;label:string}[]).map(({v,label}) => (
                    <button key={v} onClick={() => setEmojiMode(v)}
                      className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${emojiMode === v ? "border-[#1B4332] bg-[#F0FFF4] text-[#1B4332] font-semibold" : "border-[#E8E0D0] text-[#4A4A4A] hover:border-[#1B4332]"}`}>
                      {label}
                    </button>
                  ))}
                  {EMOJI_SETS.map(s => (
                    <button key={s.id} onClick={() => { setEmojiMode("set"); setActiveSet(s.id); }}
                      className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${emojiMode === "set" && activeSet === s.id ? "border-[#1B4332] bg-[#F0FFF4] text-[#1B4332] font-semibold" : "border-[#E8E0D0] text-[#4A4A4A] hover:border-[#1B4332]"}`}>
                      {s.icon} {s.label}
                    </button>
                  ))}
                </div>
                {(emojiMode === "set" || emojiMode === "random") && (
                  <div className="flex flex-wrap gap-2 p-3 bg-[#F9F9F9] rounded-lg">
                    {currentSet.emojis.map(em => <span key={em} className="text-2xl">{em}</span>)}
                    <span className="text-xs text-[#9A9A9A] self-center ml-1">이름별 랜덤 배정</span>
                  </div>
                )}
              </div>
            ) : (
              <button onClick={openLogin}
                className="text-xs text-[#1B4332] underline underline-offset-2 font-semibold">
                로그인하고 이모지 꾸미기 →
              </button>
            )}
          </div>

          {/* 글자 표시 (초급 따라 쓰기 옵션) */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs font-semibold text-[#4A4A4A]">글자 표시 (초급 따라 쓰기)</p>
              <span className="text-[10px] bg-[#E8F5E9] text-[#1B4332] px-2 py-0.5 rounded-full font-semibold">초급 추천</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {TRACE_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTraceMode(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${
                    traceMode === opt.id
                      ? "border-[#1B4332] bg-[#F0FFF4] text-[#1B4332] font-semibold"
                      : "border-[#E8E0D0] text-[#4A4A4A] hover:border-[#1B4332]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#6B7280] mt-1.5">
              {TRACE_OPTIONS.find(o => o.id === traceMode)?.desc}
            </p>
          </div>

          <button onClick={generate} disabled={!namesInput.trim()}
            className="w-full py-3 bg-[#1B4332] text-[#F5F0E8] font-bold rounded-lg hover:bg-[#2D6A4F] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
            이름표 만들기
          </button>
        </div>

        {/* 미리보기 */}
        {showPreview && entries.length > 0 && (
          <div className="bg-white rounded-xl border border-[#E8E0D0] p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-[#1B4332]">미리보기</h3>
                <p className="text-xs text-[#9A9A9A] mt-0.5">
                  {entries.length}개 ·
                  {orientation === "portrait" ? " A4 세로 1장 = 1개" : " A4 가로 1장 = 2개"}
                  {traceMode === "light" && " · ✏️ 따라 쓰기(연하게)"}
                  {traceMode === "outline" && " · ⬜ 속빈 글자"}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* 빠른 따라 쓰기 모드 전환 */}
                <div className="flex rounded-lg border border-[#E8E0D0] overflow-hidden">
                  <button type="button" onClick={() => setTraceMode("normal")}
                    className={`px-2.5 py-1.5 text-xs font-semibold transition-colors ${traceMode === "normal" ? "bg-[#1B4332] text-white" : "text-[#4A4A4A] hover:bg-[#F5F0E8]"}`}>
                    일반
                  </button>
                  <button type="button" onClick={() => setTraceMode("light")}
                    className={`px-2.5 py-1.5 text-xs font-semibold transition-colors ${traceMode === "light" ? "bg-[#1B4332] text-white" : "text-[#4A4A4A] hover:bg-[#F5F0E8]"}`}>
                    ✏️ 연하게
                  </button>
                  <button type="button" onClick={() => setTraceMode("outline")}
                    className={`px-2.5 py-1.5 text-xs font-semibold transition-colors ${traceMode === "outline" ? "bg-[#1B4332] text-white" : "text-[#4A4A4A] hover:bg-[#F5F0E8]"}`}>
                    ⬜ 속빈
                  </button>
                </div>

                <div className="flex rounded-lg border border-[#E8E0D0] overflow-hidden">
                  <button onClick={() => setOrientation("portrait")}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors ${orientation === "portrait" ? "bg-[#1B4332] text-white" : "text-[#4A4A4A] hover:bg-[#F5F0E8]"}`}>
                    세로형
                  </button>
                  <button onClick={() => setOrientation("landscape")}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors ${orientation === "landscape" ? "bg-[#1B4332] text-white" : "text-[#4A4A4A] hover:bg-[#F5F0E8]"}`}>
                    가로형
                  </button>
                </div>
                {!loggedIn ? (
                  <GateBanner
                    reason="login"
                    message="인쇄 및 PDF 저장은 로그인해야 사용할 수 있어요"
                    onLogin={openLogin}
                  />
                ) : (
                  <button onClick={() => printEntries(entries, currentFont.css, orientation, traceMode)}
                    className="px-4 py-2 bg-[#F2C94C] text-[#1B4332] text-sm font-bold rounded-lg hover:bg-[#EAB800] transition-colors">
                    🖨️ 전체 인쇄 / PDF 저장
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {entries.map(entry => (
                <ScreenCard key={entry.id} entry={entry} fontCss={currentFont.css}
                  orientation={orientation}
                  traceMode={traceMode}
                  onReshuffle={(emojiMode === "set" || emojiMode === "random") ? () => reshuffleEmoji(entry.id) : undefined}
                  onPrint={loggedIn ? () => printEntries([entry], currentFont.css, orientation, traceMode) : undefined}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

type Orientation = "portrait" | "landscape";

function getPreviewTextStyle(traceMode: TraceMode, isFront: boolean): CSSProperties {
  if (traceMode === "light") {
    return { color: "#CCCCCC" };
  }
  if (traceMode === "outline") {
    return {
      color: "transparent",
      WebkitTextStroke: isFront ? "1.3px #777777" : "1.1px #777777",
      fontWeight: 900,
    };
  }
  return { color: isFront ? "#111111" : "#555555" };
}

function getOutlinePrintFontSize(nameLen: number, isFront: boolean, isPortrait: boolean): number {
  if (isPortrait) {
    if (isFront) {
      if (nameLen >= 9) return 68;
      if (nameLen >= 6) return 80;
      return 96;
    } else {
      if (nameLen >= 9) return 48;
      if (nameLen >= 6) return 58;
      return 68;
    }
  } else {
    if (isFront) {
      if (nameLen >= 9) return 48;
      if (nameLen >= 6) return 56;
      return 68;
    } else {
      if (nameLen >= 9) return 38;
      if (nameLen >= 6) return 44;
      return 52;
    }
  }
}

function getPrintTextCss(traceMode: TraceMode, isFront: boolean, isPortrait: boolean): string {
  if (traceMode === "light") {
    return "color:#CCCCCC;";
  }
  if (traceMode === "outline") {
    const stroke = isPortrait ? (isFront ? "2.2px" : "1.8px") : (isFront ? "1.8px" : "1.5px");
    return `color:transparent;-webkit-text-stroke:${stroke} #777777;`;
  }
  return isFront ? "color:#111111;" : "color:#333333;";
}

function ScreenCard({ entry, fontCss, onReshuffle, onPrint, orientation, traceMode }: {
  entry: NameEntry; fontCss: string; onReshuffle?: () => void; onPrint?: () => void; orientation: Orientation; traceMode: TraceMode;
}) {
  const frontTextStyle = getPreviewTextStyle(traceMode, true);
  const backTextStyle = getPreviewTextStyle(traceMode, false);

  return (
    <div className="border border-[#E8E0D0] rounded-xl overflow-hidden bg-white">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#E8E0D0] bg-[#FAFAFA]">
        <span className="text-xs font-semibold text-[#9A9A9A]">
          이름표 · {entry.name}
          {traceMode === "light" && <span className="ml-1.5 text-[10px] text-[#2D6A4F] font-normal">(따라 쓰기)</span>}
          {traceMode === "outline" && <span className="ml-1.5 text-[10px] text-[#2D6A4F] font-normal">(속빈 글자)</span>}
        </span>
        <div className="flex items-center gap-2">
          {onReshuffle && (
            <button onClick={onReshuffle} className="text-xs text-[#2D6A4F] underline underline-offset-2">이모지 바꾸기</button>
          )}
          {onPrint && (
            <button onClick={onPrint}
              className="px-2.5 py-1 bg-[#F2C94C] text-[#1B4332] text-[11px] font-bold rounded-lg hover:bg-[#EAB800] transition-colors">
              🖨️ 개별 인쇄
            </button>
          )}
        </div>
      </div>

      {orientation === "portrait" ? (
        <div className="flex flex-col items-center py-3 gap-0" style={{ fontFamily: fontCss }}>
          <div className="flex items-center justify-center bg-white w-52 h-20" style={{ transform: "rotate(180deg)" }}>
            <div className="flex flex-col items-center gap-0.5">
              {entry.emoji && <span style={{ fontSize: 16 }}>{entry.emoji}</span>}
              <span style={{ fontSize: traceMode === "outline" ? 28 : 20, fontWeight: 900, ...frontTextStyle }}>{entry.name}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 w-52"><div className="flex-1 border-t border-dashed border-gray-300"/><span className="text-[8px] text-gray-300">위쪽 접기</span></div>
          <div className="flex items-center justify-center bg-[#FAFAFA] w-52 h-20">
            <span style={{ fontSize: traceMode === "outline" ? 24 : 18, fontWeight: traceMode === "outline" ? 900 : 700, ...backTextStyle }}>{entry.name}</span>
          </div>
          <div className="flex items-center gap-1 w-52"><div className="flex-1 border-t border-dashed border-gray-300"/><span className="text-[8px] text-gray-300">아래 접기</span></div>
          <div className="flex items-center justify-center bg-[#F5F5F5] w-52 h-6">
            <span className="text-[7px] text-gray-300">SSAMTOOL</span>
          </div>
          <p className="text-[10px] text-gray-400 mt-2">A4 세로 1장 = 이름표 1개</p>
        </div>
      ) : (
        <div className="flex flex-row items-center py-3 px-3 gap-0 overflow-x-auto" style={{ fontFamily: fontCss }}>
          <div className="flex items-center justify-center bg-white flex-shrink-0 h-20 w-36" style={{ transform: "rotate(180deg)" }}>
            <div className="flex flex-col items-center gap-0.5">
              {entry.emoji && <span style={{ fontSize: 14 }}>{entry.emoji}</span>}
              <span style={{ fontSize: traceMode === "outline" ? 24 : 18, fontWeight: 900, ...frontTextStyle }}>{entry.name}</span>
            </div>
          </div>
          <div className="flex flex-col h-20 items-center justify-center flex-shrink-0 w-5">
            <div className="h-full border-l border-dashed border-gray-300"/>
            <span className="text-[7px] text-gray-300" style={{ writingMode: "vertical-rl" }}>위쪽</span>
          </div>
          <div className="flex items-center justify-center bg-[#FAFAFA] flex-shrink-0 h-20 w-36">
            <span style={{ fontSize: traceMode === "outline" ? 21 : 16, fontWeight: traceMode === "outline" ? 900 : 700, ...backTextStyle }}>{entry.name}</span>
          </div>
          <div className="flex flex-col h-20 items-center justify-center flex-shrink-0 w-5">
            <div className="h-full border-l border-dashed border-gray-300"/>
            <span className="text-[7px] text-gray-300" style={{ writingMode: "vertical-rl" }}>아래</span>
          </div>
          <div className="flex items-center justify-center bg-[#F5F5F5] flex-shrink-0 h-20 w-7">
            <span className="text-[7px] text-gray-300" style={{ writingMode: "vertical-rl" }}>SSAMTOOL</span>
          </div>
          <p className="text-[10px] text-gray-400 ml-3 whitespace-nowrap">A4 가로 1장에 2개</p>
        </div>
      )}
    </div>
  );
}

function buildPortraitHTML(entry: NameEntry, fontCss: string, traceMode: TraceMode): string {
  const emojiBlock = entry.emoji
    ? `<div style="font-size:52px;line-height:1;margin-bottom:8px;">${entry.emoji}</div>` : "";
  const safeName = escapeHtml(entry.name);
  const frontCss = getPrintTextCss(traceMode, true, true);
  const backCss = getPrintTextCss(traceMode, false, true);
  const frontSize = traceMode === "outline" ? getOutlinePrintFontSize(entry.name.length, true, true) : 68;
  const backSize = traceMode === "outline" ? getOutlinePrintFontSize(entry.name.length, false, true) : 44;
  const backWeight = traceMode === "outline" ? 900 : 700;
  return `
    <div style="width:190mm;page-break-after:always;break-after:page;font-family:${fontCss};">
      <div style="width:190mm;height:120mm;box-sizing:border-box;display:flex;flex-direction:column;
        align-items:center;justify-content:center;gap:10px;transform:rotate(180deg);">
        ${emojiBlock}
        <div style="font-size:${frontSize}px;font-weight:900;${frontCss}letter-spacing:0.06em;
          line-height:1.1;text-align:center;word-break:keep-all;">${safeName}</div>
      </div>
      <div style="width:190mm;height:0;border-top:1.5px dashed #AAAAAA;position:relative;">
        <span style="position:absolute;right:0;top:3px;font-size:7px;color:#BBBBBB;">위쪽 접기</span>
      </div>
      <div style="width:190mm;height:120mm;box-sizing:border-box;display:flex;
        align-items:center;justify-content:center;">
        <div style="font-size:${backSize}px;font-weight:${backWeight};${backCss}letter-spacing:0.06em;text-align:center;word-break:keep-all;">
          ${safeName}</div>
      </div>
      <div style="width:190mm;height:0;border-top:1.5px dashed #AAAAAA;position:relative;">
        <span style="position:absolute;right:0;top:3px;font-size:7px;color:#BBBBBB;">아래 접기</span>
      </div>
      <div style="width:190mm;height:25mm;box-sizing:border-box;display:flex;
        align-items:center;justify-content:center;">
        <span style="font-size:8px;color:#CCCCCC;letter-spacing:2px;">SSAMTOOL</span>
      </div>
    </div>`;
}

function buildLandscapeHTML(entry: NameEntry, fontCss: string, traceMode: TraceMode): string {
  const emojiBlock = entry.emoji
    ? `<div style="font-size:40px;line-height:1;margin-bottom:6px;">${entry.emoji}</div>` : "";
  const safeName = escapeHtml(entry.name);
  const frontCss = getPrintTextCss(traceMode, true, false);
  const backCss = getPrintTextCss(traceMode, false, false);
  const frontSize = traceMode === "outline" ? getOutlinePrintFontSize(entry.name.length, true, false) : 48;
  const backSize = traceMode === "outline" ? getOutlinePrintFontSize(entry.name.length, false, false) : 36;
  const backWeight = traceMode === "outline" ? 900 : 700;
  return `
    <div style="
      display:inline-flex;flex-direction:column;
      width:130mm;height:190mm;
      font-family:${fontCss};
      vertical-align:top;
    ">
      <div style="width:130mm;height:80mm;box-sizing:border-box;
        display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
        transform:rotate(180deg);">
        ${emojiBlock}
        <div style="font-size:${frontSize}px;font-weight:900;${frontCss}letter-spacing:0.06em;
          line-height:1.1;text-align:center;word-break:keep-all;">${safeName}</div>
      </div>
      <div style="width:130mm;height:0;border-top:1.5px dashed #AAAAAA;position:relative;">
        <span style="position:absolute;right:0;top:3px;font-size:7px;color:#BBBBBB;">위쪽 접기</span>
      </div>
      <div style="width:130mm;height:80mm;box-sizing:border-box;
        display:flex;align-items:center;justify-content:center;">
        <div style="font-size:${backSize}px;font-weight:${backWeight};${backCss}letter-spacing:0.06em;text-align:center;word-break:keep-all;">
          ${safeName}</div>
      </div>
      <div style="width:130mm;height:0;border-top:1.5px dashed #AAAAAA;position:relative;">
        <span style="position:absolute;right:0;top:3px;font-size:7px;color:#BBBBBB;">아래 접기</span>
      </div>
      <div style="width:130mm;height:20mm;box-sizing:border-box;
        display:flex;align-items:center;justify-content:center;">
        <span style="font-size:7px;color:#CCCCCC;letter-spacing:2px;">SSAMTOOL</span>
      </div>
    </div>`;
}

function printEntries(entries: NameEntry[], fontCss: string, orientation: Orientation, traceMode: TraceMode = "normal") {
  if (!entries.length) return;

  let bodyHTML = "";

  if (orientation === "portrait") {
    bodyHTML = entries.map(e => buildPortraitHTML(e, fontCss, traceMode)).join("");
  } else {
    const pages: NameEntry[][] = [];
    for (let i = 0; i < entries.length; i += 2) pages.push(entries.slice(i, i + 2));
    bodyHTML = pages.map((page, pi) => `
      <div style="
        page-break-after:${pi < pages.length - 1 ? "always" : "auto"};
        break-after:${pi < pages.length - 1 ? "page" : "auto"};
        padding:10mm;
        display:flex;gap:17mm;align-items:flex-start;
      ">
        ${page.map(e => buildLandscapeHTML(e, fontCss, traceMode)).join(`
          <div style="width:0;height:190mm;border-left:1px dashed #E0E0E0;position:relative;">
            <span style="position:absolute;top:2px;left:3px;font-size:7px;color:#CCCCCC;">점선 자르기</span>
          </div>`)}
      </div>`).join("");
  }

  const pageSize = orientation === "portrait" ? "A4 portrait" : "A4 landscape";
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">
  <style>
    @page { size: ${pageSize}; margin: ${orientation === "portrait" ? "10mm" : "0"}; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Noto Sans KR', sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  </style>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700;900&family=Nanum+Gothic&family=Nanum+Myeongjo&family=Nanum+Pen+Script&family=Nanum+Brush+Script&family=Nanum+Square&family=Black+Han+Sans&family=Jua&family=Gaegu&display=swap">
  </head><body>${bodyHTML}
  <script>document.fonts.ready.then(()=>setTimeout(()=>{window.print();window.close();},300));</script>
  </body></html>`;

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;
  doc.open(); doc.write(html); doc.close();
  iframe.contentWindow?.addEventListener("afterprint", () => document.body.removeChild(iframe));
}