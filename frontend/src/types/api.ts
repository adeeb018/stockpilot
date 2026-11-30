/**
 * Exact TypeScript contracts aligned with StockPilot FastAPI Pydantic schemas.
 */

export type UUID = string;
export type DecimalValue = string | number;

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

export interface RegisterRequest {
  organization_name: string;
  organization_slug: string;
  full_name: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  id: UUID;
  email: string;
  full_name: string;
  organization_id: UUID;
  message: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  organization_id: UUID;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface TokenResponse {
  token_type: string;
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface UserResponse {
  id: UUID;
  email: string;
  full_name: string;
  organization_id: UUID;
  role: string;
  permissions: string[];
}

/* -------------------------------------------------------------------------- */
/* Organization Members                                                       */
/* -------------------------------------------------------------------------- */

export interface OrganizationMemberCreate {
  email: string;
  role_id: UUID;
}

export interface OrganizationMemberStatusUpdate {
  is_active: boolean;
}

export interface OrganizationMemberResponse {
  id: UUID;
  user_id: UUID;
  email: string;
  full_name: string;
  role_id: UUID;
  role_name: string;
  is_active: boolean;
}

export type OrganizationMemberListResponse = PaginatedResponse<OrganizationMemberResponse>;

/* -------------------------------------------------------------------------- */
/* Organization Roles & Permissions                                           */
/* -------------------------------------------------------------------------- */

export interface PermissionResponse {
  code: string;
  description: string | null;
}

export interface RoleCreate {
  name: string;
  description?: string | null;
  permission_codes: string[];
}

export interface RolePermissionsUpdate {
  permission_codes: string[];
}

export interface RoleResponse {
  id: UUID;
  name: string;
  description: string | null;
  permission_codes: string[];
}

export interface RoleListResponse {
  items: RoleResponse[];
  total: number;
}

/* -------------------------------------------------------------------------- */
/* Organization Invitations                                                   */
/* -------------------------------------------------------------------------- */

export interface InvitationCreate {
  email: string;
  role_id: UUID;
}

export interface InvitationAccept {
  token: string;
  full_name: string;
  password: string;
}

export interface InvitationResponse {
  id: UUID;
  email: string;
  role_name: string;
  expires_at: string;
}

export interface InvitationAcceptResponse {
  message: string;
  email: string;
  organization_id: UUID;
}

export interface InvitationActionResponse {
  id: UUID;
  email: string;
  message: string;
}

/* -------------------------------------------------------------------------- */
/* Pagination                                                                 */
/* -------------------------------------------------------------------------- */

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/* -------------------------------------------------------------------------- */
/* Products                                                                   */
/* -------------------------------------------------------------------------- */

export interface ProductCreate {
  sku: string;
  name: string;
  description?: string | null;
  category_id?: UUID | null;
  unit_price: number | string;
}

export interface ProductUpdate {
  name?: string | null;
  description?: string | null;
  unit_price?: number | string | null;
  is_active?: boolean | null;
}

export interface ProductResponse {
  id: UUID;
  organization_id: UUID;
  sku: string;
  name: string;
  description: string | null;
  category_id: UUID | null;
  unit_price: DecimalValue;
  is_active: boolean;
}

/* -------------------------------------------------------------------------- */
/* Warehouses                                                                 */
/* -------------------------------------------------------------------------- */

export interface WarehouseCreate {
  name: string;
  code: string;
  address?: string | null;
}

export interface WarehouseUpdate {
  name?: string;
  address?: string | null;
  is_active?: boolean;
}

export interface WarehouseResponse {
  id: UUID;
  organization_id: UUID;
  name: string;
  code: string;
  address: string | null;
  is_active: boolean;
}

/* -------------------------------------------------------------------------- */
/* Inventory & Movements & Transfers                                          */
/* -------------------------------------------------------------------------- */

export type MovementType =
  | "RECEIPT"
  | "ADJUSTMENT"
  | "FULFILLMENT"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "REVERSAL"
  | string;

export interface InventoryAdjustmentCreate {
  product_id: UUID;
  warehouse_id: UUID;
  quantity_delta: number;
}

export interface InventoryBalanceResponse {
  id: UUID;
  organization_id: UUID;
  product_id: UUID;
  warehouse_id: UUID;
  quantity_on_hand: number;
  quantity_reserved: number;
}

export interface InventoryMovementResponse {
  id: UUID;
  organization_id: UUID;
  product_id: UUID;
  warehouse_id: UUID;
  movement_type: MovementType;
  quantity_delta: number;
  reference_type: string | null;
  reference_id: UUID | null;
  created_by: UUID | null;
  created_at: string;
}

export interface InventoryAdjustmentResponse {
  balance: InventoryBalanceResponse;
  movement: InventoryMovementResponse;
}

export interface InventoryTransferCreate {
  product_id: UUID;
  source_warehouse_id: UUID;
  destination_warehouse_id: UUID;
  quantity: number;
}

export interface InventoryTransferResponse {
  transfer_id: UUID;
  organization_id: UUID;
  product_id: UUID;
  source_warehouse_id: UUID;
  destination_warehouse_id: UUID;
  quantity: number;
  source_movement_id: UUID;
  destination_movement_id: UUID;
}

/* -------------------------------------------------------------------------- */
/* Inventory Analytics                                                        */
/* -------------------------------------------------------------------------- */

export interface LowStockItemResponse {
  product_id: UUID;
  sku: string;
  product_name: string;
  warehouse_id: UUID;
  warehouse_code: string;
  warehouse_name: string;
  quantity_on_hand: number;
  quantity_reserved: number;
  available_quantity: number;
  threshold: number;
}

export interface InventoryValuationResponse {
  total_products: number;
  total_warehouses: number;
  total_quantity_on_hand: number;
  total_quantity_reserved: number;
  total_available_quantity: number;
  total_on_hand_value: DecimalValue;
  total_available_value: DecimalValue;
}

export interface WarehouseInventorySummaryResponse {
  warehouse_id: UUID;
  warehouse_code: string;
  warehouse_name: string;
  product_count: number;
  total_quantity_on_hand: number;
  total_quantity_reserved: number;
  total_available_quantity: number;
}

export interface MovementTypeSummaryResponse {
  movement_type: MovementType;
  movement_count: number;
  quantity_in: number;
  quantity_out: number;
  net_quantity_delta: number;
}

export interface InventoryMovementSummaryResponse {
  total_movements: number;
  movement_types: MovementTypeSummaryResponse[];
}

export interface ProductWarehouseStockResponse {
  warehouse_id: UUID;
  warehouse_code: string;
  warehouse_name: string;
  quantity_on_hand: number;
  quantity_reserved: number;
  available_quantity: number;
}

export interface ProductStockReportResponse {
  product_id: UUID;
  sku: string;
  product_name: string;
  unit_price: DecimalValue;
  total_quantity_on_hand: number;
  total_quantity_reserved: number;
  total_available_quantity: number;
  warehouses: ProductWarehouseStockResponse[];
}

/* -------------------------------------------------------------------------- */
/* Orders & Reservations                                                      */
/* -------------------------------------------------------------------------- */

export type OrderStatus = "DRAFT" | "CONFIRMED" | "FULFILLED" | "CANCELLED" | string;
export type ReservationStatus = "ACTIVE" | "RELEASED" | "FULFILLED" | "EXPIRED";

export interface OrderItemCreate {
  product_id: UUID;
  quantity: number;
}

export interface OrderCreate {
  order_number: string;
  items: OrderItemCreate[];
}

export interface OrderItemResponse {
  id: UUID;
  product_id: UUID;
  quantity: number;
  unit_price: DecimalValue;
  line_total: DecimalValue;
}

export interface OrderResponse {
  id: UUID;
  organization_id: UUID;
  order_number: string;
  status: OrderStatus;
  total_amount: DecimalValue;
  created_by: UUID | null;
  items: OrderItemResponse[];
}

export interface OrderListItemResponse {
  id: UUID;
  order_number: string;
  status: OrderStatus;
  total_amount: DecimalValue;
  created_at: string;
}

export type OrderListResponse = PaginatedResponse<OrderListItemResponse>;

export interface OrderFulfillmentResponse {
  id: UUID;
  order_number: string;
  status: OrderStatus;
  total_amount: DecimalValue;
  created_at: string;
  updated_at: string;
}

export interface ReservationCreate {
  order_id: UUID;
  product_id: UUID;
  warehouse_id: UUID;
  quantity: number;
}

export interface ReservationResponse {
  id: UUID;
  organization_id: UUID;
  order_id: UUID;
  product_id: UUID;
  warehouse_id: UUID;
  quantity: number;
  status: ReservationStatus;
  expires_at: string | null;
}

/* -------------------------------------------------------------------------- */
/* Health                                                                     */
/* -------------------------------------------------------------------------- */

export interface HealthResponse {
  status: string;
  database?: string;
}

/* -------------------------------------------------------------------------- */
/* AI Assistant & Conversations                                               */
/* -------------------------------------------------------------------------- */

export interface ConversationCreate {
  title?: string | null;
}

export interface ConversationResponse {
  id: UUID;
  title: string | null;
  summary: string | null;
  created_at: string;
  updated_at: string;
}

export type ConversationListResponse = PaginatedResponse<ConversationResponse>;

export interface MessageCreate {
  content: string;
}

export interface MessageResponse {
  id: UUID;
  conversation_id: UUID;
  role: "user" | "assistant" | "tool";
  content: string;
  message_metadata: Record<string, unknown>;
  created_at: string;
}

export type MessageListResponse = PaginatedResponse<MessageResponse>;

export interface ChatRequest {
  content: string;
}

export interface LowStockToolData {
  tool?: string;
  status?: string;
  message?: string;
  threshold?: number;
  count?: number;
  items?: LowStockItemResponse[];
}

export interface ChatResponse {
  conversation_id: UUID;
  answer: string;
  intent: string | null;
  execution_status: string;
  data: (LowStockToolData & Record<string, unknown>) | null;
}

