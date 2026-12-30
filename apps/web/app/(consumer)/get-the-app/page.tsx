import type { Metadata } from "next";
import { AppIcon, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";

export const metadata: Metadata = { title: "About the app", description: "Plansy for iPhone and Android opens with the beta. Everything else works on the web today.", alternates: { canonical: "/get-the-app" } };

export default function GetTheAppPage() {
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }}>
      <AppIcon size={72} />
      <Text variant="title-1" as="h1">Plansy for your phone</Text>
      <Text variant="body-lg" color="text-2" as="p">The app will add what the web can&apos;t do well: voice Asks, swiping through a plan, takes with photos and reminders on the night.</Text>
      <Notice tone="dusk">The iPhone and Android apps open with the beta. Everything else works here on the web today, and your plans come with you when you install.</Notice>
      <div id="takes" className="c-panel-flat">
        <Text variant="title-3" as="h2">Writing a take</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>You can write a Take (a short review) on the web or in the app. The app can also mark visits we can check as verified.</Text>
        <ButtonLink href="/takes/new" variant="secondary" size="sm">Write a Take on the web</ButtonLink>
      </div>
      <ButtonLink href="/plans/new" icon="users-three">Start a plan on the web</ButtonLink>
    </div>
  );
}
