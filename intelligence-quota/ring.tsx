// An account's circle: the company logo inside a ring that shows the share
// left of one limit. A fuller ring means more left. It is a picture only;
// the limit's own button says the same in words.

import type { PanelQuotaWindow } from "@infinitary/contracts";
import { useId } from "react";
import { clockPercent, isSpent, toneOf } from "./format";

/** As wide as the computer icons in the Computers panel, so the two panels line up on the rail. */
const SIZE = 42;
const CENTER = SIZE / 2;
const RADIUS = 18;
const WIDTH = 4;
const LENGTH = 2 * Math.PI * RADIUS;
const LOGO = 18;

// One-color logos from the Lobe Icons set (MIT License, copyright LobeHub), each drawn on a 24 by 24 grid.
// Codex is drawn with the ChatGPT logo, the set's OpenAI mark.
const LOGOS: Record<string, string> = {
  claude:
    "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z",
  codex:
    "M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z",
  antigravity:
    "M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z",
};

/** The company's logo, or its first letter where no logo is kept here. */
function Logo({ provider, label, stale }: { provider: string; label: string; stale: boolean }) {
  const fill = stale ? "var(--fg-3)" : "var(--fg-1)";
  const path = LOGOS[provider];
  if (!path) {
    return (
      <text className="iq-letter" x={CENTER} y={CENTER} textAnchor="middle" dominantBaseline="central" fill={fill}>
        {label.charAt(0)}
      </text>
    );
  }
  const corner = CENTER - LOGO / 2;
  return (
    <svg x={corner} y={corner} width={LOGO} height={LOGO} viewBox="0 0 24 24">
      <path d={path} fill={fill} fillRule="evenodd" clipRule="evenodd" />
    </svg>
  );
}

/** The share left, clockwise from the top. Its round ends are part of the share, never added to it. */
function Arc({ share, color, stale }: { share: number; color: string; stale: boolean }) {
  const drawn = share * LENGTH;
  // A share shorter than its own round ends is drawn square, so it is not shown as more than it is.
  const cap = share < 1 && drawn > WIDTH ? WIDTH : 0;
  return (
    <circle
      className="iq-arc"
      cx={CENTER}
      cy={CENTER}
      r={RADIUS}
      stroke={color}
      strokeWidth={WIDTH}
      strokeLinecap={cap ? "round" : "butt"}
      strokeDasharray={share < 1 ? `${drawn - cap} ${LENGTH - drawn + cap}` : undefined}
      transform={`rotate(${(cap / 2 / LENGTH) * 360 - 90} ${CENTER} ${CENTER})`}
      opacity={stale ? 0.6 : 1}
    />
  );
}

/** Where the reset clock stands: with the arc's end past this line, more is left than even pace leaves. */
function PaceLine({ percent, color, width }: { percent: number; color: string; width: number }) {
  const reach = WIDTH / 2 + 1;
  return (
    <line
      className="iq-pace"
      x1={CENTER}
      x2={CENTER}
      y1={CENTER - RADIUS - reach}
      y2={CENTER - RADIUS + reach}
      stroke={color}
      strokeWidth={width}
      transform={`rotate(${percent * 3.6} ${CENTER} ${CENTER})`}
    />
  );
}

export function Ring({
  provider,
  label,
  limit,
  stale,
  now,
}: {
  provider: string;
  label: string;
  /** The limit the ring shows; none when the account reports no limit. */
  limit: PanelQuotaWindow | undefined;
  stale: boolean;
  now: number;
}) {
  const gap = useId();
  const percent = limit?.percentRemaining;
  const clock = limit ? clockPercent(limit, stale, now) : undefined;
  return (
    <svg className="iq-ring" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} fill="none" aria-hidden="true">
      {limit === undefined || percent === undefined ? (
        <circle
          className="iq-not-read"
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke="var(--fg-3)"
          strokeWidth={1.5}
          strokeDasharray="2 3"
        />
      ) : (
        <g mask={clock === undefined ? undefined : `url(#${gap})`}>
          <circle cx={CENTER} cy={CENTER} r={RADIUS} stroke="var(--line-1)" strokeWidth={WIDTH} />
          {isSpent(percent) ? (
            <circle
              className="iq-spent"
              cx={CENTER}
              cy={CENTER - RADIUS}
              r={WIDTH / 2}
              fill={stale ? "var(--idle)" : "var(--danger)"}
            />
          ) : (
            <Arc share={Math.min(100, percent) / 100} color={toneOf(limit, stale)} stale={stale} />
          )}
        </g>
      )}
      {clock === undefined ? null : (
        <>
          {/* The ring is cut open around the line, so it stands clear on any ground. */}
          <mask id={gap} maskUnits="userSpaceOnUse" x={0} y={0} width={SIZE} height={SIZE}>
            <rect width={SIZE} height={SIZE} fill="white" />
            <PaceLine percent={clock} color="black" width={3.5} />
          </mask>
          <PaceLine percent={clock} color="var(--fg-1)" width={1.5} />
        </>
      )}
      <Logo provider={provider} label={label} stale={stale} />
    </svg>
  );
}
