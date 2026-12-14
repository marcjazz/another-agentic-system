"use client";

import { RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import NotFound from "@/app/not-found";
import { InlineStatus } from "@/components/inline-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAgents } from "@/features/agents/hooks/use-agents";
import { useAddressSegment } from "@/features/routing/address";
import type { BoardColumn } from "@/lib/board/sdk";
import { uuidv7 } from "@/lib/uuid";
import {
  type BoardCard,
  boardClient,
  isBoardId,
  moveCard,
  type Project,
  patchCard,
  projectBoard,
} from "../lib/board";
import {
  COLUMNS,
  cardPills,
  cardsByColumn,
  isBoardColumn,
  nextPosition,
  type StatusPill,
  type StatusTone,
} from "../lib/columns";
import { CardChat } from "./card-chat";

/** How often the board is read again, so webhook-written pills move without a page reload. */
const REFRESH_MS = 15_000;

const variantFor = (tone: StatusTone) =>
  tone === "good"
    ? "default"
    : tone === "bad"
      ? "destructive"
      : tone === "pending"
        ? "secondary"
        : "outline";

function Pill({ pill }: { pill: StatusPill }) {
  const variant = variantFor(pill.tone);
  return pill.href ? (
    <Badge asChild variant={variant}>
      <a href={pill.href} target="_blank" rel="noreferrer">
        {pill.label}
      </a>
    </Badge>
  ) : (
    <Badge variant={variant}>{pill.label}</Badge>
  );
}

/**
 * `/projects/<id>` (E5-T4): the five-column board of one project. This is one exported page,
 * `/projects/_`, and reads the project id from the address after the first render (ADR 0047). The
 * board is read again every quarter minute and on focus: PR, checks, container and store pills are
 * written by webhooks, not by this page. A card's chat opens as a slide-over on its own `threadId`.
 */
export function ProjectRoute() {
  const id = useAddressSegment("/projects/");
  const agents = useAgents(true);
  // Each read and each open chat is keyed to the address's board id: one exported shell serves many
  // projects, so a late read of the old board must never show on the new one.
  const [view, setView] = useState<{
    boardId: string;
    project: Project;
    cards: BoardCard[];
  } | null>(null);
  const [error, setError] = useState<{ boardId: string; message: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState<{ boardId: string; cardId: string } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const next = await projectBoard(boardClient(), id);
      setView({ boardId: id, ...next });
      setError(null);
    } catch (cause) {
      setError({
        boardId: id,
        message: cause instanceof Error ? cause.message : "factory-board could not be read.",
      });
    }
  }, [id]);

  useEffect(() => {
    if (!id || !isBoardId(id)) return;
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    const onFocus = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [id, load]);

  const putCard = (updated: BoardCard) =>
    setView((before) =>
      before
        ? {
            ...before,
            cards: before.cards.map((card) => (card.id === updated.id ? updated : card)),
          }
        : before,
    );

  const onPatch = (
    card: BoardCard,
    patch: { agentId?: string | null; toolPreset?: string | null },
  ) => {
    if (!card.id) return;
    setBusyId(card.id);
    setActionError(null);
    void patchCard(boardClient(), card.id, patch, uuidv7())
      .then(putCard)
      .catch((cause: unknown) =>
        setActionError(cause instanceof Error ? cause.message : "The card could not be saved."),
      )
      .finally(() => setBusyId(null));
  };

  const onMove = (card: BoardCard, column: BoardColumn) => {
    if (!card.id || card.column === column) return;
    setBusyId(card.id);
    setActionError(null);
    const current = view?.boardId === id ? view : null;
    void moveCard(
      boardClient(),
      card.id,
      column,
      nextPosition(current?.cards ?? [], column),
      uuidv7(),
    )
      .then(putCard)
      .catch((cause: unknown) =>
        setActionError(cause instanceof Error ? cause.message : "The card could not be moved."),
      )
      .finally(() => setBusyId(null));
  };

  if (id === undefined) return null;
  if (id === null || !isBoardId(id)) return <NotFound />;

  const current = view?.boardId === id ? view : null;
  const loadError = error?.boardId === id ? error.message : null;
  const grouped = cardsByColumn(current?.cards ?? []);
  const openCard = current?.cards.find((card) => open?.boardId === id && card.id === open.cardId);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {current?.project.name ?? "Project board"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {current?.project.repoFullName ?? "factory-board"}. Each card owns one chat thread,
            branch and set of live checks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Live · read every 15 s</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCwIcon aria-hidden="true" /> Refresh
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/projects">All projects</Link>
          </Button>
        </div>
      </div>

      {loadError ? (
        <InlineStatus
          tone="error"
          role="alert"
          action={{ label: "Retry", onClick: () => void load() }}
        >
          {loadError}
        </InlineStatus>
      ) : null}
      {actionError ? (
        <InlineStatus tone="error" role="alert">
          {actionError}
        </InlineStatus>
      ) : null}
      {agents.error ? (
        <InlineStatus tone="warning" role="status">
          The agent list could not be read: {agents.error}
        </InlineStatus>
      ) : null}
      {!current && !loadError ? (
        <InlineStatus role="status">Loading the board…</InlineStatus>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {COLUMNS.map((column) => (
          <section
            key={column.id}
            aria-label={column.label}
            className="grid min-h-24 content-start gap-2 rounded-lg bg-muted/40 p-2"
          >
            <header className="flex items-center justify-between px-1 text-sm font-medium">
              <span>{column.label}</span>
              <span className="text-xs text-muted-foreground">{grouped[column.id].length}</span>
            </header>
            {grouped[column.id].map((card) => (
              <Card key={card.id ?? card.title} className="gap-2">
                <CardHeader className="flex items-start justify-between gap-2 pb-0">
                  <button
                    type="button"
                    className="min-w-0 text-left text-sm font-medium hover:underline"
                    disabled={!card.id}
                    onClick={() => card.id && setOpen({ boardId: id, cardId: card.id })}
                  >
                    {card.title ?? "Untitled card"}
                  </button>
                  <Badge variant="outline" className="max-w-24 truncate text-[10px]">
                    {card.agentId ?? "no agent"}
                  </Badge>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs">
                  <span className="break-all font-mono text-muted-foreground">
                    {card.branchName ?? "no branch"}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {cardPills(card).map((pill) => (
                      <Pill key={pill.key} pill={pill} />
                    ))}
                  </div>
                  <div className="grid gap-1">
                    <Label className="sr-only" htmlFor={`card-column-${card.id}`}>
                      Column of {card.title ?? "the card"}
                    </Label>
                    <NativeSelect
                      id={`card-column-${card.id}`}
                      size="sm"
                      value={card.column ?? "backlog"}
                      disabled={!card.id || busyId === card.id}
                      onChange={(event) => {
                        const next = event.target.value;
                        if (isBoardColumn(next)) onMove(card, next);
                      }}
                    >
                      {COLUMNS.map((option) => (
                        <NativeSelectOption key={option.id} value={option.id}>
                          {option.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        ))}
      </div>

      {openCard ? (
        <CardChat
          card={openCard}
          agents={agents.agents}
          busy={busyId === openCard.id}
          error={actionError}
          onPatch={onPatch}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </main>
  );
}
