import { AppProvider, useApp } from "./store";
import { Setup } from "./screens/Setup";
import { Generating } from "./screens/Generating";
import { PlanScreen } from "./screens/PlanScreen";
import { CheckIn } from "./screens/CheckIn";
import { Nearby } from "./screens/Nearby";
import { Welcome } from "./screens/Welcome";
import { Home } from "./screens/Home";
import { Profile } from "./screens/Profile";
import { ChangeSheet } from "./screens/ChangeSheet";

function Screens() {
  const { screen, plan, sheet, toast, authReady } = useApp();
  if (!authReady) return <div className="bg" aria-hidden />;
  return (
    <>
      <div className="bg" aria-hidden />
      {screen === "welcome" && <Welcome />}
      {screen === "home" && <Home />}
      {screen === "profile" && <Profile />}
      {screen === "setup" && <Setup />}
      {screen === "generating" && <Generating />}
      {screen === "plan" && plan && <PlanScreen />}
      {screen === "checkin" && plan && <CheckIn />}
      {screen === "nearby" && plan && <Nearby />}
      {sheet && screen === "plan" && <ChangeSheet />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Screens />
    </AppProvider>
  );
}
