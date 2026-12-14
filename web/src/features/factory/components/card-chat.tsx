"use client";

import { XIcon } from "lucide-react";
import { InlineStatus } from "@/components/inline-status";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ChatShell } from "@/features/chat/components/chat-shell";
import { TOOL_PRESETS } from "@/features/tools/lib/presets";
import type { ApiAgent } from "@/lib/api/types";
import type { BoardCard } from "@/lib/board/sdk";

/**
 * The card's 1:1 chat, slid over the board (E5-T4). The thread id is the card's own: no card ever
 * opens another card's conversation (ADR 0073). The agent and tool preset are recorded on the card;
 * the chat itself keeps sending to the thread's own agent and tools, as it does on `/threads/<id>`.
 */
export function CardChat({
  card,
  agents,
  busy,
  error,
  onPatch,
  onClose,
}: {
  card: BoardCard;
  agents: readonly ApiAgent[];
  busy: boolean;
  error: string | null;
  onPatch: (
    card: BoardCard,
    patch: { agentId?: string | null; toolPreset?: string | null },
  ) => void;
  onClose: () => void;
}) {
  const agentId = card.agentId ?? "";
  const preset = card.toolPreset ?? "";
  const hasKnownPreset = TOOL_PRESETS.some((item) => item.label === preset);

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="flex h-dvh w-full gap-0 p-0 sm:max-w-none"
      >
        <SheetTitle className="sr-only">{card.title ?? "Feature card"} chat</SheetTitle>
        <SheetDescription className="sr-only">
          The isolated chat of this card. The agent and tool preset below are recorded on the card;
          the chat keeps the thread&apos;s own agent and tools.
        </SheetDescription>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 pr-16">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{card.title ?? "Feature card"}</p>
            <p className="truncate font-mono text-xs text-muted-foreground">
              {card.branchName ?? "no branch"}
            </p>
          </div>
          <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground" htmlFor="card-agent">
              Card agent
            </Label>
            <NativeSelect
              id="card-agent"
              size="sm"
              value={agentId}
              disabled={busy}
              onChange={(event) => onPatch(card, { agentId: event.target.value || null })}
            >
              <NativeSelectOption value="">Unset</NativeSelectOption>
              {agentId && !agents.some((agent) => agent.id === agentId) ? (
                <NativeSelectOption value={agentId}>{agentId}</NativeSelectOption>
              ) : null}
              {agents.map((agent) => (
                <NativeSelectOption key={agent.id} value={agent.id}>
                  {agent.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground" htmlFor="card-preset">
              Tool preset
            </Label>
            <NativeSelect
              id="card-preset"
              size="sm"
              value={preset}
              disabled={busy}
              onChange={(event) => onPatch(card, { toolPreset: event.target.value || null })}
            >
              <NativeSelectOption value="">No tools</NativeSelectOption>
              {preset && !hasKnownPreset ? (
                <NativeSelectOption value={preset}>{preset}</NativeSelectOption>
              ) : null}
              {TOOL_PRESETS.map((item) => (
                <NativeSelectOption key={item.id} value={item.label}>
                  {item.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {error ? (
            <div className="w-full">
              <InlineStatus tone="error" role="alert">
                {error}
              </InlineStatus>
            </div>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-hidden [&>div]:!h-full">
          {card.threadId ? (
            <ChatShell key={card.threadId} threadId={card.threadId} />
          ) : (
            <InlineStatus role="status">This card has no chat thread yet.</InlineStatus>
          )}
        </div>
        <SheetClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close chat"
            className="absolute top-3 right-3 z-[60]"
          >
            <XIcon />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
