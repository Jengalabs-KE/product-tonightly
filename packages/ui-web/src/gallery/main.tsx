import { createRoot } from "react-dom/client";
import { Gallery } from "./Gallery";

const only = new URLSearchParams(location.search).get("story") ?? undefined;
createRoot(document.getElementById("root")!).render(<Gallery only={only} />);
