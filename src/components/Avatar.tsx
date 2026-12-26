import type { AttendeeProfile } from "@/data/sampleGallery";

export function Avatar({ person }: { person: AttendeeProfile }) {
  return <span className="avatar">{person.label.slice(0, 1).toUpperCase()}</span>;
}
