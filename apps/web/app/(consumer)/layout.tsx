// Consumer web shell (B18): top bar, main, footer and the phone tab bar.
import "@/src/consumer/consumer.css";
import { AskForm } from "@/src/consumer/components/AskForm";
import { BottomTabs, Footer, TopBar } from "@/src/consumer/components/Nav";
import { TillyShortcut } from "@/src/consumer/components/TillyShortcut";
import { FeedbackGate } from "@/src/consumer/feedback/FeedbackGate";
import { SessionProvider } from "@/src/consumer/session/SessionProvider";
import { SignInOver } from "@/src/consumer/session/SignInOver";
import { TermsLater } from "@/src/consumer/session/TermsLater";
import { Under18 } from "@/src/consumer/session/Under18";
import { ViewingAsStrip } from "@/src/consumer/viewas/ViewingAsStrip";

export default function ConsumerLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <SignInOver />
      <TermsLater />
      <Under18 />
      <TillyShortcut />
      <div className="c-page">
        <a href="#main" className="c-skip">Skip to content</a>
        <ViewingAsStrip />
        <TopBar ask={<AskForm id="top-ask" />} />
        <main id="main" className="c-main">{children}</main>
        <Footer />
        <BottomTabs />
        <FeedbackGate />
      </div>
    </SessionProvider>
  );
}
