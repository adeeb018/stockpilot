import { create } from "zustand";
import type { InvitationResponse } from "@/types/api";

const STORAGE_KEY = "stockpilot.session_invitations";

export interface SessionInvitationItem extends InvitationResponse {
  organization_id: string;
  status: "PENDING" | "REVOKED";
}

function loadInvitations(): SessionInvitationItem[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistInvitations(items: SessionInvitationItem[]): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

interface InvitationHistoryState {
  items: SessionInvitationItem[];
  upsertInvitation: (item: SessionInvitationItem) => void;
  markRevoked: (invitationId: string) => void;
}

/**
 * Tracks invitations sent or managed during the current browser session.
 * Required because the backend does not expose a GET /organizations/members/invitations endpoint.
 */
export const useInvitationHistoryStore = create<InvitationHistoryState>((set, get) => ({
  items: loadInvitations(),

  upsertInvitation: (item) => {
    const filtered = get().items.filter((existing) => existing.id !== item.id);
    const next = [item, ...filtered];
    persistInvitations(next);
    set({ items: next });
  },

  markRevoked: (invitationId) => {
    const next = get().items.map((item) =>
      item.id === invitationId ? { ...item, status: "REVOKED" as const } : item,
    );
    persistInvitations(next);
    set({ items: next });
  },
}));
