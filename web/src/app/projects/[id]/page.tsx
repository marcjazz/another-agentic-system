import type { Metadata } from "next";
import { ProjectRoute } from "@/features/factory/components/project-route";
import { SignInGate } from "@/features/session/components/sign-in-screen";

export const metadata: Metadata = { title: "Project board", robots: { index: false } };

/**
 * Every project board is this one exported page, `/projects/_` (ADR 0047, E5-T4): the static server
 * answers it for any `/projects/<id>` and the page reads the id from the address. The factory's
 * signed-in layout and gate are the same as `/projects`; the cards and their chats are read in the
 * browser, so the export holds no project data.
 */
export function generateStaticParams() {
  return [{ id: "_" }];
}
export const dynamicParams = false;

export default function ProjectPage() {
  return (
    <SignInGate>
      <ProjectRoute />
    </SignInGate>
  );
}
