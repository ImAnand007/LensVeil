# LensVeil

LensVeil helps you pull out the photos of one person from a larger album. Import the pictures, choose a selfie and review possible matches in the browser, including matches in group photos.

## Run locally

With dependencies installed, double-click **Start LensVeil.cmd** on Windows or run `npm run dev`. Wait for Ready, then open [LensVeil](http://127.0.0.1:3100/). Press Ctrl+C in the server window to stop it.

For a fresh checkout, install Node.js and run these commands from the repository root.

```sh
npm ci
npm run dev
```

To serve a production build, run `npm run build` followed by `npm start`. Both modes use the same local port, so run only one at a time.

## Find your photos

1. Select **Upload**, choose one or more JPG, PNG, WebP or iPhone HEIC files, then select **Add to gallery**. The batch is added once every file in it opens successfully. Later uploads join the first batch in **My uploads**.
2. Select **Find my photos** and choose **Upload selfie** or **Use camera**. Use a clear image of just your face. LensVeil asks for a new selfie if it detects zero or multiple faces.
3. **My photos** fills in as the scan progresses. A photo qualifies if any detected face matches, including someone in a group. If you upload more photos while viewing your selfie results, LensVeil checks the new batch against the same selfie and adds only matches to this view. **Change** searches with another selfie. **Clear search** returns to all photos.

Try **Filters and settings** if the results are too broad or too narrow. Lower **Face match distance** for stricter matches or raise it to include more possible matches. The default is 0.48. Similar faces can be mistaken for one another. Small, obscured or poorly lit faces can be missed.

HEIC photos are converted to JPG in the browser with [heic-to](https://github.com/hoppergee/heic-to), which wraps the libheif decoder (LGPL-3.0). LensVeil saves the converted copy. Live Photo video, depth and HDR data are not kept.

**Download all** saves the photos in **My photos** as one ZIP file, built in the browser. Unedited photos keep their original file, and edited ones are saved with the edits applied. A single match downloads as a normal photo.

## Explore the gallery

- People you add appear under the cover. Select one to see their photos. Select it again to show everything.
- Choose **People** to create a profile with an optional selfie or to view photos by name. A named profile includes manual tags. A direct selfie search uses face matches alone. People are saved as soon as you add them. Use the **×** beside someone to remove them and their tags. Their photos stay.
- The **Portraits** and **Groups** filters use the face counts from the scan and any manual tags.
- Open a photo to adjust exposure, contrast, warmth and film grain. Use the arrow keys to browse, the strip below the photo to jump around, Escape to close, and **Download PNG** to save an edited copy.
- Use the view controls to switch between the grid and the WebGL 3D wall. For testing, a link such as `/?people=50` opens a larger illustrated collection.

## What stays on this device

LensVeil processes photos and camera frames in the browser. Uploads, profile names, tags, edits and favorites are saved in this browser's storage and return after a reload. They are never sent anywhere. Selfies and face descriptors stay in memory only, so run a selfie search again after reloading. Storage belongs to the exact address, so `127.0.0.1` and `localhost` keep separate albums, and clearing site data in the browser deletes them. Keep your original files.

Use **Remove photo** in the photo viewer to delete one upload, or **Clear my photos** in **Filters and settings** to delete them all, along with the people you added, and start again.

The veil is a visual blur anyone can disable. It does not secure the image files. Use photos you have permission to process. **Export** saves metadata including local names, titles and tags, excluding images and face descriptors.

## How recognition works

The dev and build scripts copy the three [FaceAPI](https://github.com/vladmandic/face-api) models from the installed package to `public/face-models`. The browser loads these files from the local server on the first face search or selfie enrollment. Recognition runs in a background worker, so the page stays responsive. Browsers without off-screen canvas support run it on the page instead, which can pause it. It detects faces, locates facial landmarks and compares 128-value face descriptors using Euclidean distance. The scanner checks overlapping sections of larger images for smaller faces. Detections that are only a few pixels wide, or far wider than a face, are discarded. It reuses completed scans when you change the selfie or matching distance.

## Checks

Run `npm run check` for lint, type checking, unit tests and the production build. With the server running, use `npm run test:smoke` and `npm run test:browser`. The browser tests use Chrome through Playwright, a simulated camera and the fictional images in [tests/fixtures](tests/fixtures). They run the actual recognition models on a two-person composite and a five-person group image.

## Test photos

The automated tests use AI-generated travel photos of fictional people in [tests/fixtures/photos](tests/fixtures/photos). The app does not include or serve them. Archivo is served locally through Fontsource.

### Prompt summaries

- **Cover** — Cinematic panoramic photograph of a still Dolomites lake at blue hour, with pink alpenglow on craggy peaks, indigo shadows, reflections, dark pines on the left and a lone hiker in orange on the right.
- **Gallery** — Three edge-to-edge 3 × 3 travel photography contact sheets from a summer trip among adult friends in the Dolomites. Candid portraits, groups on trails and quiet landscape details with warm film light and teal shadows. Omit typography and borders.
