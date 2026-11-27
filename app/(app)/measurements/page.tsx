"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { BodyRadar, RADAR_SLOTS } from "@/components/BodyRadar";
import { FieldRow, toPoints, type Row } from "@/components/TrendChart";
import { loadSession, type SessionUser } from "@/lib/session";
import { useProfile } from "@/lib/useProfile";
import {
  FIELDS,
  PRIMARY_FIELDS,
  buildRadarAxes,
  GROUP_LABELS,
  groupFields,
  groupOf,
  pick,
} from "@/lib/inbody";
import { flaggedFields, knowledgeOf, type InbodyFlag } from "@/lib/inbodyKnowledge";
import { inbodyCommonGuidance, inbodyGuidanceFor } from "@/lib/inbodyGuidance";
import { EvidenceLegend, GuidanceTips } from "@/components/GuidanceList";
import { FoldCard, FoldSec, RangeBar, Rich, numberer } from "@/components/Fold";

/**
 * Inbody — 기록을 읽는 화면 하나.
 *
 * 예전에는 목록(Inbody)과 추이(History)가 나뉘어 있었는데 둘 다 같은 기록을
 * 보는 일이라 오가야 했다. 지금은 **해석이 먼저, 원본 목록이 나중**이다.
 *
 *   최근 상태(레이더) → 항목별 추이 → 등록된 결과지(접어둠)
 *
 * 결과지 등록 버튼은 맨 위와 결과지 목록 옆, 두 곳에 둔다.
 */
export default function InbodyPage() {
  const router = useRouter();
  const [session, setSession] = useState<SessionUser | null>(null);
  const { profile } = useProfile(session?.id);
  const [rows, setRows] = useState<Row[] | null>(null);
  /** 항목별 보기에서 펼쳐진 항목 */
  const [open, setOpen] = useState<Set<string>>(new Set());
  /** 핵심 3종 추이에서 펼쳐진 항목 */
  const [trendOpen, setTrendOpen] = useState<Set<string>>(new Set());
  /** 등록된 결과지 목록 펼침 */
  const [recordsOpen, setRecordsOpen] = useState(false);

  useEffect(() => {
    const s = loadSession();
    if (!s) {
      router.replace("/");
      return;
    }
    setSession(s);
  }, [router]);

  const load = useCallback(async () => {
    if (!session) return;
    const res = await fetch(
      `/api/measurements`,
    );
    const json = (await res.json()) as { ok: boolean; measurements?: Row[] };
    setRows(json.measurements ?? []);
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  /** 값이 하나라도 있는 항목만 보여준다 (기종마다 인쇄 항목이 다르다) */
  const available = useMemo(() => {
    if (!rows) return [];
    return FIELDS.filter((f) => rows.some((r) => pick(r, f.path) != null));
  }, [rows]);

  /** 레이더는 가장 최근 기록 하나만 쓴다 */
  const latest = useMemo(() => {
    if (!rows || rows.length === 0) return null;
    return rows.reduce((a, b) =>
      new Date(b.measuredAt).getTime() > new Date(a.measuredAt).getTime() ? b : a,
    );
  }, [rows]);

  /**
   * 레이더는 **가장 최근 기록**으로 그린다 (2026-09-09 사용자 결정 — 직전 기록으로 대체하지 않는다).
   * 값이 없는 축은 BodyRadar 가 비워 두고 삼각 틀은 유지한다. 범위가 없어 축이 못 된 값도
   * 숫자는 보여 주려고 세 값을 따로 넘긴다.
   */
  const radarAxes = useMemo(
    () =>
      latest
        ? buildRadarAxes(latest, {
            heightCm: profile?.heightCm ?? null,
            gender: profile?.gender ?? null,
          })
        : [],
    [latest, profile],
  );
  const radarValues = useMemo(
    () =>
      latest
        ? Object.fromEntries(RADAR_SLOTS.map((s) => [s.path, (pick(latest, s.path) as number | null) ?? null]))
        : {},
    [latest],
  );

  /** 직전 기록 — 두 번 연속 벗어났는지 보려고 쓴다 */
  const previous = useMemo(() => {
    if (!rows || rows.length < 2) return null;
    const sorted = [...rows].sort(
      (a, b) => new Date(b.measuredAt).getTime() - new Date(a.measuredAt).getTime(),
    );
    return sorted[1] ?? null;
  }, [rows]);

  /**
   * 표준범위를 벗어난 항목.
   * 표준범위는 이미 저장하고 있었는데 모아주지 않아서, 36개를 다 훑어야 했다.
   */
  const flagged = useMemo(
    () => flaggedFields(latest, previous, { gender: profile?.gender ?? null }),
    [latest, previous, profile],
  );

  /** 구획(체성분분석 · 비만분석 …)으로 묶어 보여준다 */
  const groups = useMemo(() => groupFields(available), [available]);

  const toggle = (path: string) => setOpen((prev) => toggled(prev, path));
  const toggleTrend = (path: string) => setTrendOpen((prev) => toggled(prev, path));

  const allOpen = available.length > 0 && open.size === available.length;
  const count = rows?.length ?? 0;

  return (
    <div>
      <Sheet
        tone="dark"
        eyebrow="INBODY"
        headline={
          <>
            쌓인 기록이
            <br />
            보여주는 변화
          </>
        }
        lead="최근 상태를 먼저 보고, 항목을 펼쳐 흐름을 확인해요."
      >
        <div style={{ marginTop: 22, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/measurements/new" className="btn btn--primary">
            결과지 등록 <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Sheet>

      <Sheet
        eyebrow="MAIN"
        headline="핵심 3종"
        lead={latest ? "가장 최근 기록을 적정 범위와 겹쳐 봤어요." : undefined}
      >
        <div style={{ marginTop: 18 }}>
          {latest ? (
            <BodyRadar axes={radarAxes} values={radarValues} measuredAt={fmtDate(latest.measuredAt)} />
          ) : rows !== null ? (
            <p className="lead">아직 기록이 없어요.</p>
          ) : null}
        </div>

        {/* 레이더는 최근 한 장면만 보여주니, 흐름은 아래에서 펼쳐 본다 */}
        {latest ? (
          <div style={{ marginTop: 22 }}>
            <p className="field-label" style={{ marginBottom: 6 }}>
              추이 그래프
            </p>
            {PRIMARY_FIELDS.map((f) => (
              <FieldRow
                key={f.path}
                field={f}
                points={toPoints(rows, f.path)}
                open={trendOpen.has(f.path)}
                onToggle={() => toggleTrend(f.path)}
                note={knowledgeOf(f.path)?.explain}
              />
            ))}
          </div>
        ) : null}

        {/* 이번에 표준범위를 벗어난 항목 — 36개를 다 훑지 않아도 된다 */}
        {latest ? (
          <div style={{ marginTop: 30 }}>
            <p className="eyebrow" style={{ margin: "0 0 2px" }}>
              FLAGGED <span className="eyebrow-ko">이번에 벗어난 항목</span>
            </p>
            {/* 한눈에 — 숫자를 먼저 말하고 칩으로 어떤 항목인지 (피검사와 같은 모양) */}
            <p className="glance">
              {flagged.length === 0 ? (
                <>범위를 볼 수 있는 항목이 모두 표준 안이에요.</>
              ) : (
                <>
                  <em>{flagged.length}개</em>가 표준범위를 벗어났어요.
                  {repeatedText(flagged)}
                </>
              )}
            </p>
            {flagged.length > 0 ? (
              <div className="dot-chips">
                {flagged.map((f) => (
                  <span key={f.field.path} className={`dot-chip ${f.concerning ? "dot-chip--bad" : "dot-chip--warn"}`}>
                    {f.field.label} {statusText(f)}
                  </span>
                ))}
              </div>
            ) : null}
            {flagged.length === 0 ? null : (
              <div style={{ marginTop: 18, display: "grid", gap: 12 }}>
                {flagged.map((f) => (
                  <InbodyFlagCard key={f.field.path} flag={f} />
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Sheet>

      <Sheet
        tone="tint"
        eyebrow="BY FIELD"
        headline="항목별로 보기"
        lead={
          rows === null
            ? undefined
            : `기록에 값이 있는 항목 ${available.length}개예요.`
        }
      >
        {available.length > 0 ? (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn--ghost"
              style={{ padding: "8px 14px", fontSize: 13 }}
              onClick={() =>
                setOpen(allOpen ? new Set() : new Set(available.map((f) => f.path)))
              }
            >
              {allOpen ? "모두 접기" : "모두 펼치기"}
            </button>

            {groups.map((g) => (
              <div key={g.key} style={{ marginTop: 18 }}>
                <p className="eyebrow" style={{ margin: "0 0 2px" }}>
                  {g.label} · {g.fields.length}
                </p>
                {g.fields.map((f) => (
                  <FieldRow
                    key={f.path}
                    field={f}
                    points={toPoints(rows, f.path)}
                    open={open.has(f.path)}
                    onToggle={() => toggle(f.path)}
                    note={knowledgeOf(f.path)?.explain}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : rows !== null ? (
          <p className="lead">아직 기록이 없어요.</p>
        ) : null}
      </Sheet>

      {/* 인바디 값을 읽을 때의 원칙 — 측정 방법이 곧 기준을 정한다 */}
      {latest ? (
        <Sheet eyebrow="HOW TO READ" headline="수치를 읽을 때">
          <div style={{ marginTop: 16 }}>
            <EvidenceLegend />
            <GuidanceTips items={inbodyCommonGuidance()} plain />
            <p className="field-hint" style={{ marginTop: 14, lineHeight: 1.7 }}>
              이 화면은 기록을 읽고 생활 습관을 안내하는 데까지예요. 진단이나 처방은 하지
              않아요. 몸에 이상이 느껴지면 진료를 받아보세요.
            </p>
          </div>
        </Sheet>
      ) : null}

      {/* 원본 목록 — 평소에는 접어두고 필요할 때 펼친다 */}
      <Sheet eyebrow="RECORDS" headline="등록된 결과지">
        <div
          style={{
            marginTop: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className="btn btn--ghost"
            style={{ padding: "8px 14px", fontSize: 13 }}
            onClick={() => setRecordsOpen((v) => !v)}
            aria-expanded={recordsOpen}
          >
            {recordsOpen ? "접기" : `펼쳐보기 (${count}장)`}
            <span
              aria-hidden="true"
              style={{
                marginLeft: 6,
                fontSize: "0.7rem",
                display: "inline-block",
                transform: recordsOpen ? "rotate(180deg)" : "none",
                transition: "transform .15s ease",
              }}
            >
              ▼
            </span>
          </button>

          <Link
            href="/measurements/new"
            className="btn btn--primary"
            style={{ padding: "8px 16px", fontSize: 13 }}
          >
            결과지 등록 <span aria-hidden="true">→</span>
          </Link>
        </div>

        {recordsOpen ? (
          <div style={{ marginTop: 18 }}>
            {rows === null ? (
              <p className="lead" style={{ marginTop: 0 }}>
                불러오는 중…
              </p>
            ) : rows.length === 0 ? (
              <p className="lead" style={{ marginTop: 0 }}>
                첫 결과지를 등록하면 여기에 쌓여요.
              </p>
            ) : (
              rows.map((row, i) => (
                <RecordCard key={row._id} row={row} prev={rows[i + 1]} />
              ))
            )}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}


function statusText(f: InbodyFlag): string {
  return f.status === "high" ? "표준 이상" : "표준 이하";
}

/** 「체지방률은 두 번 연속이에요.」 — 두 번 연속 벗어난 항목이 있을 때만 */
function repeatedText(flagged: InbodyFlag[]): string {
  const rep = flagged.filter((f) => f.repeated).map((f) => f.field.label);
  if (rep.length === 0) return "";
  const last = rep[rep.length - 1];
  const code = last.charCodeAt(last.length - 1) - 0xac00;
  const josa = code >= 0 && code <= 11171 && code % 28 !== 0 ? "은" : "는";
  return ` ${rep.join("·")}${josa} 두 번 연속이에요.`;
}

/**
 * 표준범위를 벗어난 항목 한 건 — 접는 카드(2026-11-27, 피검사와 같은 모양).
 *
 *   접힌 상태: 구획 · 상태 칩 → 이름 · 값 → 막대 → 한 줄 요약(knowledge.short)
 *   펼친 안:   01 무엇인가요(설명 · 일반 기준이면 그 출처) → 함께 볼 것(측정 방법 · 조건) → 해볼 것(권고)
 */
function InbodyFlagCard({ flag: f }: { flag: InbodyFlag }) {
  const items = inbodyGuidanceFor(f.field.path, f.status);
  const chip = f.concerning ? "dot-chip dot-chip--bad" : "dot-chip dot-chip--warn";
  const next = numberer();

  const rangeText =
    f.low != null && f.high != null
      ? `${f.low} ~ ${f.high}`
      : f.high != null
        ? `≤ ${f.high}`
        : f.low != null
          ? `≥ ${f.low}`
          : "";

  const hint = [
    "설명",
    f.knowledge?.adjust?.length ? "함께 볼 것" : null,
    items.length ? `권고 ${items.length}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <FoldCard
      hint={hint}
      head={
        <>
          <span className="fold-meta">
            <span className="fold-cat">{GROUP_LABELS[groupOf(f.field.path)] ?? ""}</span>
            <span className={chip}>{statusText(f)}</span>
            {f.repeated ? <span className="dot-chip dot-chip--bad">두 번 연속</span> : null}
          </span>
          <span style={{ display: "block", marginTop: 10 }}>
            <RangeBar
              label={f.field.label}
              value={f.value}
              unit={f.field.unit}
              low={f.low}
              high={f.high}
              tone={f.concerning ? "bad" : "warn"}
              foot={`표준 ${rangeText}${f.printed ? "" : " · 일반 기준"}`}
              status={statusText(f)}
            />
          </span>
          {f.knowledge?.short ? <span className="fold-one">{f.knowledge.short}</span> : null}
        </>
      }
    >
      <FoldSec n={next()} en="What" ko="무엇인가요">
        {f.knowledge?.explain ? (
          <p className="fbody">
            <Rich text={f.knowledge.explain} />
          </p>
        ) : null}
        {/* 판정 기준이 결과지에서 온 게 아니면 밝힌다 — 문장과 기준을 줄로 나눈다(조사가 어긋나서) */}
        {!f.printed ? (
          <div className="fsoft" style={{ marginTop: 10 }}>
            <p className="fbody">결과지에 표준범위가 없어 일반 기준으로 판정했어요.</p>
            <p className="fbody">
              <strong>기준</strong> · {f.rangeLabel ?? "—"}
            </p>
            {f.rangeSource ? (
              f.rangeSource.url ? (
                <a className="fsrc" href={f.rangeSource.url} target="_blank" rel="noopener noreferrer">
                  {f.rangeSource.name} ↗
                </a>
              ) : (
                <span className="fsrc">{f.rangeSource.name}</span>
              )
            ) : null}
          </div>
        ) : null}
      </FoldSec>

      {f.knowledge?.adjust?.length ? (
        <FoldSec n={next()} en="Read with" ko="함께 볼 것">
          {f.knowledge.adjust.map((a, i) => (
            <div key={i} className="fsoft">
              <p className="fbody">
                <Rich text={a.note} />
              </p>
            </div>
          ))}
        </FoldSec>
      ) : null}

      {items.length > 0 ? (
        <FoldSec n={next()} en="Try" ko="해볼 것">
          <GuidanceTips items={items} />
        </FoldSec>
      ) : null}

      {f.repeated ? (
        <p className="ffine">
          직전 기록에서도 같은 쪽으로 벗어났어요. 같은 조건(아침 공복 · 운동 전)에서 잰 값인지 함께 보세요.
        </p>
      ) : null}
    </FoldCard>
  );
}

/** Set 토글 (원본을 건드리지 않는다) */
function toggled(prev: Set<string>, path: string): Set<string> {
  const next = new Set(prev);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  return next;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`;
}

const KEYS: Array<{ path: string; label: string; unit: string; lowerBetter?: boolean }> = [
  { path: "composition.weight.value", label: "체중", unit: "kg" },
  { path: "muscleFat.skeletalMuscleMass.value", label: "골격근량", unit: "kg" },
  { path: "obesity.percentBodyFat.value", label: "체지방률", unit: "%", lowerBetter: true },
];

/** 결과지 한 장 — 직전 기록 대비 변화를 함께 보여준다 */
function RecordCard({ row, prev }: { row: Row; prev?: Row }) {
  const date = new Date(row.measuredAt);
  const dateText = `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}`;
  const device = (row.device as { model?: string } | undefined)?.model ?? null;

  return (
    <div style={{ padding: "16px 0", borderTop: "1px solid var(--border-subtle)" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>
            {dateText}
          </p>
          {device ? (
            <p className="field-hint" style={{ marginTop: 4 }}>
              {device}
            </p>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {row.imageUrl ? (
            <a
              className="pill"
              href={String(row.imageUrl)}
              target="_blank"
              rel="noopener noreferrer"
            >
              원본
            </a>
          ) : null}
          <Link href={`/measurements/${row._id}`} className="pill">
            자세히 →
          </Link>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 10,
          marginTop: 14,
        }}
      >
        {KEYS.map((k) => {
          const v = pick(row, k.path);
          const p = prev ? pick(prev, k.path) : null;
          const diff = v != null && p != null ? Number((v - p).toFixed(1)) : null;
          const good =
            diff == null || diff === 0
              ? null
              : k.lowerBetter
                ? diff < 0
                : diff > 0;
          return (
            <div key={k.path} style={{ textAlign: "center" }}>
              <p className="field-hint" style={{ margin: 0 }}>
                {k.label}
              </p>
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                }}
              >
                {v ?? "—"}
                <span style={{ fontSize: "0.7rem", marginLeft: 2 }}>{k.unit}</span>
              </p>
              {diff != null && diff !== 0 ? (
                <p
                  style={{
                    margin: "2px 0 0",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: good ? "var(--success)" : "var(--danger)",
                  }}
                >
                  {diff > 0 ? "+" : ""}
                  {diff}
                </p>
              ) : (
                <p className="field-hint" style={{ margin: "2px 0 0" }}>
                  —
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
