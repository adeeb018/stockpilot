import { apiClient } from "./axios";
import type {
  InvitationAccept,
  InvitationAcceptResponse,
  InvitationActionResponse,
  InvitationCreate,
  InvitationResponse,
  OrganizationMemberCreate,
  OrganizationMemberListResponse,
  OrganizationMemberResponse,
  OrganizationMemberStatusUpdate,
  PermissionResponse,
  RoleCreate,
  RoleListResponse,
  RolePermissionsUpdate,
  RoleResponse,
} from "@/types/api";

export interface MemberListParams {
  limit?: number;
  offset?: number;
}

export const organizationsApi = {
  listMembers: async (
    params: MemberListParams = {},
  ): Promise<OrganizationMemberListResponse> => {
    const { data } = await apiClient.get<OrganizationMemberListResponse>(
      "/organizations/members",
      {
        params: {
          limit: params.limit ?? 20,
          offset: params.offset ?? 0,
        },
      },
    );
    return data;
  },

  getMember: async (memberId: string): Promise<OrganizationMemberResponse> => {
    const { data } = await apiClient.get<OrganizationMemberResponse>(
      `/organizations/members/${memberId}`,
    );
    return data;
  },

  addMember: async (
    payload: OrganizationMemberCreate,
  ): Promise<OrganizationMemberResponse> => {
    const { data } = await apiClient.post<OrganizationMemberResponse>(
      "/organizations/members",
      payload,
    );
    return data;
  },

  updateMemberStatus: async (
    memberId: string,
    payload: OrganizationMemberStatusUpdate,
  ): Promise<OrganizationMemberResponse> => {
    const { data } = await apiClient.patch<OrganizationMemberResponse>(
      `/organizations/members/${memberId}/status`,
      payload,
    );
    return data;
  },

  listRoles: async (): Promise<RoleListResponse> => {
    const { data } = await apiClient.get<RoleListResponse>("/organizations/roles");
    return data;
  },

  getRole: async (roleId: string): Promise<RoleResponse> => {
    const { data } = await apiClient.get<RoleResponse>(`/organizations/roles/${roleId}`);
    return data;
  },

  listPermissions: async (): Promise<PermissionResponse[]> => {
    const { data } = await apiClient.get<PermissionResponse[]>("/organizations/permissions");
    return data;
  },

  createRole: async (payload: RoleCreate): Promise<RoleResponse> => {
    const { data } = await apiClient.post<RoleResponse>("/organizations/roles", payload);
    return data;
  },

  updateRolePermissions: async (
    roleId: string,
    payload: RolePermissionsUpdate,
  ): Promise<RoleResponse> => {
    const { data } = await apiClient.put<RoleResponse>(
      `/organizations/roles/${roleId}/permissions`,
      payload,
    );
    return data;
  },

  createInvitation: async (payload: InvitationCreate): Promise<InvitationResponse> => {
    const { data } = await apiClient.post<InvitationResponse>(
      "/organizations/members/invitations",
      payload,
    );
    return data;
  },

  resendInvitation: async (invitationId: string): Promise<InvitationActionResponse> => {
    const { data } = await apiClient.post<InvitationActionResponse>(
      `/organizations/members/invitations/${invitationId}/resend`,
    );
    return data;
  },

  revokeInvitation: async (invitationId: string): Promise<InvitationActionResponse> => {
    const { data } = await apiClient.post<InvitationActionResponse>(
      `/organizations/members/invitations/${invitationId}/revoke`,
    );
    return data;
  },

  acceptInvitation: async (
    payload: InvitationAccept,
  ): Promise<InvitationAcceptResponse> => {
    const { data } = await apiClient.post<InvitationAcceptResponse>(
      "/organizations/invitations/accept",
      payload,
    );
    return data;
  },
};
