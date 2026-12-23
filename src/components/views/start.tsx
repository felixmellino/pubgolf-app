"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useEvent, useSnapshot } from "../event-provider";
import { Ceremony } from "./ceremony";

/** Where an event opens: the draw until everyone has a team or the first score is in, then the scorecard, awards at the end. */
export function StartView() {
  const { code } = useEvent();
  const { event, players, scores } = useSnapshot();
  const router = useRouter();
  const target = event.status === "finished" ? null : scores.length === 0 && players.some((p) => !p.team_id) ? "teams" : "scorecard";

  useEffect(() => {
    if (target) router.replace(`/e/${code}/${target}`);
  }, [target, code, router]);

  return target ? null : <Ceremony />;
}
