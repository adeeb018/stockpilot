import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Unexpected rendering error",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
            <h1 className="mt-3 text-base font-semibold text-slate-900">
              Something went wrong
            </h1>
            <p className="mt-1 text-xs text-slate-600">{this.state.message}</p>
            <Button
              className="mt-4"
              onClick={() => window.location.reload()}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload application
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

