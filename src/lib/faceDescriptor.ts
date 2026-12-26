// The detector sometimes reports a few textured pixels, or a wide landscape shape, as a face.
export function plausibleFace(box: { width: number; height: number }, minWidth: number) {
  const ratio = box.width / box.height;
  return box.width >= minWidth && ratio > 0.45 && ratio < 1.6;
}

// The recognition model outputs 128 unnormalized values per aligned face.
// A lower Euclidean distance means the two faces look more alike.
export function matchesFace(reference: Float32Array, faces: Float32Array[], maxDistance: number) {
  if (reference.length !== 128) return false;
  return faces.some(face => {
    if (face.length !== reference.length) return false;
    let squared = 0;
    for (let i = 0; i < face.length; i++) {
      squared += (face[i] - reference[i]) ** 2;
    }
    return squared <= maxDistance ** 2;
  });
}

export function matchesPhoto(
  photo: { faceIds: string[]; faces?: Float32Array[] },
  profileId: string | null,
  reference: Float32Array | null,
  maxDistance: number,
) {
  return (!!profileId && photo.faceIds.includes(profileId)) ||
    (!!reference && !!photo.faces && matchesFace(reference, photo.faces, maxDistance));
}
