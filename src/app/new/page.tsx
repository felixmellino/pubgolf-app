import type { Metadata } from "next";
import { NewEventView } from "@/components/views/new-event";

export const metadata: Metadata = { title: "Neues Event" };

export default function NewEventPage() {
  return <NewEventView />;
}
