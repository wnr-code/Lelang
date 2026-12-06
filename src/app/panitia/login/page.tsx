import { redirect } from "next/navigation";
import { PanitiaLoginForm } from "@/components/panitia-login-form";
import { isPanitia } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isPanitia()) redirect("/panitia");
  return <PanitiaLoginForm />;
}
