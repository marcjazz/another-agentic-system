/**
 * The five columns of the factory board (ADR 0073) and the four live status pills of a card. Pure:
 * the page groups what factory-board says, it does not invent status from the chat. The webhook
 * writers own `ciStatus`, `deployStatus` and `storeStatus`; a card with no value shows an em dash.
 */

import { type BoardCard, type BoardColumn, BoardColumnValues } from "@/lib/board/sdk";

export const COLUMNS: ReadonlyArray<{ id: BoardColumn; label: string }> = [
  { id: "backlog", label: "Backlog" },
  { id: "ready", label: "Ready" },
  { id: "in_progress", label: "In progress" },
  { id: "in_review", label: "In review" },
  { id: "done", label: "Done" },
];

export const isBoardColumn = (value: string): value is BoardColumn =>
  (BoardColumnValues as readonly string[]).includes(value);

export type StatusTone = "neutral" | "good" | "bad" | "pending";

export type StatusPill = {
  key: "pr" | "checks" | "container" | "store";
  label: string;
  tone: StatusTone;
  href?: string;
};

const GOOD = [
  "success",
  "passed",
  "passing",
  "green",
  "healthy",
  "deployed",
  "live",
  "released",
  "published",
];
const BAD = [
  "failed",
  "failure",
  "failing",
  "error",
  "red",
  "unhealthy",
  "rejected",
  "canceled",
  "cancelled",
];
const PENDING = [
  "pending",
  "running",
  "queued",
  "building",
  "deploying",
  "uploading",
  "review",
  "waiting",
  "in_progress",
];

/** The words webhooks send are free text; match the common ones without guessing from the rest. */
function toneOf(status: string | null | undefined): StatusTone {
  const value = status?.trim().toLowerCase();
  if (!value) return "neutral";
  if (BAD.includes(value)) return "bad";
  if (GOOD.includes(value)) return "good";
  if (PENDING.includes(value)) return "pending";
  return "neutral";
}

const statusLabel = (name: string, status: string | null | undefined): string =>
  status?.trim() ? `${name}: ${status.trim()}` : `${name}: —`;

/** The four pills, always in the same order, so a card's shape does not jump as webhooks land. */
export function cardPills(card: BoardCard): StatusPill[] {
  const prTone = card.prNumber !== undefined && card.prNumber !== null ? "good" : "neutral";
  const pr: StatusPill = {
    key: "pr",
    label: card.prNumber !== undefined && card.prNumber !== null ? `PR #${card.prNumber}` : "PR: —",
    tone: card.prUrl ? "good" : prTone,
    ...(card.prUrl ? { href: card.prUrl } : {}),
  };
  return [
    pr,
    {
      key: "checks",
      label: statusLabel("Checks", card.ciStatus),
      tone: toneOf(card.ciStatus),
    },
    {
      key: "container",
      label: statusLabel("Container", card.deployStatus),
      tone: toneOf(card.deployStatus),
    },
    {
      key: "store",
      label: statusLabel("Store", card.storeStatus),
      tone: toneOf(card.storeStatus),
    },
  ];
}

/** The cards of each column, in board order; a card with no position goes after the placed ones. */
export function cardsByColumn(cards: readonly BoardCard[]): Record<BoardColumn, BoardCard[]> {
  const grouped: Record<BoardColumn, BoardCard[]> = {
    backlog: [],
    ready: [],
    in_progress: [],
    in_review: [],
    done: [],
  };
  for (const card of cards) {
    const column = isBoardColumn(card.column ?? "") ? (card.column as BoardColumn) : "backlog";
    grouped[column].push(card);
  }
  for (const column of BoardColumnValues) {
    grouped[column].sort((a, b) => {
      const left = a.position ?? Number.MAX_SAFE_INTEGER;
      const right = b.position ?? Number.MAX_SAFE_INTEGER;
      return left - right || (a.id ?? "").localeCompare(b.id ?? "");
    });
  }
  return grouped;
}

/** Where a card moved to a column goes: after everything already there. */
export function nextPosition(cards: readonly BoardCard[], column: BoardColumn): number {
  return cards.reduce(
    (last, card) =>
      (card.column ?? "backlog") === column ? Math.max(last, (card.position ?? -1) + 1) : last,
    0,
  );
}
