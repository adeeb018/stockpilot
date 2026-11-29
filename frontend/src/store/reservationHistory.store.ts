import { create } from "zustand";
import type { ReservationResponse } from "@/types/api";

const STORAGE_KEY = "stockpilot.session_reservations";

function loadReservations(): ReservationResponse[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistReservations(items: ReservationResponse[]): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

interface ReservationHistoryState {
  items: ReservationResponse[];
  upsertReservation: (reservation: ReservationResponse) => void;
  clearForOrg: (organizationId: string) => void;
}

/**
 * Tracks reservations created or released during the current browser session.
 * Required because the backend does not expose a GET /inventory/reservations list endpoint.
 */
export const useReservationHistoryStore = create<ReservationHistoryState>((set, get) => ({
  items: loadReservations(),
  upsertReservation: (reservation) => {
    const filtered = get().items.filter((item) => item.id !== reservation.id);
    const next = [reservation, ...filtered];
    persistReservations(next);
    set({ items: next });
  },
  clearForOrg: (organizationId) => {
    const next = get().items.filter((item) => item.organization_id !== organizationId);
    persistReservations(next);
    set({ items: next });
  },
}));

