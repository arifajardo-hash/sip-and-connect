import { Loader } from "@/components/Loader";

export default function Loading() {
  return <main className="container section" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}><Loader variant="pour" /></main>;
}
