// Route /: redirects to /roster.
import { redirect } from "next/navigation";
export default function Home() {
  redirect("/roster");
}
