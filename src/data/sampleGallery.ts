import type { PortraitItem } from "@/store/useGalleryStore";

export interface AttendeeProfile {
  id: string;
  label: string;
  face?: Float32Array;
}

export function createDataset(totalPeople = 50, largeGroupSize = 25) {
  const people: AttendeeProfile[] = Array.from({ length: totalPeople }, (_, idx) => ({
    id: `p${idx + 1}`,
    label: idx === 0 ? "Person 1 (You)" : `Person ${idx + 1}`,
  }));

  const portraits: PortraitItem[] = people.map((person) => {
    return {
      id: `solo-${person.id}`,
      title: `Solo - ${person.label}`,
      url: `/api/tile?id=solo-${person.id}`,
      isGroup: false,
      faceIds: [person.id],
      exif: { camera: "FX3", lens: "50mm f/1.4", iso: 400, shutter: "1/250s" },
    };
  });

  const groupDefs = [
    people.slice(0, 2),
    people.slice(0, Math.min(5, totalPeople)),
    people.slice(0, Math.min(largeGroupSize, totalPeople)),
    people.slice(1, Math.min(1 + largeGroupSize, totalPeople)),
  ];

  groupDefs.forEach((members, gIdx) => {
    if (members.length < 2) return;
    portraits.push({
      id: `grp-${gIdx + 1}`,
      title: `Group (${members.length} people)`,
      url: `/api/tile?id=grp-${gIdx + 1}`,
      isGroup: true,
      faceIds: members.map((m) => m.id),
      exif: { camera: "A7IV", lens: "24-70mm", iso: 1600, shutter: "1/125s" },
    });
  });

  return { people, portraits };
}
