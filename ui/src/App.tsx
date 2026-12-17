import { BrowserRouter } from "react-router-dom";
import AppRoutes from "./routes";
import { AuthProvider } from "./shared/context/auth/AuthProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isServerUnreachable } from "./shared/stores/serverWakeStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A sleeping API can take a minute to boot, and the proxy in front of it
      // may answer 502–504 meanwhile. Keep retrying those for ~2 minutes
      // (delays 1, 2, 4, 8, 16, 30, 30, 30s); anything else keeps the default 3.
      retry: (failureCount, error) => failureCount < (isServerUnreachable(error) ? 8 : 3),
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
