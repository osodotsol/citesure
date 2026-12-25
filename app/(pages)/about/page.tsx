import { permanentRedirect } from "next/navigation";

/** The old address of this page. */
export default function AboutPage() {
  permanentRedirect("/how-it-works");
}
