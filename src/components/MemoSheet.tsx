"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  getMemo,
  saveMemo,
  getLayouts,
  getSeatingCharts,
  type SeatingLayout,
  type SeatingChart as SeatingChartDoc,
} from "@/lib/seating";
import { executePrint, calcPrintScale, type Orientation } from "@/lib/print";

interface Props {
  preloadedStudents?: string[];
  preloadedLabel?: string;
  preloadedGroupId?: string;
  onOpenClassPanel?: () => void;
  isLoggedIn?: boolean;
}

type ViewMode = "table" | "card";
type PrintFormat = "table" | "seating" | "both";

interface FlexMemo {
  studentName: string;
  values: Record<string, string>;
}

const DEFAULT_FIELDS = ["발음", "문법", "수업 태도", "메모"];
const MULTI_MEMO_FIELDS = ["메모 1", "메모 2", "메모 3", "메모 4"];
const QUICK_ADD_FIELDS = ["과제", "출결", "말하기", "쓰기", "읽기", "어휘", "날짜 메모"];
const PRESET_STUDENTS = [
  "김준호", "이서준", "박지우", "최민준", "정하윤",
  "강서연", "조서준", "윤예린", "임지호", "한수아",
  "송유진", "오민서", "신도윤", "권지아", "황시우", "안소율",
];

const LEGACY_KEY_MAP: Record<string, string> = {
  pronunciation: "발음",
  grammar:       "문법",
  attitude:      "수업 태도",
  memo:          "메모",
};

const ELEMENT_LABEL: Record<string, string> = {
  teacher: "👨‍🏫 선생님",
  door:    "🚪 문",
  tv:      "📺 TV",
  window:  "🪟 창문",
  board:   "📋 칠판",
};

const MAX_FIELDS = 10;

function emptyMemo(name: string): FlexMemo {
  return { studentName: name, values: {} };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractStudentName(studentId: string): string {
  const match = studentId.match(/^st-\d+-(.+)$/);
  return match ? match[1] : studentId;
}

export default function StudentMemo({
  preloadedStudents = [],
  preloadedLabel = "",
  preloadedGroupId = "",
  onOpenClassPanel,
  isLoggedIn,
}: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const [students, setStudents] = useState<string[]>([]);
  const [memos, setMemos] = useState<FlexMemo[]>([]);
  const [fields, setFields] = useState<string[]>(DEFAULT_FIELDS);
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [newField, setNewField] = useState("");
  const [showFieldSettings, setShowFieldSettings] = useState(false);
  const [manualInput, setManualInput] = useState("");

  // 인쇄 설정 모달 상태
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printFormat, setPrintFormat] = useState<PrintFormat>("table");
  const [printOrientation, setPrintOrientation] = useState<Orientation>("portrait");
  const [fitOnePage, setFitOnePage] = useState(true);
  const [extraBlankCols, setExtraBlankCols] = useState(0);
  const [savedLayouts, setSavedLayouts] = useState<SeatingLayout[]>([]);
  const [savedCharts, setSavedCharts] = useState<SeatingChartDoc[]>([]);
  const [selectedChartId, setSelectedChartId] = useState<string>("");

  const loadMemos = useCallback(async (groupId: string, names: string[]) => {
    const sheet = await getMemo(uid, groupId);
    if (!sheet) return;

    const raw = sheet as unknown as {
      fields?: string[];
      memos: Record<string, string>[];
    };

    const loadedFields =
      Array.isArray(raw.fields) && raw.fields.length > 0
        ? raw.fields
        : DEFAULT_FIELDS;
    setFields(loadedFields);

    setMemos(
      names.map(name => {
        const savedMemo = raw.memos?.find(m => m.studentName === name);
        if (!savedMemo) return emptyMemo(name);

        const savedValues = (savedMemo as unknown as FlexMemo).values;
        if (savedValues && typeof savedValues === "object") {
          return { studentName: name, values: { ...savedValues } };
        }
        const values: Record<string, string> = {};
        Object.entries(LEGACY_KEY_MAP).forEach(([oldKey, label]) => {
          const v = savedMemo[oldKey];
          if (typeof v === "string" && v) values[label] = v;
        });
        return { studentName: name, values };
      })
    );
  }, [uid]);

  useEffect(() => {
    if (preloadedStudents.length > 0) {
      setStudents(preloadedStudents);
      setMemos(preloadedStudents.map(emptyMemo));
      if (uid && preloadedGroupId) loadMemos(preloadedGroupId, preloadedStudents);
    }
  }, [preloadedStudents, preloadedGroupId, uid, loadMemos]);

  // 직접 학생 입력 적용
  const applyManualStudents = (rawText: string) => {
    const names = rawText
      .split(/[\n,、]/)
      .map(s => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    setStudents(names);
    setMemos(prev => {
      const prevMap = new Map(prev.map(m => [m.studentName, m]));
      return names.map(name => prevMap.get(name) ?? emptyMemo(name));
    });
    setSaved(false);
  };

  // 저장된 자리표 및 레이아웃 불러오기
  const openPrintModal = async () => {
    // 항목이 5개 이상이면 가로 방향을 기본 추천
    const totalCols = fields.length + extraBlankCols;
    setPrintOrientation(totalCols >= 5 ? "landscape" : "portrait");
    setShowPrintModal(true);
    if (uid) {
      const [lList, cList] = await Promise.all([
        getLayouts(uid),
        getSeatingCharts(uid),
      ]);
      setSavedLayouts(lList);
      setSavedCharts(cList);
      if (cList.length > 0) setSelectedChartId(cList[0].id);
    }
  };

  const updateMemo = (studentIdx: number, field: string, value: string) => {
    setMemos(prev =>
      prev.map((m, idx) =>
        idx === studentIdx
          ? { ...m, values: { ...m.values, [field]: value } }
          : m
      )
    );
    setSaved(false);
  };

  const addField = (customLabel?: string) => {
    const label = (customLabel ?? newField).trim();
    if (!label) return;
    if (fields.includes(label)) {
      if (!customLabel) setNewField("");
      return;
    }
    if (fields.length >= MAX_FIELDS) {
      alert(`메모 항목은 최대 ${MAX_FIELDS}개까지 추가할 수 있습니다.`);
      return;
    }
    setFields(prev => [...prev, label]);
    if (!customLabel) setNewField("");
    setSaved(false);
  };

  const addNumberedMemoField = () => {
    if (fields.length >= MAX_FIELDS) {
      alert(`메모 항목은 최대 ${MAX_FIELDS}개까지 추가할 수 있습니다.`);
      return;
    }
    let idx = 1;
    while (fields.includes(`메모 ${idx}`)) idx++;
    setFields(prev => [...prev, `메모 ${idx}`]);
    setSaved(false);
  };

  const applyFieldPreset = (preset: string[]) => {
    const hasAnyData = memos.some(m =>
      Object.values(m.values).some(v => v.trim().length > 0)
    );
    if (
      hasAnyData &&
      !confirm("항목 구성을 변경할까요? (기존 항목 이름은 새 구성에 포함되지 않으면 숨겨집니다)")
    ) {
      return;
    }
    setFields([...preset]);
    setSaved(false);
  };

  const removeField = (label: string) => {
    if (fields.length <= 1) {
      alert("최소 1개의 메모 항목이 필요합니다.");
      return;
    }
    const hasData = memos.some(m => (m.values[label] ?? "").trim());
    if (hasData && !confirm(`"${label}" 항목에 작성된 메모가 있어요. 삭제할까요?`)) return;
    setFields(prev => prev.filter(f => f !== label));
    setSaved(false);
  };

  const handleSave = async () => {
    if (!uid || !preloadedGroupId) return;
    setSaving(true);
    try {
      const cleanMemos = memos.map(m => ({
        studentName: m.studentName,
        values: Object.fromEntries(
          Object.entries(m.values).filter(([k, v]) => fields.includes(k) && v.trim())
        ),
      }));
      await saveMemo(uid, preloadedGroupId, {
        groupId: preloadedGroupId,
        groupName: preloadedLabel,
        fields,
        memos: cleanMemos as unknown as FlexMemo[],
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  // 표 셀 Enter 키 → 같은 열 다음 학생 행으로 빠른 이동
  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const next = document.querySelector<HTMLInputElement>(
        `input[data-memo-row="${rowIdx + 1}"][data-memo-col="${colIdx}"]`
      );
      if (next) {
        next.focus();
      }
    }
  };

  // ── 1페이지 맞춤 표 인쇄 레이아웃 계산 ──────────────────────────────
  const tablePrintMetrics = useMemo(() => {
    const rowCount = memos.length > 0 ? memos.length : 16;
    const marginMm = 8;
    const pageH = printOrientation === "portrait" ? 297 : 210;
    const usableH = pageH - marginMm * 2;
    const headerReserveMm = 14; // 상단 제목 + 날짜 영역
    const theadReserveMm = 8.5; // 표 헤더 영역
    const bodyAvailableMm = usableH - headerReserveMm - theadReserveMm;

    const maxRowMm = printOrientation === "portrait" ? 15 : 13;
    const minRowMm = 6.2;

    let rowHeightMm: number;
    if (fitOnePage) {
      const ideal = bodyAvailableMm / Math.max(rowCount, 1);
      rowHeightMm = Math.min(maxRowMm, Math.max(minRowMm, Math.floor(ideal * 10) / 10));
    } else {
      rowHeightMm = 11;
    }

    const totalNeededMm = rowCount * rowHeightMm;
    const fitsInOnePage = totalNeededMm <= bodyAvailableMm + 1;
    const estimatedPages = Math.max(1, Math.ceil(totalNeededMm / bodyAvailableMm));

    let fontSizePt = 9.5;
    if (rowHeightMm < 7.5) fontSizePt = 7.5;
    else if (rowHeightMm < 9.5) fontSizePt = 8.5;
    else if (rowHeightMm >= 12) fontSizePt = 10;

    return {
      rowCount,
      marginMm,
      rowHeightMm,
      fontSizePt,
      fitsInOnePage,
      estimatedPages,
    };
  }, [memos.length, printOrientation, fitOnePage]);

  // ── 인쇄 실행 ───────────────────────────────────────────────────────
  const handleExecutePrint = () => {
    const todayStr = new Date().toLocaleDateString("ko-KR");

    // 1. 표 형태 인쇄 HTML (한 페이지 맞춤)
    const buildTableHTML = () => {
      const { rowHeightMm, fontSizePt } = tablePrintMetrics;
      const blankHeaders = Array.from({ length: extraBlankCols }, (_, i) => `메모 ${i + 1}`);
      const allCols = [...fields, ...blankHeaders];
      const rowsToPrint: FlexMemo[] =
        memos.length > 0
          ? memos
          : Array.from({ length: 16 }, () => emptyMemo(""));

      // 열 너비 비율 계산 (번호·이름 고정 비율 제외 나머지 공간을 가중치 분배, 합계 정확히 100%)
      const noPct = printOrientation === "portrait" ? 4.5 : 3.2;
      const namePct = printOrientation === "portrait" ? 11.5 : 8.8;
      const remainPct = 100 - noPct - namePct;
      const weights = allCols.map(c => (c.includes("메모") ? 1.35 : 1));
      const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
      const colWidthsPct = weights.map(w => ((w / weightSum) * remainPct).toFixed(2));

      const padV = rowHeightMm < 8 ? 1 : rowHeightMm < 10 ? 2 : 3;

      return `
        <div style="width:100%;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4mm;padding-bottom:1.5mm;border-bottom:1.5px solid #1B4332;">
            <div style="font-size:13pt;font-weight:900;color:#1B4332;">
              📝 학생 관찰 메모표${preloadedLabel ? " — " + escapeHtml(preloadedLabel) : ""}
              <span style="font-size:8.5pt;font-weight:500;color:#64748B;margin-left:6px;">(총 ${rowsToPrint.length}명)</span>
            </div>
            <div style="font-size:8.5pt;color:#475569;">
              작성일: ${todayStr} &nbsp;|&nbsp; 수업일: 202__년 __월 __일
            </div>
          </div>

          <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:${fontSizePt}pt;">
            <colgroup>
              <col style="width:${noPct}%;" />
              <col style="width:${namePct}%;" />
              ${colWidthsPct.map(p => `<col style="width:${p}%;" />`).join("")}
            </colgroup>
            <thead style="display:table-header-group;">
              <tr>
                <th style="border:1px solid #64748B;background:#EAF4EE;color:#1B4332;font-weight:800;padding:2mm 1mm;text-align:center;">No</th>
                <th style="border:1px solid #64748B;background:#EAF4EE;color:#1B4332;font-weight:800;padding:2mm 2mm;text-align:center;">이름</th>
                ${allCols
                  .map(
                    col =>
                      `<th style="border:1px solid #64748B;background:#EAF4EE;color:#1B4332;font-weight:800;padding:2mm 2mm;text-align:center;word-break:keep-all;">${escapeHtml(col)}</th>`
                  )
                  .join("")}
              </tr>
            </thead>
            <tbody>
              ${rowsToPrint
                .map((m, idx) => {
                  const bg = idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
                  return `
                    <tr class="avoid-break" style="height:${rowHeightMm}mm;background:${bg};">
                      <td style="height:${rowHeightMm}mm;border:1px solid #94A3B8;text-align:center;color:#64748B;font-weight:600;padding:${padV}px 2px;">${idx + 1}</td>
                      <td style="height:${rowHeightMm}mm;border:1px solid #94A3B8;text-align:center;color:#0F172A;font-weight:800;padding:${padV}px 3px;word-break:keep-all;">${escapeHtml(m.studentName)}</td>
                      ${fields
                        .map(
                          f =>
                            `<td style="height:${rowHeightMm}mm;border:1px solid #94A3B8;color:#1E293B;padding:${padV}px 4px;vertical-align:middle;word-break:break-word;line-height:1.2;">${escapeHtml(m.values[f] || "")}</td>`
                        )
                        .join("")}
                      ${blankHeaders
                        .map(
                          () =>
                            `<td style="height:${rowHeightMm}mm;border:1px solid #94A3B8;padding:${padV}px 4px;"></td>`
                        )
                        .join("")}
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    };

    // 2. 자리표형 인쇄 HTML (자동 스케일링 + 학생명 정상 매칭)
    const buildSeatingHTML = (orientationForSeating: Orientation) => {
      const targetChart = savedCharts.find(c => c.id === selectedChartId);
      const targetLayout = savedLayouts.find(l => l.id === targetChart?.layoutId);

      if (!targetChart || !targetLayout) {
        return `<div style="color:#DC2626;font-weight:bold;padding:12px;">저장된 자리표를 선택해주세요.</div>`;
      }

      const cols = targetLayout.cols;
      const rows = targetLayout.rows;
      const cW = 128;
      const cH = 88;
      const gap = 8;
      const totalW = cols * (cW + gap);
      const totalH = (rows + 1) * (cH + gap);

      const { scale } = calcPrintScale(totalW, totalH + 40, "A4", orientationForSeating, 8);

      let cellsHTML = "";
      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c < cols; c++) {
          const el = targetLayout.elements.find(e => e.x === c && e.y === r);
          if (!el) continue;

          const px = c * (cW + gap);
          const py = r * (cH + gap);

          const isDesk = el.type === "desk";
          const assignment = isDesk
            ? targetChart.assignments.find(a => a.deskId === el.id)
            : undefined;
          const studentName = assignment ? extractStudentName(assignment.studentId) : null;
          const memoObj = studentName
            ? memos.find(m => m.studentName === studentName)
            : undefined;

          cellsHTML += `
            <div style="
              position:absolute; left:${px}px; top:${py}px;
              width:${cW}px; height:${cH}px;
              background:${isDesk ? "#ffffff" : "#F8FAFC"};
              border:1.5px solid ${isDesk ? "#334155" : "#94A3B8"};
              border-radius:6px;
              box-sizing:border-box; padding:5px 6px; font-size:9px;
              overflow:hidden;
            ">
              <div style="font-weight:800;font-size:11px;color:#0F172A;margin-bottom:3px;padding-bottom:2px;border-bottom:1px solid #E2E8F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${escapeHtml(studentName || (isDesk ? "빈 자리" : (ELEMENT_LABEL[el.type] || el.type)))}
              </div>
              ${
                isDesk && studentName
                  ? fields
                      .slice(0, 3)
                      .map(
                        f => `
                      <div style="font-size:8.5px;color:#334155;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        <span style="color:#64748B;font-weight:700;">${escapeHtml(f)}:</span> ${escapeHtml(memoObj?.values[f] || "")}
                      </div>`
                      )
                      .join("")
                  : ""
              }
            </div>
          `;
        }
      }

      return `
        <div style="width:100%;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:3mm;padding-bottom:1.5mm;border-bottom:1.5px solid #1B4332;">
            <div style="font-size:13pt;font-weight:900;color:#1B4332;">
              🪑 자리표형 메모지 (${escapeHtml(targetLayout.name)})${preloadedLabel ? " — " + escapeHtml(preloadedLabel) : ""}
            </div>
            <div style="font-size:8.5pt;color:#475569;">${todayStr}</div>
          </div>
          <div style="width:${Math.round(totalW * scale)}px;height:${Math.round(totalH * scale)}px;overflow:hidden;">
            <div style="position:relative;width:${totalW}px;height:${totalH}px;transform:scale(${scale});transform-origin:top left;">
              ${cellsHTML}
            </div>
          </div>
        </div>
      `;
    };

    const targetOrientation: Orientation =
      printFormat === "seating" ? "landscape" : printOrientation;

    let bodyHTML = "";
    if (printFormat === "table") {
      bodyHTML = buildTableHTML();
    } else if (printFormat === "seating") {
      bodyHTML = buildSeatingHTML("landscape");
    } else {
      bodyHTML =
        buildSeatingHTML(targetOrientation) +
        '<div class="page-break"></div>' +
        buildTableHTML();
    }

    executePrint(bodyHTML, {
      paperSize: "A4",
      orientation: targetOrientation,
      marginMm: tablePrintMetrics.marginMm,
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#E8E0D0] p-5 shadow-sm space-y-4">
        {/* 헤더 */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-[#1B4332] text-lg">학생 관찰 메모장</h2>
            {preloadedLabel && (
              <span className="text-xs bg-[#F0FFF4] text-[#2D6A4F] border border-[#9AE6B4] px-2 py-0.5 rounded-full font-semibold">
                {preloadedLabel}
              </span>
            )}
            {saved && <span className="text-xs text-emerald-600 font-semibold">✓ 저장됨</span>}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isLoggedIn && onOpenClassPanel && (
              <button
                onClick={onOpenClassPanel}
                className="text-xs text-[#1B4332] font-semibold bg-[#F0FFF4] border border-[#9AE6B4] px-2.5 py-1.5 rounded-lg hover:bg-[#D4EDDA] transition-colors"
              >
                👥 반 불러오기
              </button>
            )}
            <button
              onClick={() => setShowFieldSettings(v => !v)}
              className={`text-xs px-2.5 py-1.5 border rounded-lg transition-colors ${
                showFieldSettings
                  ? "border-[#1B4332] bg-[#F0FFF4] text-[#1B4332] font-bold"
                  : "border-[#E8E0D0] text-[#4A4A4A] hover:border-[#1B4332]"
              }`}
            >
              ⚙️ 메모 항목 ({fields.length})
            </button>
            <button
              onClick={openPrintModal}
              className="text-xs px-3 py-1.5 bg-[#F2C94C] text-[#1B4332] font-bold rounded-lg hover:bg-[#EAB800] transition-colors"
            >
              🖨️ 표 인쇄 / PDF
            </button>
            {isLoggedIn && preloadedGroupId && (
              <button
                onClick={handleSave}
                disabled={saving}
                className="text-xs px-3 py-1.5 bg-[#1B4332] text-white font-bold rounded-lg hover:bg-[#2D6A4F] disabled:opacity-40 transition-colors"
              >
                {saving ? "저장 중..." : "💾 저장"}
              </button>
            )}
          </div>
        </div>

        {/* 메모 항목 설정 패널 */}
        {showFieldSettings && (
          <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="font-bold text-[#0F172A]">
                ⚙️ 표 열(메모 항목) 설정 (최대 {MAX_FIELDS}개)
              </h4>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#64748B]">빠른 프리셋:</span>
                <button
                  type="button"
                  onClick={() => applyFieldPreset(DEFAULT_FIELDS)}
                  className="px-2 py-1 bg-white border border-[#CBD5E1] rounded text-[11px] font-semibold text-[#334155] hover:border-[#1B4332]"
                >
                  기본 관찰 (4열)
                </button>
                <button
                  type="button"
                  onClick={() => applyFieldPreset(MULTI_MEMO_FIELDS)}
                  className="px-2 py-1 bg-white border border-[#CBD5E1] rounded text-[11px] font-semibold text-[#334155] hover:border-[#1B4332]"
                >
                  다중 자유 메모 (4열)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {fields.map(f => (
                <span
                  key={f}
                  className="px-2.5 py-1 bg-white border border-[#CBD5E1] rounded-lg text-[#334155] font-semibold flex items-center gap-1"
                >
                  {f}
                  <button
                    type="button"
                    onClick={() => removeField(f)}
                    className="text-red-500 hover:text-red-700 font-bold ml-1"
                    title="항목 삭제"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={newField}
                onChange={e => setNewField(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addField();
                  }
                }}
                placeholder="새 메모 열 이름 (예: 1주차, 과제)"
                className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="button"
                onClick={() => addField()}
                className="px-3 py-1.5 bg-[#1B4332] text-white font-bold rounded-lg hover:bg-[#2D6A4F]"
              >
                + 열 추가
              </button>
              <button
                type="button"
                onClick={addNumberedMemoField}
                className="px-2.5 py-1.5 bg-white border border-[#1B4332] text-[#1B4332] font-semibold rounded-lg hover:bg-[#F0FFF4]"
              >
                + 빈 메모 칸 추가
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#E2E8F0]">
              <span className="text-[11px] text-[#64748B]">추천 항목:</span>
              {QUICK_ADD_FIELDS.filter(q => !fields.includes(q)).map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => addField(q)}
                  className="px-2 py-0.5 bg-white border border-dashed border-[#94A3B8] rounded text-[11px] text-[#475569] hover:border-[#1B4332] hover:text-[#1B4332]"
                >
                  + {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 보기 모드 전환 & 안내 바 */}
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#E8E0D0] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[#E8E0D0] overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "table"
                    ? "bg-[#1B4332] text-white"
                    : "text-[#4A4A4A] hover:bg-[#F5F0E8]"
                }`}
              >
                📊 표 형태
              </button>
              <button
                type="button"
                onClick={() => setViewMode("card")}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "card"
                    ? "bg-[#1B4332] text-white"
                    : "text-[#4A4A4A] hover:bg-[#F5F0E8]"
                }`}
              >
                🗂️ 카드형
              </button>
            </div>
            {viewMode === "table" && students.length > 0 && (
              <span className="text-[11px] text-[#64748B] hidden sm:inline">
                Enter 키로 아래 학생 칸으로 빠르게 이동 · 인쇄 시 A4 1페이지에 자동 맞춤
              </span>
            )}
          </div>
          <span className="text-xs text-[#64748B] font-medium">
            총 {students.length}명 · {fields.length}개 항목
          </span>
        </div>

        {/* 학생 명단이 비어있을 때 안내 및 직접 입력 */}
        {memos.length === 0 ? (
          <div className="p-6 bg-[#FAFAF8] border border-dashed border-[#D6CEC0] rounded-xl text-center space-y-3">
            <p className="text-sm font-bold text-[#1B4332]">
              아직 불러온 학생 명단이 없어요
            </p>
            <p className="text-xs text-[#64748B]">
              등록된 반을 불러오거나, 아래에 학생 이름을 직접 입력해 표 형태 메모지를 바로 작성·인쇄할 수 있습니다.
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {isLoggedIn && onOpenClassPanel && (
                <button
                  type="button"
                  onClick={onOpenClassPanel}
                  className="px-3.5 py-2 bg-[#1B4332] text-white text-xs font-bold rounded-lg hover:bg-[#2D6A4F]"
                >
                  👥 반 불러오기
                </button>
              )}
              <button
                type="button"
                onClick={() => applyManualStudents(PRESET_STUDENTS.join("\n"))}
                className="px-3.5 py-2 bg-white border border-[#E8E0D0] text-[#2D6A4F] text-xs font-semibold rounded-lg hover:border-[#1B4332]"
              >
                예시 명단 (16명)으로 채우기
              </button>
            </div>
            <div className="max-w-md mx-auto pt-2 flex gap-2">
              <input
                value={manualInput}
                onChange={e => setManualInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyManualStudents(manualInput);
                  }
                }}
                placeholder="이름을 쉼표로 구분해 직접 입력 (예: 김민수, 이지은, 박서준)"
                className="flex-1 border border-[#E8E0D0] bg-white rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="button"
                onClick={() => applyManualStudents(manualInput)}
                disabled={!manualInput.trim()}
                className="px-3 py-1.5 bg-[#2D6A4F] text-white text-xs font-bold rounded-lg hover:bg-[#1B4332] disabled:opacity-40"
              >
                적용
              </button>
            </div>
          </div>
        ) : viewMode === "table" ? (
          /* ── 표 형태 보기 (기본) ── */
          <div className="overflow-x-auto border border-[#CBD5E1] rounded-xl">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#EEF5F0] text-[#1B4332]">
                  <th className="border-b border-r border-[#CBD5E1] px-2 py-2 text-center font-bold w-9">
                    No
                  </th>
                  <th className="border-b border-r border-[#CBD5E1] px-2.5 py-2 text-center font-bold w-24 sticky left-0 bg-[#EEF5F0] z-10">
                    이름
                  </th>
                  {fields.map(f => (
                    <th
                      key={f}
                      className="border-b border-r border-[#CBD5E1] px-2 py-2 text-center font-bold min-w-[120px]"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>{f}</span>
                        {fields.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeField(f)}
                            className="text-[#94A3B8] hover:text-red-500 text-[11px] leading-none ml-0.5"
                            title={`"${f}" 열 삭제`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  {fields.length < MAX_FIELDS && (
                    <th className="border-b border-[#CBD5E1] px-1.5 py-1.5 w-16 text-center bg-[#F8FAFC]">
                      <button
                        type="button"
                        onClick={addNumberedMemoField}
                        className="text-[11px] font-bold text-[#2D6A4F] hover:text-[#1B4332] whitespace-nowrap"
                        title="오른쪽에 새 메모 열 추가"
                      >
                        + 열
                      </button>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {memos.map((m, rowIdx) => (
                  <tr
                    key={`${rowIdx}-${m.studentName}`}
                    className={rowIdx % 2 === 1 ? "bg-[#FAFCFB]" : "bg-white"}
                  >
                    <td className="border-b border-r border-[#E2E8F0] px-2 py-1 text-center text-[#64748B] font-medium">
                      {rowIdx + 1}
                    </td>
                    <td
                      className={`border-b border-r border-[#E2E8F0] px-2.5 py-1 text-center font-bold text-[#0F172A] whitespace-nowrap sticky left-0 z-10 ${
                        rowIdx % 2 === 1 ? "bg-[#FAFCFB]" : "bg-white"
                      }`}
                    >
                      {m.studentName}
                    </td>
                    {fields.map((f, colIdx) => (
                      <td
                        key={f}
                        className="border-b border-r border-[#E2E8F0] p-0"
                      >
                        <input
                          type="text"
                          data-memo-row={rowIdx}
                          data-memo-col={colIdx}
                          value={m.values[f] || ""}
                          onChange={e => updateMemo(rowIdx, f, e.target.value)}
                          onKeyDown={e => handleCellKeyDown(e, rowIdx, colIdx)}
                          placeholder=""
                          aria-label={`${m.studentName} ${f}`}
                          className="w-full h-full px-2 py-1.5 text-xs bg-transparent text-[#1E293B] focus:outline-none focus:bg-[#F0FFF4] focus:ring-1 focus:ring-inset focus:ring-[#1B4332]"
                        />
                      </td>
                    ))}
                    {fields.length < MAX_FIELDS && (
                      <td className="border-b border-[#E2E8F0] bg-[#F8FAFC]/50" />
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* ── 카드형 보기 (선택 가능) ── */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {memos.map((m, rowIdx) => (
              <div
                key={`${rowIdx}-${m.studentName}`}
                className="p-3.5 border border-[#E2E8F0] rounded-xl bg-white space-y-2 shadow-sm"
              >
                <h3 className="font-bold text-[#1B4332] text-sm flex items-center gap-1.5">
                  <span className="text-xs text-[#64748B] font-normal">{rowIdx + 1}.</span>
                  <span>{m.studentName}</span>
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {fields.map(f => (
                    <div key={f} className="space-y-0.5">
                      <label className="text-[11px] font-semibold text-[#64748B]">{f}</label>
                      <input
                        value={m.values[f] || ""}
                        onChange={e => updateMemo(rowIdx, f, e.target.value)}
                        placeholder={`${f} 기록...`}
                        className="w-full border border-[#E2E8F0] rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 🖨️ 통합 인쇄 설정 모달 */}
      {showPrintModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setShowPrintModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-[#1B4332]">🖨️ 학생 메모지 인쇄 설정</h3>
              <button
                onClick={() => setShowPrintModal(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-xl leading-none"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* 인쇄 형식 */}
              <div>
                <label className="font-bold text-gray-700 block mb-1.5">인쇄 형식:</label>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer p-2.5 border rounded-lg hover:bg-gray-50">
                    <input
                      type="radio"
                      name="pFormat"
                      checked={printFormat === "table"}
                      onChange={() => setPrintFormat("table")}
                    />
                    <div>
                      <div className="font-bold text-gray-800">📊 표 형태 메모지 (추천)</div>
                      <div className="text-[11px] text-gray-500">
                        전체 학생과 여러 메모 열을 한눈에 보는 표로 한 페이지에 맞춰 인쇄합니다.
                      </div>
                    </div>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2.5 border rounded-lg hover:bg-gray-50">
                    <input
                      type="radio"
                      name="pFormat"
                      checked={printFormat === "seating"}
                      onChange={() => setPrintFormat("seating")}
                    />
                    <div>
                      <div className="font-bold text-gray-800">🪑 자리표형 메모지</div>
                      <div className="text-[11px] text-gray-500">
                        교실 책상 위치 그대로 각 칸에 관찰 메모를 표시합니다.
                      </div>
                    </div>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2.5 border rounded-lg hover:bg-gray-50">
                    <input
                      type="radio"
                      name="pFormat"
                      checked={printFormat === "both"}
                      onChange={() => setPrintFormat("both")}
                    />
                    <div>
                      <div className="font-bold text-gray-800">📄 자리표 + 표 형태 통합</div>
                      <div className="text-[11px] text-gray-500">
                        1페이지 자리표 / 2페이지 표 형태 메모지를 함께 인쇄합니다.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* 표 형태 세부 옵션 */}
              {(printFormat === "table" || printFormat === "both") && (
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">용지 방향 (A4):</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintOrientation("portrait")}
                        className={`flex-1 py-1.5 border rounded-lg font-bold transition-colors ${
                          printOrientation === "portrait"
                            ? "bg-[#1B4332] text-white border-[#1B4332]"
                            : "bg-white text-gray-700"
                        }`}
                      >
                        세로 (많은 학생 추천)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintOrientation("landscape")}
                        className={`flex-1 py-1.5 border rounded-lg font-bold transition-colors ${
                          printOrientation === "landscape"
                            ? "bg-[#1B4332] text-white border-[#1B4332]"
                            : "bg-white text-gray-700"
                        }`}
                      >
                        가로 (많은 메모 열 추천)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">
                      손글씨용 빈 메모 열 추가:
                    </label>
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3].map(n => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setExtraBlankCols(n)}
                          className={`flex-1 py-1 border rounded-lg font-semibold ${
                            extraBlankCols === n
                              ? "bg-[#1B4332] text-white border-[#1B4332]"
                              : "bg-white text-gray-700"
                          }`}
                        >
                          {n === 0 ? "없음" : `+${n}칸`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fitOnePage}
                      onChange={e => setFitOnePage(e.target.checked)}
                    />
                    <span className="font-semibold text-gray-800">
                      한 페이지(1장)에 자동 맞춤 (행 높이 자동 조절)
                    </span>
                  </label>

                  {/* 1페이지 맞춤 상태 안내 */}
                  <div
                    className={`p-2.5 rounded-lg text-[11px] font-semibold text-center ${
                      tablePrintMetrics.fitsInOnePage
                        ? "bg-[#F0FFF4] border border-[#9AE6B4] text-[#1B4332]"
                        : "bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E]"
                    }`}
                  >
                    {tablePrintMetrics.fitsInOnePage ? (
                      <>
                        ✅ A4 {printOrientation === "portrait" ? "세로" : "가로"} 1장에{" "}
                        {tablePrintMetrics.rowCount}명 모두 들어갑니다 (행 높이 약{" "}
                        {tablePrintMetrics.rowHeightMm}mm)
                      </>
                    ) : (
                      <>
                        ℹ️ 학생 수({tablePrintMetrics.rowCount}명)가 많아 약{" "}
                        {tablePrintMetrics.estimatedPages}장으로 인쇄됩니다
                        {printOrientation === "landscape" && " (세로 방향을 선택하면 더 많이 들어갑니다)"}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* 자리표 선택 */}
              {(printFormat === "seating" || printFormat === "both") && (
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2">
                  <label className="font-bold text-gray-700 block">불러올 저장 자리표 선택:</label>
                  {savedCharts.length > 0 ? (
                    <select
                      value={selectedChartId}
                      onChange={e => setSelectedChartId(e.target.value)}
                      className="w-full border p-1.5 rounded-lg text-xs bg-white"
                    >
                      {savedCharts.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-red-500 text-[11px]">
                      저장된 자리표가 없습니다. 먼저 자리표 탭에서 배정 후 저장해주세요.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="flex-1 py-2 border rounded-xl font-bold text-gray-600 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPrintModal(false);
                  handleExecutePrint();
                }}
                className="flex-1 py-2 bg-[#F2C94C] text-[#1B4332] rounded-xl font-bold hover:bg-[#EAB800]"
              >
                🖨️ 인쇄 / PDF 저장
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
