import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WarehouseInventorySummaryResponse } from "@/types/api";
import { EmptyState } from "@/components/common/EmptyState";

interface WarehouseComparisonChartProps {
  data: WarehouseInventorySummaryResponse[];
}

export function WarehouseComparisonChart({ data }: WarehouseComparisonChartProps) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No warehouse inventory data"
        description="Add active warehouses and stock balances to compare warehouse capacity."
        className="py-10"
      />
    );
  }

  const chartData = data.map((item) => ({
    name: item.warehouse_code,
    fullName: item.warehouse_name,
    Available: item.total_available_quantity,
    Reserved: item.total_quantity_reserved,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="name"
            tick={{ fill: "#64748b", fontSize: 12 }}
            axisLine={{ stroke: "#e2e8f0" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#64748b", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "0.75rem",
              fontSize: "12px",
              boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
            }}
            labelFormatter={(_, payload) => {
              const first = payload?.[0]?.payload as { fullName?: string; name?: string } | undefined;
              return first?.fullName ? `${first.fullName} (${first.name})` : "";
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="Available" stackId="stock" fill="#4f46e5" radius={[0, 0, 0, 0]} />
          <Bar dataKey="Reserved" stackId="stock" fill="#f59e0b" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

