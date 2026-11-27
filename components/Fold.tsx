import { Fragment, type ReactNode } from "react";

/**
 * 접는 카드 · 번호 섹션 — 데이터를 「한눈에 → 펼쳐서 자세히」 순서로 보여준다.
 *
 * typelog 러너노트 「맛평가」 판의 읽는 순서를 가져왔다(2026-11-27).
 *   · 접힌 카드(head)는 이름·값·상태 → 막대 → 한 줄 요약까지만. **요약은 22자 안**
 *   · 긴 글은 모두 펼친 안(children). 펼친 안은 카드와 다른 면으로 깐다
 *   · 펼친 안은 번호 섹션 <FoldSec n="01" en="What" ko="무엇인가요">
 *
 * 스타일은 globals.css 「접는 카드 · 번호 섹션」. 시안 → docs/design/pilot-display.html
 *
 * <details> 를 쓴다 — 키보드 · 스크린리더가 펼침 상태를 따로 챙기지 않아도 안다.
 * summary 안은 span 만 쓴다(블록은 CSS 로).
 */
export function FoldCard({
  head,
  hint,
  children,
}: {
  /** 접힌 상태에서 보이는 것 — span 으로만 짠다 */
  head: ReactNode;
  /** 펼치기 띠 오른쪽에 안에 무엇이 있는지. 예: 「설명 · 함께 볼 것 · 권고 2」 */
  hint?: string;
  children: ReactNode;
}) {
  return (
    <details className="fold">
      <summary>
        {head}
        <span className="fold-more">
          <span>
            <span className="fold-lbl-closed">자세히</span>
            <span className="fold-lbl-open">접기</span>
            <span className="fold-chev" aria-hidden="true">
              ▼
            </span>
          </span>
          {hint ? <i>{hint}</i> : null}
        </span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** 「나머지 n개 보기」 — 머리 없이 펼치기 띠만 있는 접힘. 표준 안 항목처럼 평소엔 안 봐도 되는 것 */
export function FoldMore({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <details className="fold fold--more">
      <summary>
        <span className="fold-more">
          <span>
            <span className="fold-lbl-closed">{label}</span>
            <span className="fold-lbl-open">접기</span>
            <span className="fold-chev" aria-hidden="true">
              ▼
            </span>
          </span>
          {hint ? <i>{hint}</i> : null}
        </span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** 번호 섹션 — 「01 WHAT · 무엇인가요」 */
export function FoldSec({
  n,
  en,
  ko,
  children,
}: {
  n: string;
  en: string;
  ko: string;
  children: ReactNode;
}) {
  return (
    <div className="fsec">
      <p className="fsec-l">
        <b>{n}</b> {en} <span>{ko}</span>
      </p>
      {children}
    </div>
  );
}

/** 두 자리 번호 — 섹션이 조건부로 빠져도 번호가 이어지게 */
export function numberer() {
  let i = 0;
  return () => String(++i).padStart(2, "0");
}

/**
 * 카탈로그 문장의 **굵게** 를 그린다.
 * 카탈로그는 강조를 마크다운으로 적어 두는데 화면은 그대로 찍고 있었다.
 */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * 값 · 범위 막대 — BloodGauge 와 같은 모양의 범용판(인바디 · 측정 상세).
 * 정상 범위를 옅게 칠하고 그 위에 값을 찍는다. 범위 한쪽만 있으면 반대쪽은 끝까지 칠한다.
 * summary 안에도 들어가도록 span 으로만 짠다.
 */
export function RangeBar({
  label,
  value,
  unit,
  low,
  high,
  tone,
  foot,
  status,
}: {
  label: string;
  value: number;
  unit?: string;
  low: number | null;
  high: number | null;
  /** 값 · 표시 색 — 면적용 토큰(--danger · --warning · --success) */
  tone: "bad" | "warn" | "ok";
  /** 막대 아래 왼쪽 — 범위 글자 */
  foot?: string;
  /** 막대 아래 오른쪽 — 상태 낱말 */
  status?: string;
}) {
  const lo0 = Math.min(low ?? value, value);
  const hi0 = Math.max(high ?? value, value);
  const pad = (hi0 - lo0 || Math.abs(value) * 0.2 || 1) * 0.35;
  const min = lo0 - pad;
  const max = hi0 + pad;
  const at = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  const bandStart = low != null ? at(low) : 0;
  const bandEnd = high != null ? at(high) : 1;
  const mark = tone === "bad" ? "var(--danger)" : tone === "warn" ? "var(--warning)" : "var(--success)";
  const ink = tone === "bad" ? "var(--danger-ink)" : tone === "warn" ? "var(--point-ink)" : "var(--text-primary)";

  return (
    <span style={{ display: "block" }}>
      <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>{label}</span>
        <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span style={{ fontSize: "1.3rem", fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: ink }}>
            {value}
          </span>
          {unit ? <span style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>{unit}</span> : null}
        </span>
      </span>
      <span
        style={{
          position: "relative",
          display: "block",
          marginTop: 8,
          height: 8,
          borderRadius: 999,
          background: "var(--bg-secondary)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${bandStart * 100}%`,
            right: `${(1 - bandEnd) * 100}%`,
            background: "var(--success-subtle)",
            borderLeft: low != null ? "1px solid var(--success)" : "none",
            borderRight: high != null ? "1px solid var(--success)" : "none",
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: -3,
            left: `${at(value) * 100}%`,
            width: 3,
            height: 14,
            marginLeft: -1.5,
            borderRadius: 2,
            background: mark,
            boxShadow: "0 0 0 2px var(--bg-card)",
          }}
        />
      </span>
      {foot || status ? (
        <span
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            marginTop: 6,
            fontSize: "0.68rem",
            color: "var(--text-muted)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span>{foot}</span>
          {status ? <span style={{ color: ink, fontWeight: 700 }}>{status}</span> : null}
        </span>
      ) : null}
    </span>
  );
}
