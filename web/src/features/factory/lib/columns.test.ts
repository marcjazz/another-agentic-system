import { describe, expect, it } from "vitest";
import type { BoardCard } from "@/lib/board/sdk";
import { COLUMNS, cardPills, cardsByColumn, isBoardColumn, nextPosition } from "./columns";

const card = (fields: Partial<BoardCard>): BoardCard => ({ id: "c-1", ...fields });

describe("the factory board's columns", () => {
  it("names the five columns of the schema in order", () => {
    expect(COLUMNS.map((column) => [column.id, column.label])).toEqual([
      ["backlog", "Backlog"],
      ["ready", "Ready"],
      ["in_progress", "In progress"],
      ["in_review", "In review"],
      ["done", "Done"],
    ]);
    for (const { id } of COLUMNS) expect(isBoardColumn(id)).toBe(true);
    expect(isBoardColumn("shipped")).toBe(false);
  });

  it("groups cards by column, in position order, with unplaced cards last", () => {
    const grouped = cardsByColumn([
      card({ id: "late", column: "in_progress" }),
      card({ id: "second", column: "in_progress", position: 2 }),
      card({ id: "first", column: "in_progress", position: 1 }),
      card({ id: "unknown", column: undefined }),
    ]);
    expect(grouped.in_progress.map((item) => item.id)).toEqual(["first", "second", "late"]);
    expect(grouped.backlog.map((item) => item.id)).toEqual(["unknown"]);
    expect(grouped.ready).toEqual([]);
  });

  it("moves a card after the last one already in the target column", () => {
    const cards = [
      card({ id: "a", column: "ready", position: 0 }),
      card({ id: "b", column: "ready", position: 3 }),
      card({ id: "c", column: "done", position: 9 }),
    ];
    expect(nextPosition(cards, "ready")).toBe(4);
    expect(nextPosition(cards, "backlog")).toBe(0);
  });
});

describe("a card's live pills", () => {
  it("shows all four, in a stable order, with em dashes until a webhook reports", () => {
    const pills = cardPills(card({}));
    expect(pills.map((pill) => [pill.key, pill.label, pill.tone])).toEqual([
      ["pr", "PR: —", "neutral"],
      ["checks", "Checks: —", "neutral"],
      ["container", "Container: —", "neutral"],
      ["store", "Store: —", "neutral"],
    ]);
  });

  it("uses the statuses webhooks write and links the pull request", () => {
    const pills = cardPills(
      card({
        prNumber: 42,
        prUrl: "https://github.com/vymalo/shop/pull/42",
        ciStatus: "FAILED",
        deployStatus: "deploying",
        storeStatus: "published",
      }),
    );
    expect(pills[0]).toEqual({
      key: "pr",
      label: "PR #42",
      tone: "good",
      href: "https://github.com/vymalo/shop/pull/42",
    });
    expect(pills.slice(1).map((pill) => [pill.label, pill.tone])).toEqual([
      ["Checks: FAILED", "bad"],
      ["Container: deploying", "pending"],
      ["Store: published", "good"],
    ]);
  });
});
