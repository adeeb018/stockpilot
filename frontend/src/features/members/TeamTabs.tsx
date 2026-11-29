import { NavLink } from "react-router-dom";
import { Mail, ShieldCheck, Users } from "lucide-react";
import { cn } from "@/utils/cn";

export function TeamTabs() {
  const tabs = [
    { to: "/members", label: "Members", icon: Users },
    { to: "/invitations", label: "Invitations", icon: Mail },
    { to: "/roles", label: "Roles & Permissions", icon: ShieldCheck },
  ];

  return (
    <div className="flex items-center gap-1 border-b border-slate-200">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              cn(
                "inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors -mb-px",
                isActive
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
              )
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {tab.label}
          </NavLink>
        );
      })}
    </div>
  );
}
