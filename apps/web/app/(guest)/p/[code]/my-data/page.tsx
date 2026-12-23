import type { Metadata } from "next";
import { Message } from "../../../_components/guest/Message";
import { MyData, NotHere } from "../../../_components/guest/MyData";
import { guestDataApi } from "../../../_lib/guest/my-data";
import { readToken } from "../../../_lib/guest/session";

type Props = { params: Promise<{ code: string }> };

// Its own words: the plan's title and picture have no place in the preview of this page.
export const metadata: Metadata = { title: { absolute: "Your data on this plan · Plansy" }, description: "See and delete what Plansy keeps about you for a plan." };

/**
 * pfgdel: /p/<code>/my-data. A person who joined by the link, with no account, sees what Plansy keeps about
 * them for this plan and deletes it. The proof is this browser's own cookie; anyone else with the link sees
 * no plan data here. It works after the plan has ended too.
 */
export default async function GuestMyDataPage({ params }: Props) {
  const { code } = await params;
  const t = await readToken(code);
  if (t.state !== "token") return <NotHere code={code} />;
  const r = await guestDataApi.read(code, t.token);
  if (r.ok) return <MyData code={code} data={r.value} />;
  return r.reason === "bad_token" || r.reason === "gone" ? <NotHere code={code} /> : <Message kind="unavailable" code={code} />;
}
