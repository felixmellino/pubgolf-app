// Row types mirroring supabase/migrations. Keep in sync with the schema.

export type EventMode = "teams" | "solo" | "both";
export type EventStatus = "setup" | "live" | "finished";

export interface EventRow {
  id: string;
  name: string;
  event_date: string;
  join_code: string;
  mode: EventMode;
  status: EventStatus;
  allow_self_join: boolean;
  current_bar_id: string | null;
  rules_text: string;
  hints_text: string;
  emergency_number: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface TeamRow {
  id: string;
  event_id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface PlayerRow {
  id: string;
  event_id: string;
  team_id: string | null;
  name: string;
  emoji: string;
  /** Set once a device has picked this character (see player_claims). */
  claimed_at: string | null;
  /** > 0 when the admin uploaded a photo; part of the photo URL for cache busting. */
  photo_version: number;
  created_at: string;
}

export interface BarRow {
  id: string;
  event_id: string;
  position: number;
  name: string;
  address: string;
  maps_url: string;
  par: number;
  drink: string;
  note: string;
  /** From the map search; null if the bar was entered by hand. */
  lat: number | null;
  lng: number | null;
  created_at: string;
}

export interface ScoreRow {
  id: string;
  event_id: string;
  bar_id: string;
  player_id: string;
  strokes: number;
  updated_at: string;
}

export interface PenaltyTypeRow {
  id: string;
  event_id: string;
  name: string;
  strokes: number;
  description: string;
  sort_order: number;
  created_at: string;
}

export interface PenaltyLogRow {
  id: string;
  event_id: string;
  penalty_type_id: string | null;
  player_id: string | null;
  team_id: string | null;
  bar_id: string | null;
  label: string;
  strokes: number;
  note: string;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  event_id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  created_at: string;
}

export interface EventSnapshot {
  event: EventRow;
  teams: TeamRow[];
  players: PlayerRow[];
  bars: BarRow[];
  scores: ScoreRow[];
  penaltyTypes: PenaltyTypeRow[];
  penaltyLog: PenaltyLogRow[];
}
