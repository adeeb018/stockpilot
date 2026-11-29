import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { ToastViewport } from "@/components/ui/toast";
import { useAuthBootstrap } from "@/hooks/useAuthBootstrap";
import { AppRouter } from "@/routes/AppRouter";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppRoot() {
  useAuthBootstrap();
  return (
    <>
      <AppRouter />
      <ToastViewport />
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AppRoot />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;

