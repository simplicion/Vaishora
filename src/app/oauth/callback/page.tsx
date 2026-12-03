import { redirect } from "next/navigation";

export const metadata = { title: "Signing in", robots: { index: false } };

export default function OAuthCallback() {
  redirect("/account");
}
