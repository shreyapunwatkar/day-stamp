import { AppProvider, useApp } from "./store";
import { Setup } from "./screens/Setup";
import { Generating } from "./screens/Generating";
import { PlanScreen } from "./screens/PlanScreen";
import { CheckIn } from "./screens/CheckIn";
import { Nearby } from "./screens/Nearby";
import { Welcome } from "./screens/Welcome";
import { Home } from "./screens/Home";
import { Profile } from "./screens/Profile";
import { Legal } from "./screens/Legal";
import { ChangeSheet } from "./screens/ChangeSheet";
import { CrashView, ErrorBoundary, FatalFallback, OfflineScreen } from "./components/StatusScreen";

function Screens() {
  const { screen, plan, sheet, toast, authReady, go } = useApp();
  if (!authReady) return <div className="bg" aria-hidden />;
  return (
    <>
      <div className="bg" aria-hidden />
      {/* A screen that fails to render shows "Something went wrong"; moving to another screen clears it. */}
      <ErrorBoundary resetKey={screen} fallback={(reset) => <CrashView onRetry={reset} />}>
        {screen === "welcome" && <Welcome />}
        {screen === "home" && <Home />}
        {screen === "profile" && <Profile />}
        {screen === "setup" && <Setup />}
        {screen === "generating" && <Generating />}
        {screen === "plan" && plan && <PlanScreen />}
        {screen === "checkin" && plan && <CheckIn />}
        {screen === "nearby" && plan && <Nearby />}
        {screen === "privacy" && <Legal which="privacy" />}
        {screen === "terms" && <Legal which="terms" />}
        {screen === "offline" && <OfflineScreen />}
        {sheet && screen === "plan" && (
          <ErrorBoundary resetKey="sheet" fallback={() => <CrashView onRetry={() => go("plan")} retryLabel="Back to the plan" />}>
            <ChangeSheet />
          </ErrorBoundary>
        )}
      </ErrorBoundary>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallback={() => <FatalFallback />}>
      <AppProvider>
        <Screens />
      </AppProvider>
    </ErrorBoundary>
  );
}
