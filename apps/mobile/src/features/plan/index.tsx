// Stubs from B12 (plan/05: every flow has a stub from day one). B14 owns this folder and
// replaces them with the real screens; the route files in app/ stay as they are.
import { StubScreen } from "@/src/shell/StubScreen";

export function PlansScreen() {
  return <StubScreen title="Your plans" owner="B14" />;
}

export function PlanScreen() {
  return <StubScreen title="Plan" owner="B14" back />;
}

export function PlanVoteScreen() {
  return <StubScreen title="Vote" owner="B14" back />;
}

export function PlanPitchScreen() {
  return <StubScreen title="Pitch a spot" owner="B14" back />;
}

export function PlanMembersScreen() {
  return <StubScreen title="Who's coming" owner="B14" back />;
}

export function PlanResultScreen() {
  return <StubScreen title="It's on" owner="B14" back />;
}

export function PlanBookingScreen() {
  return <StubScreen title="Booking" owner="B14" back />;
}

export function NewPlanScreen() {
  return <StubScreen title="New plan" owner="B14" back />;
}

