export const queryKeys = {
  auth: {
    me: ["auth", "me"] as const,
    health: ["auth", "health"] as const,
  },
  organizations: {
    all: ["organizations"] as const,
    members: (params: Record<string, unknown>) => ["organizations", "members", params] as const,
    member: (id: string) => ["organizations", "member", id] as const,
    roles: ["organizations", "roles"] as const,
    role: (id: string) => ["organizations", "role", id] as const,
    permissions: ["organizations", "permissions"] as const,
  },
  products: {
    all: ["products"] as const,
    list: (params: Record<string, unknown>) => ["products", "list", params] as const,
    detail: (id: string) => ["products", "detail", id] as const,
  },
  warehouses: {
    all: ["warehouses"] as const,
    list: (params: Record<string, unknown>) => ["warehouses", "list", params] as const,
    detail: (id: string) => ["warehouses", "detail", id] as const,
  },
  inventory: {
    all: ["inventory"] as const,
    balances: (params: Record<string, unknown>) => ["inventory", "balances", params] as const,
    movements: (params: Record<string, unknown>) => ["inventory", "movements", params] as const,
  },
  orders: {
    all: ["orders"] as const,
    list: (params: Record<string, unknown>) => ["orders", "list", params] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
  },
  analytics: {
    all: ["analytics"] as const,
    valuation: ["analytics", "valuation"] as const,
    lowStock: (params: Record<string, unknown>) => ["analytics", "low-stock", params] as const,
    warehouses: ["analytics", "warehouses"] as const,
    movements: ["analytics", "movements"] as const,
    productStock: (id: string) => ["analytics", "product-stock", id] as const,
  },
  ai: {
    all: ["ai"] as const,
    conversations: (params: Record<string, unknown>) => ["ai", "conversations", params] as const,
    conversation: (id: string) => ["ai", "conversation", id] as const,
    messages: (id: string, params: Record<string, unknown>) =>
      ["ai", "messages", id, params] as const,
  },
};

