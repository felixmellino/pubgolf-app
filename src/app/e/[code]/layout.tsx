import { EventProvider } from "@/components/event-provider";
import { EventShell } from "@/components/event-shell";
import { ToastProvider } from "@/components/ui";

export default async function EventLayout({ children, params }: LayoutProps<"/e/[code]">) {
  const { code } = await params;
  const joinCode = decodeURIComponent(code).toUpperCase();
  return (
    <ToastProvider>
      <EventProvider code={joinCode}>
        <EventShell>{children}</EventShell>
      </EventProvider>
    </ToastProvider>
  );
}
