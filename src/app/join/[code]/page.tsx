import type { Metadata } from "next";
import { JoinView } from "@/components/views/join";

export const metadata: Metadata = { title: "Beitreten" };

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params;
  return <JoinView code={decodeURIComponent(code).toUpperCase()} />;
}
