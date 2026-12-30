import WorkerWorkspace from "../worker-workspace";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, SESSION_COOKIE } from "../../lib/worker-auth";

export default async function Page() {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/worker/login");
  return <WorkerWorkspace username={session.username} role={session.role} />;
}
