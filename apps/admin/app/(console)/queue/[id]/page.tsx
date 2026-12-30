import { notFound } from "next/navigation";
import { QueueBench } from "@/src/components/QueueBench.tsx";
import { queueItem, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { parseEvidence } from "@/src/lib/queue.ts";
import { brandWords } from "@/src/lib/brandWords.ts";

export const metadata = { title: "Queue item" };

export default async function QueueItemPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("queue");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await queueItem(staff, id);
  if (!data) notFound();
  const { item } = data;
  // Only ops and founder may read other people's names; a curator is told it is someone else's.
  const taker = item.assigned_to && item.assigned_to !== staff.userId ? ((await staffNames(staff))[item.assigned_to] ?? "someone else") : null;
  return (
    <QueueBench
      key={item.id}
      myId={staff.userId}
      nextId={data.nextId}
      prevId={data.prevId}
      position={data.position}
      total={data.total}
      item={{
        id: item.id,
        kind: item.kind,
        state: item.state,
        decision: item.decision,
        decided_at: item.decided_at,
        fields: (item.fields ?? {}) as Record<string, unknown>,
        evidence: parseEvidence(item.evidence),
        reason_codes: item.reason_codes,
        urgent: item.urgent,
        due_by: item.due_by,
        starts_at: item.starts_at,
        confidence: item.confidence,
        confidence_parts: item.confidence_parts as Record<string, unknown> | null,
        match_id: item.match_id,
        match_score: item.match_score,
        match: data.match,
        assigned_to: item.assigned_to,
        taker,
        taken_at: item.taken_at,
        fetched_at: item.fetched_at,
        source: {
          name: item.source_name && brandWords(item.source_name),
          type: item.source_type,
          url: item.source_url,
          risk_tier: item.source_risk_tier,
          reliability: item.source_reliability,
          human_only: item.source_human_only,
          stopped: item.source_stopped,
        },
        stats: data.stats,
      }}
    />
  );
}
