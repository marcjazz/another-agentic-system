import { afterEach, describe, expect, it, vi } from "vitest";
import type { FactoryBoardSdkClient } from "@/lib/board/sdk";
import { setRuntimeConfig } from "@/lib/runtime-config";
import { boardClient, isBoardId, kickoff, moveCard, patchCard, projectBoard } from "./board";
import { type KickoffAnswers, seedMessage } from "./gate";

const answers: KickoffAnswers = {
  name: "Shop",
  slug: "shop-android",
  repoFullName: "vymalo/shop-android",
  defaultBranch: "main",
  androidPackageName: "com.example.shop",
  iosBundleId: "com.example.shop",
  playAppCreated: true,
  ascAppCreated: true,
  signingReady: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
  setRuntimeConfig(undefined);
});

describe("the kickoff board calls", () => {
  it("writes the project, the passed pre-flight and the card with one idempotency key", async () => {
    const createProject = vi.fn().mockResolvedValue({ id: "p-1" });
    const upsertStorePreflight = vi.fn().mockResolvedValue({ id: "s-1", projectId: "p-1" });
    const createCard = vi.fn().mockResolvedValue({ id: "c-1", threadId: "t-1" });
    const client = {
      procedures: { createProject, upsertStorePreflight, createCard },
    } as unknown as FactoryBoardSdkClient;

    const result = await kickoff(client, answers, "key-1");

    expect(result.project).toEqual({ id: "p-1" });
    expect(createProject).toHaveBeenCalledWith(
      {
        args: {
          name: "Shop",
          slug: "shop-android",
          repoFullName: "vymalo/shop-android",
          defaultBranch: "main",
          deployUrl: null,
        },
      },
      { headers: { "Idempotency-Key": "key-1" }, signal: undefined },
    );
    expect(upsertStorePreflight).toHaveBeenCalledWith(
      {
        args: {
          projectId: "p-1",
          androidPackageName: "com.example.shop",
          iosBundleId: "com.example.shop",
          playAppCreated: true,
          ascAppCreated: true,
          signingReady: true,
        },
      },
      { headers: { "Idempotency-Key": "key-1" }, signal: undefined },
    );
    expect(createCard).toHaveBeenCalledWith(
      {
        args: {
          projectId: "p-1",
          title: "Bootstrap Shop",
          description: seedMessage(answers),
          agentId: "adam-architect",
          branchName: "feat/shop-android-bootstrap",
          toolPreset: null,
          column: "backlog",
          position: 0,
        },
      },
      { headers: { "Idempotency-Key": "key-1" }, signal: undefined },
    );
  });

  it("refuses to write anything while the store gate is open", async () => {
    const createProject = vi.fn();
    const client = { procedures: { createProject } } as unknown as FactoryBoardSdkClient;
    await expect(kickoff(client, { ...answers, playAppCreated: false }, "key-2")).rejects.toThrow(
      "Store Pre-flight Gate",
    );
    expect(createProject).not.toHaveBeenCalled();
  });
});

const PROJECT_ID = "0199c0de-0000-7000-8000-000000000001";
const CARD_ID = "0199c0de-0000-7000-8000-000000000002";

describe("the board of one project", () => {
  it("reads the project and only its cards", async () => {
    const get = vi.fn().mockResolvedValue({ id: PROJECT_ID, name: "Shop" });
    const list = vi.fn().mockResolvedValue([
      { id: CARD_ID, projectId: PROJECT_ID },
      { id: "other", projectId: "0199c0de-0000-7000-8000-000000000009" },
    ]);
    const client = {
      projects: { get },
      boardCards: { list },
    } as unknown as FactoryBoardSdkClient;

    expect(await projectBoard(client, PROJECT_ID)).toEqual({
      project: { id: PROJECT_ID, name: "Shop" },
      cards: [{ id: CARD_ID, projectId: PROJECT_ID }],
    });
    expect(get).toHaveBeenCalledWith(PROJECT_ID, { signal: undefined });
    expect(list).toHaveBeenCalledWith({ signal: undefined });
  });

  it("refuses an id that is not a board id before writing", async () => {
    const updateCard = vi.fn();
    const move = vi.fn();
    const client = {
      procedures: { updateCard, moveCard: move },
    } as unknown as FactoryBoardSdkClient;
    await expect(patchCard(client, "not-an-id", { agentId: "coder" }, "key")).rejects.toThrow(
      "not a board id",
    );
    await expect(moveCard(client, "not-an-id", "ready", 0, "key")).rejects.toThrow(
      "not a board id",
    );
    expect(updateCard).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
    expect(isBoardId(PROJECT_ID)).toBe(true);
    expect(isBoardId("../projects")).toBe(false);
  });

  it("writes a selection and a move with a replay-safe key", async () => {
    const updateCard = vi.fn().mockResolvedValue({ id: CARD_ID, agentId: "coder" });
    const move = vi.fn().mockResolvedValue({ id: CARD_ID, column: "in_review" });
    const client = {
      procedures: { updateCard, moveCard: move },
    } as unknown as FactoryBoardSdkClient;

    await patchCard(client, CARD_ID, { agentId: "coder", toolPreset: null }, "key-3");
    await moveCard(client, CARD_ID, "in_review", 2, "key-4");

    expect(updateCard).toHaveBeenCalledWith(
      { args: { id: CARD_ID, agentId: "coder", toolPreset: null } },
      { headers: { "Idempotency-Key": "key-3" }, signal: undefined },
    );
    expect(move).toHaveBeenCalledWith(
      { args: { id: CARD_ID, column: "in_review", position: 2 } },
      { headers: { "Idempotency-Key": "key-4" }, signal: undefined },
    );
  });
});

describe("the board client", () => {
  it("talks to /board on this origin by default and to / on a separate one", () => {
    vi.stubGlobal("window", { location: { origin: "https://web.example" } });
    expect(boardClient().runtime.basePath).toBe("/board");
    expect(boardClient().runtime.origin).toBe("https://web.example");

    setRuntimeConfig({ boardOrigin: "https://board.example" });
    expect(boardClient().runtime.basePath).toBe("");
    expect(boardClient().runtime.origin).toBe("https://board.example");
  });
});
