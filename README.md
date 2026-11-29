# CrossPoint Bindery

Convert a plain-text novel to EPUB on your computer or phone. After the first successful online load and service worker installation, the production app can reopen offline, including the legacy encoding detector. Files are processed locally. Only **Send to reader** transfers a book over the network.

## Using the converter

1. Choose a TXT file and check the decoded sample. BOMs take priority over strict UTF-8 and statistical detection. Override the encoding for ambiguous or short files.
2. Edit the filename-derived metadata and headings. The converter recognizes Chinese and English chapter markers, retains introductory prose, and accepts a custom JavaScript regular expression. Changing the pattern or encoding recreates the chapter list.
3. Select reading styles and optionally add a JPEG-converted cover sized for X3 or X4. CrossPoint Safe splits oversized paragraphs and spine documents by escaped UTF-8 byte size. Standard retains one document per chapter. Both produce EPUB 3 with an NCX for older reading software.
4. Build and download the EPUB, save to a selected microSD directory on supporting browsers, or connect to the reader over Wi-Fi. The address and folder persist on this browser. Test the connection, then send. Allow local network access when prompted. If the browser blocks HTTP from HTTPS or the reader lacks CORS support, download the book and upload it through **Open file manager**. Use the device IP if crosspoint.local fails.

## Development

Use Node.js 24 and npm. Run `npm install`, then `npm run dev`. Run `npm run typecheck`, `npm test`, and `npm run build` for verification. Use `npm run preview` to serve the production build and test offline reload after the service worker activates.

## GitHub Pages

Commit the project and lockfile to the main branch. Under Settings → Pages → Build and deployment, select GitHub Actions. Push to main or manually run Deploy Pages. The workflow tests and builds before deploying dist. Relative asset URLs support repository subpaths and custom domains.

## Physical verification checklist

Repeat on both X3 and X4, recording firmware and browser versions.

- Load UTF-8 and legacy Chinese novels. Confirm chapter boundaries and readable glyphs in preview and on the reader.
- Transfer by download and microSD. Test HTTP status, nested destination folder, upload, and file manager fallback on the reader network.
- Open a headingless multi-megabyte book with long CJK paragraphs. Page through split boundaries and reopen at a saved position.
- Select early, middle and final TOC entries. Verify that each jumps to the logical chapter start and that continuation files appear in order.
- Compare no cover with color and grayscale covers in library view. Check aspect ratio, paragraph indent, and spacing.
- After one complete online load, disconnect the computer and reopen the app. Build and download a second EPUB offline.

Original converter code and heading patterns are MIT licensed. Third-party libraries retain their own licenses.

