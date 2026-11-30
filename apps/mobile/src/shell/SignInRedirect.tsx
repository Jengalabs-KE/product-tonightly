import { Redirect } from "expo-router";

/** tonightly://sign-in (sent when a session ended) opens the sign-in screen. */
export function SignInRedirect() {
  return <Redirect href="/welcome" />;
}
