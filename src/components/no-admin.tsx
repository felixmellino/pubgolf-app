import Link from "next/link";
import { Empty } from "./ui";

export function NoAdmin({ code }: { code: string }) {
  return (
    <Empty>
      Only the admin can open this.
      <Link href={`/e/${code}/scorecard`} className="mt-2 flex min-h-12 items-center justify-center font-semibold text-brand">
        Scorecard
      </Link>
    </Empty>
  );
}
