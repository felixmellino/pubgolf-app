import { redirect } from "next/navigation";

/** Old/QR join links: the event page itself asks "Wer bist du?". */
export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params;
  redirect(`/e/${encodeURIComponent(decodeURIComponent(code).toUpperCase())}`);
}
