/**
 * Me with its pushed pages, as the app's stack shows them: a push to one of your lists draws that page over Me (which
 * stays mounted underneath), and Back takes it away again.
 */
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import type { Mock } from "vitest";
import { MineScreen } from "..";
import type { MineList } from "../nav";
import { MeProfile } from "../Profile";

export function MeStack() {
  const router = useRouter();
  const [list, setList] = useState<MineList | null>(null);
  useEffect(() => {
    const push = router.push as unknown as Mock;
    const back = router.back as unknown as Mock;
    push.mockImplementation((href: string) => {
      const found = /^\/seen\?view=mine&list=(takes|spots|lists)$/.exec(href);
      if (found) setList(found[1] as MineList);
    });
    back.mockImplementation(() => setList(null));
    return () => {
      push.mockReset();
      back.mockReset();
    };
  }, [router]);
  return (
    <>
      <MeProfile />
      {list ? <MineScreen params={{ list }} /> : null}
    </>
  );
}
