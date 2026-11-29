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
import type { MovementTypeSummaryResponse } from "@/types/api";
import { EmptyState } from "@/components/common/EmptyState";

interface MovementSummaryChartProps {
  data: MovementTypeSummaryResponse[];
}

export function MovementSummaryChart({ data }: MovementSummaryChartProps) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No stock movements recorded"
        description="Movements appear here after stock adjustments, transfers, or order fulfillments."
        className="py-10"
      />
    );
  }

  const chartData = data.map((row) => ({
    type: row.movement_type.replaceAll("_", " "),
    "Qty In": row.quantity_in,
    "Qty Out": row.quantity_out,
    count: row.movement_count,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="type"
            tick={{ fill: "#64748b", fontSize: 11 }}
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
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="Qty In" fill="#10b981" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Qty Out" fill="#f43f5e" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

