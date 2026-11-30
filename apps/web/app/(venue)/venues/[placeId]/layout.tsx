import { VenueArea } from "../../_components/VenueArea";

type Props = { params: Promise<{ placeId: string }>; children: React.ReactNode };

export default async function VenueAreaLayout({ params, children }: Props) {
  const { placeId } = await params;
  return <VenueArea placeId={placeId}>{children}</VenueArea>;
}
