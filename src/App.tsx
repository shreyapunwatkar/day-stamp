import { AppProvider, useApp } from "./store";
import { Setup } from "./screens/Setup";
import { Generating } from "./screens/Generating";
import { PlanScreen } from "./screens/PlanScreen";
import { CheckIn } from "./screens/CheckIn";
import { Nearby } from "./screens/Nearby";
import { SignIn } from "./screens/SignIn";
import { ChangeSheet } from "./screens/ChangeSheet";

function Screens() {
  const { screen, plan, sheet, toast } = useApp();
  return (
    <>
      <div className="bg" aria-hidden />
      {screen === "setup" && <Setup />}
      {screen === "generating" && <Generating />}
      {screen === "plan" && plan && <PlanScreen />}
      {screen === "checkin" && plan && <CheckIn />}
      {screen === "nearby" && plan && <Nearby />}
      {screen === "signin" && <SignIn />}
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
