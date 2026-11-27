"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { BodyRadar, RADAR_SLOTS } from "@/components/BodyRadar";
import { useProfile } from "@/lib/useProfile";
import { NoteEditor } from "@/components/RecordNote";
import { FoldMore, RangeBar } from "@/components/Fold";
import { fieldRange, knowledgeOf } from "@/lib/inbodyKnowledge";
import { loadSession, type SessionUser } from "@/lib/session";
import {
  FIELDS,
  SEGMENT_LABELS,
  buildRadarAxes,
  groupFields,
  pick,
  type FieldDef,
  type SegmentKey,
} from "@/lib/inbody";

type Row = Record<string, unknown> & { _id: string; measuredAt: string };

/**
 * 측정 상세.
 * 결과지에 인쇄된 표준범위가 있으면 막대로 그려 위치를 보여준다.
 */
export default function MeasurementDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [session, setSession] = useState<SessionUser | null>(null);
  /* 핵심 3종 레이더의 범위 계산에 키·성별이 필요하다 — 목록 화면과 같다 */
  const { profile } = useProfile(session?.id);
  const [row, setRow] = useState<Row | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const s = loadSession();
    if (!s) {
      router.replace("/");
      return;
    }
    setSession(s);
  }, [router]);

  const load = useCallback(async () => {
    if (!session || !params?.id) return;
    const res = await fetch(
      `/api/measurements/${params.id}`,
    );
    const json = (await res.json()) as { ok: boolean; measurement?: Row; error?: string };
    if (!json.ok || !json.measurement) {
      setMsg(json.error ?? "기록을 불러오지 못했어요.");
      return;
    }
    setRow(json.measurement);
  }, [session, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async () => {
    if (!session || !params?.id) return;
    if (!confirm("이 기록을 삭제할까요?")) return;
    await fetch(
      `/api/measurements/${params.id}`,
      { method: "DELETE" },
    );
    router.push("/measurements");
  };

  if (msg) {
    return (
      <Sheet center eyebrow="ERROR" headline="기록을 찾을 수 없어요" lead={msg} />
    );
  }
  if (!row) {
    return (
      <Sheet>
        <p className="lead" style={{ marginTop: 0 }}>
          불러오는 중…
        </p>
      </Sheet>
    );
  }

  const date = new Date(row.measuredAt);
  const dateText = `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}`;
  const device = row.device as { model?: string; place?: string } | undefined;
  const etc = (row.etc ?? []) as Array<{ label: string; value: string; unit?: string }>;
  const imageUrl = row.imageUrl as string | null;

  const shown = FIELDS.filter((f) => pick(row, f.path) != null);
  /** 결과지의 분석 구획대로 묶어 보여준다 */
  const groups = groupFields(shown);
  /* 목록 화면(/measurements)의 레이더와 같은 그림을 이 결과지 한 장으로 그린다 (2026-09-10 사용자 요청) */
  const radarAxes = buildRadarAxes(row, { heightCm: profile?.heightCm ?? null, gender: profile?.gender ?? null });
  const radarValues = Object.fromEntries(RADAR_SLOTS.map((sl) => [sl.path, (pick(row, sl.path) as number | null) ?? null]));

  return (
    <div>
      <Sheet
        tone="dark"
        eyebrow="RECORD"
        headline={dateText}
        lead={
          [device?.model, device?.place].filter(Boolean).join(" · ") ||
          "측정 기록"
        }
      />

      <Sheet eyebrow="MAIN" headline="핵심 3종" lead="체중 · 골격근량 · 체지방률을 적정 범위와 겹쳐 봐요. 이 결과지 한 장 기준이에요.">
        <div style={{ marginTop: 18 }}>
          <BodyRadar axes={radarAxes} values={radarValues} measuredAt={dateText} />
        </div>
      </Sheet>

      {/*
        구획마다 「한눈에」 한 문장 → 표준 밖 항목만 막대로 → 나머지(표준 안 · 기준 없음)는 접는다.
        36개를 다 펼쳐 두면 무엇을 봐야 하는지 묻힌다 (2026-11-27, 피검사와 같은 읽는 순서)
      */}
      {groups.map((g) => {
        const lines = g.fields.map((f) => lineOf(row, f, profile?.gender ?? null));
        const out = lines.filter((l) => l.status === "high" || l.status === "low");
        const rest = lines.filter((l) => !(l.status === "high" || l.status === "low"));
        const ranged = lines.filter((l) => l.status !== "none").length;
        return (
          <Sheet key={g.key} eyebrow="VALUES" headline={g.label}>
            {ranged > 0 ? (
              <p className="glance" style={{ fontSize: "1.05rem" }}>
                {out.length === 0 ? (
                  <>범위가 있는 {ranged}개 모두 표준 안이에요.</>
                ) : (
                  <>
                    {ranged}개 중 <em>{out.length}개</em>가 표준 밖이에요.
                  </>
                )}
              </p>
            ) : null}
            <div style={{ marginTop: 14 }}>
              {out.map((l) => (
                <ValueLine key={l.field.path} line={l} />
              ))}
            </div>
            {rest.length > 0 ? (
              out.length === 0 && ranged === 0 ? (
                <div>
                  {rest.map((l) => (
                    <ValueLine key={l.field.path} line={l} />
                  ))}
                </div>
              ) : (
                <div style={{ marginTop: out.length ? 12 : 0 }}>
                  <FoldMore
                    label={out.length ? `나머지 ${rest.length}개 보기` : `${rest.length}개 모두 보기`}
                    hint={restHint(rest)}
                  >
                    {rest.map((l) => (
                      <ValueLine key={l.field.path} line={l} />
                    ))}
                  </FoldMore>
                </div>
              )
            ) : null}
          </Sheet>
        );
      })}

      <SegmentalDetail row={row} />

      {etc.length > 0 ? (
        <Sheet
          tone="tint"
          eyebrow="ETC"
          headline="그 밖의 항목"
          lead="결과지에는 있지만 아직 정식 항목이 아닌 값이에요."
        >
          <div style={{ marginTop: 16 }}>
            {etc.map((e, i) => (
              <div
                key={`${e.label}-${i}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "9px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                  fontSize: "0.85rem",
                }}
              >
                <span style={{ color: "var(--text-muted)" }}>{e.label}</span>
                <span>
                  {e.value}
                  {e.unit ? ` ${e.unit}` : ""}
                </span>
              </div>
            ))}
          </div>
        </Sheet>
      ) : null}

      <Sheet tone="tint" eyebrow="NOTE" headline="메모">
        <p className="lead" style={{ marginTop: 8 }}>
          그날의 측정 조건이나 컨디션을 적어두면 다음에 값을 읽을 때 도움이 돼요.
        </p>
        <div style={{ marginTop: 16 }}>
          {session ? (
            <NoteEditor
              apiPath={`/api/measurements/${row._id}`}
              userId={session.id}
              initial={(row.note as string | null) ?? null}
            />
          ) : null}
        </div>
      </Sheet>

      <Sheet eyebrow="ORIGINAL" headline="원본 결과지">
        {imageUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt="인바디 결과지 원본"
              style={{
                width: "100%",
                marginTop: 16,
                borderRadius: 14,
                border: "1px solid var(--border)",
              }}
            />
            <p className="field-hint" style={{ marginTop: 8, wordBreak: "break-all" }}>
              <a href={imageUrl} target="_blank" rel="noopener noreferrer">
                {imageUrl}
              </a>
            </p>
          </>
        ) : (
          <>
            <p className="lead">
              이 기록에는 원본 사진이 없어요. 등록할 때 보관에 실패했거나 체중만
              입력한 기록이에요.
            </p>
            <Link
              href={`/measurements/${row._id}/edit`}
              className="btn btn--ghost"
              style={{ marginTop: 14, padding: "8px 14px", fontSize: 13 }}
            >
              원본 사진 첨부하기 →
            </Link>
          </>
        )}
      </Sheet>

      <Sheet>
        <Link
          href={`/measurements/${row._id}/edit`}
          className="btn btn--primary btn--block"
        >
          이 기록 수정 <span aria-hidden="true">→</span>
        </Link>
        <Link
          href="/measurements"
          className="btn btn--ghost btn--block"
          style={{ marginTop: 10 }}
        >
          목록으로
        </Link>
        <button
          type="button"
          className="btn btn--ghost btn--block"
          style={{ marginTop: 10, color: "var(--danger)" }}
          onClick={() => void remove()}
        >
          이 기록 삭제
        </button>
      </Sheet>
    </div>
  );
}

type Line = {
  field: FieldDef;
  value: number;
  low: number | null;
  high: number | null;
  printed: boolean;
  /** none = 범위가 없어 판정하지 않음 */
  status: "low" | "normal" | "high" | "none";
  concerning: boolean;
};

/** 값 한 줄의 판정 — 결과지 인쇄 범위, 없으면 카탈로그 일반 기준(성별) */
function lineOf(row: Row, field: FieldDef, gender: string | null): Line {
  const value = pick(row, field.path) as number;
  const r = fieldRange(row, field, gender);
  const low = r?.low ?? null;
  const high = r?.high ?? null;
  const status: Line["status"] = !r
    ? "none"
    : high != null && value > high
      ? "high"
      : low != null && value < low
        ? "low"
        : "normal";
  const concerning = field.lowerIsBetter ? status === "high" : status === "low";
  return { field, value, low, high, printed: r?.printed ?? false, status, concerning };
}

function restHint(rest: Line[]): string {
  const normal = rest.filter((l) => l.status === "normal").length;
  const none = rest.length - normal;
  return [normal ? `표준 ${normal}` : null, none ? `기준 없음 ${none}` : null].filter(Boolean).join(" · ");
}

const STATUS_WORD: Record<Line["status"], string> = {
  low: "표준 이하",
  normal: "표준",
  high: "표준 이상",
  none: "",
};

/**
 * 값 한 줄 — 범위가 있으면 막대 + 상태 낱말, 없으면 이름 · 값만.
 * 표준 밖이면 한 줄 요약(knowledge.short)을 붙인다.
 */
function ValueLine({ line: l }: { line: Line }) {
  const range =
    l.low != null && l.high != null ? `${l.low} ~ ${l.high}` : l.high != null ? `≤ ${l.high}` : l.low != null ? `≥ ${l.low}` : "";
  if (l.status === "none") {
    return (
      <div className="vline">
        <div className="vline-plain">
          <span className="n">{l.field.label}</span>
          <span className="v">
            {l.value}
            {l.field.unit ? <small>{l.field.unit}</small> : null}
          </span>
        </div>
      </div>
    );
  }
  const off = l.status === "high" || l.status === "low";
  const short = off ? knowledgeOf(l.field.path)?.short : undefined;
  return (
    <div className="vline">
      <RangeBar
        label={l.field.label}
        value={l.value}
        unit={l.field.unit}
        low={l.low}
        high={l.high}
        tone={!off ? "ok" : l.concerning ? "bad" : "warn"}
        foot={`표준 ${range}${l.printed ? "" : " · 일반 기준"}`}
        status={STATUS_WORD[l.status]}
      />
      {short ? (
        <p className="fold-one" style={{ marginTop: 8, fontSize: "0.8rem", color: "var(--text-secondary)" }}>
          {short}
        </p>
      ) : null}
    </div>
  );
}

function SegmentalDetail({ row }: { row: Row }) {
  const seg = (row.segmental ?? {}) as Record<
    string,
    Record<string, { kg?: number | null; percent?: number | null; grade?: string | null }>
  >;
  const groups: Array<[string, string]> = [
    ["lean", "부위별 근육"],
    ["fat", "부위별 지방"],
  ];
  const has = groups.some(([k]) =>
    Object.values(seg[k] ?? {}).some(
      (v) => v && (v.kg != null || v.percent != null || v.grade),
    ),
  );
  if (!has) return null;

  return (
    <Sheet eyebrow="SEGMENTAL" headline="부위별">
      <div style={{ marginTop: 16 }}>
        {groups.map(([key, label]) => {
          const rows = seg[key] ?? {};
          const any = Object.values(rows).some(
            (v) => v && (v.kg != null || v.percent != null || v.grade),
          );
          if (!any) return null;
          return (
            <div key={key} style={{ marginBottom: 16 }}>
              <p className="field-label">{label}</p>
              {(Object.keys(SEGMENT_LABELS) as SegmentKey[]).map((s) => {
                const v = rows[s];
                if (!v) return null;
                const text = [
                  v.kg != null ? `${v.kg}kg` : null,
                  v.percent != null ? `${v.percent}%` : null,
                  v.grade ?? null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                if (!text) return null;
                return (
                  <div
                    key={s}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "9px 0",
                      borderBottom: "1px solid var(--border-subtle)",
                      fontSize: "0.85rem",
                    }}
                  >
                    <span style={{ color: "var(--text-muted)" }}>
                      {SEGMENT_LABELS[s]}
                    </span>
                    <span>{text}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
