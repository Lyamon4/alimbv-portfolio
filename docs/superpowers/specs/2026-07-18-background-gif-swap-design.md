# Background GIF swap

## Goal

Preview `/Users/alim/Downloads/1041uuu(1).gif` as the shared animated background across the home, about, projects, and skills screens in the local development copy of the portfolio.

## Design

- Keep the existing fixed one-page layouts, typography, content, navigation, overlays, image positioning, and dark color grading unchanged.
- Replace the contents of the shared public asset `public/background.gif` with the new 500 × 288 pixel-art GIF.
- Preserve the existing `/background.gif` URL so all four pages continue to use one asset and no HTML or CSS changes are required.
- Keep the current reduced-motion behavior unchanged.

## Scope

- The change remains local: do not push to GitHub and do not trigger a Vercel deployment.
- Do not modify the old design beyond the shared background asset.

## Verification

- Confirm the copied file is a valid GIF with the expected dimensions.
- Run the existing tests and production build.
- Open the local site and verify the new animated background appears while the text remains readable.
