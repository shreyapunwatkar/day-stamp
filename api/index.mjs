// Vercel entry: every /api/... request comes here (see vercel.json) and the same Express app answers it.
// The pages themselves (dist/) are served by Vercel directly.
import { app } from "../server/index.mjs";

export default app;
